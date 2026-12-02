import { PICTURES, RING_COUNT, wrapIndex, getPictureUrl } from './pictures.js';

const DOWN_VERT = `#version 300 es
precision highp float;
layout(location = 0) in vec2 aPos;
out vec2 vUv;
void main() {
  vUv = aPos * 0.5 + 0.5;
  gl_Position = vec4(aPos, 0.0, 1.0);
}`;

const DOWN_FRAG = `#version 300 es
precision highp float;
in vec2 vUv;
uniform sampler2D uSrc;
uniform vec2 uTexelSize;
out vec4 fragColor;
void main() {
  vec2 o = uTexelSize * 0.25;
  vec4 c0 = textureLod(uSrc, vUv + vec2(-o.x, -o.y), 0.0);
  vec4 c1 = textureLod(uSrc, vUv + vec2( o.x, -o.y), 0.0);
  vec4 c2 = textureLod(uSrc, vUv + vec2(-o.x,  o.y), 0.0);
  vec4 c3 = textureLod(uSrc, vUv + vec2( o.x,  o.y), 0.0);
  fragColor = 0.25 * (c0 + c1 + c2 + c3);
}`;

function compileShader(gl, type, src) {
  const s = gl.createShader(type);
  gl.shaderSource(s, src);
  gl.compileShader(s);
  if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) {
    const info = gl.getShaderInfoLog(s);
    gl.deleteShader(s);
    throw new Error('Shader compile error: ' + info);
  }
  return s;
}

function createProgram(gl, vSrc, fSrc) {
  const p = gl.createProgram();
  const vs = compileShader(gl, gl.VERTEX_SHADER, vSrc);
  const fs = compileShader(gl, gl.FRAGMENT_SHADER, fSrc);
  gl.attachShader(p, vs);
  gl.attachShader(p, fs);
  gl.linkProgram(p);
  gl.deleteShader(vs);
  gl.deleteShader(fs);
  if (!gl.getProgramParameter(p, gl.LINK_STATUS)) {
    throw new Error('Program link error: ' + gl.getProgramInfoLog(p));
  }
  return p;
}

function mipLevelsFor(size) {
  return Math.floor(Math.log2(size)) + 1;
}

function configureSamplerParams(gl) {
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
}

export class TextureManager {
  constructor(gl) {
    this.gl = gl;
    this.maxTexSize = gl.getParameter(gl.MAX_TEXTURE_SIZE) || 4096;

    // 512px persistent base textures (33 entries)
    this.baseTex = new Array(RING_COUNT).fill(null);

    // 1024px medium textures
    this.midTex = new Map(); // index -> { tex, size }
    this.midInFlight = null; // { index, controller } | null

    // Sharp (2048 or 4096) completed textures
    this.sharpTex = new Map(); // index -> { tex, size, poolSlot }
    this.sharpDownloads = new Map(); // index -> { size, controller }

    // Crossfade tracking per picture index
    this.fades = new Map(); // index -> { prevTex, prevSize, currTex, currSize, startTime }

    // 4096px reusable texture pool (5 pre-allocated slots created during loader)
    this.pool4096 = []; // { tex, ownerIndex: number | null }

    // Incremental GPU upload queue (2048 & 4096)
    this.uploadQueue = []; // active upload jobs

    // Strip extraction offscreen canvas
    this.stripCanvas = document.createElement('canvas');
    this.stripCanvas.width = 4096;
    this.stripCanvas.height = 256;
    this.stripCtx = this.stripCanvas.getContext('2d', { willReadFrequently: false });

    // Downsample FBO & quad
    this.fbo = gl.createFramebuffer();
    this.downProgram = createProgram(gl, DOWN_VERT, DOWN_FRAG);
    this.downLocSrc = gl.getUniformLocation(this.downProgram, 'uSrc');
    this.downLocTexel = gl.getUniformLocation(this.downProgram, 'uTexelSize');

    this.quadVao = gl.createVertexArray();
    this.quadBuf = gl.createBuffer();
    gl.bindVertexArray(this.quadVao);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.quadBuf);
    gl.bufferData(
      gl.ARRAY_BUFFER,
      new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]),
      gl.STATIC_DRAW
    );
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    gl.bindVertexArray(null);
  }

  init4096Pool() {
    const gl = this.gl;
    if (this.pool4096.length > 0 || this.maxTexSize < 4096) return;
    const levels = mipLevelsFor(4096);
    for (let i = 0; i < 5; i++) {
      const tex = gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D, tex);
      gl.texStorage2D(gl.TEXTURE_2D, levels, gl.RGBA8, 4096, 4096);
      configureSamplerParams(gl);
      this.pool4096.push({ tex, ownerIndex: null });
    }
    gl.bindTexture(gl.TEXTURE_2D, null);
  }

  async preloadBase512(onProgress) {
    // Create the 5 reusable 4096px textures while loader is visible
    this.init4096Pool();

    let loaded = 0;
    const total = RING_COUNT;
    const concurrency = 6;
    let cursor = 0;

    // Prioritize starting index 4 (The Crown) outward so start frame is ready earliest
    const order = [];
    for (let d = 0; d < RING_COUNT; d++) {
      order.push(wrapIndex(4 + d));
    }

    const worker = async () => {
      while (cursor < order.length) {
        const idx = order[cursor++];
        try {
          const bmp = await this.fetchBitmap(getPictureUrl(idx, 512));
          this.upload512(idx, bmp);
          bmp.close();
        } catch (err) {
          console.warn(`Base 512 load warning for #${idx + 1}:`, err);
        } finally {
          loaded++;
          if (onProgress) onProgress(loaded / total, loaded, total);
        }
      }
    };

    const workers = [];
    for (let i = 0; i < concurrency; i++) {
      workers.push(worker());
    }
    await Promise.all(workers);
  }

  async fetchBitmap(url, signal) {
    const res = await fetch(url, { mode: 'cors', signal });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const blob = await res.blob();
    return await createImageBitmap(blob, {
      premultiplyAlpha: 'none',
      colorSpaceConversion: 'none'
    });
  }

  upload512(index, bmp) {
    const gl = this.gl;
    const size = 512;
    const levels = mipLevelsFor(size);
    const tex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
    gl.texStorage2D(gl.TEXTURE_2D, levels, gl.RGBA8, size, size);
    gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, size, size, gl.RGBA, gl.UNSIGNED_BYTE, bmp);
    gl.generateMipmap(gl.TEXTURE_2D);
    configureSamplerParams(gl);
    gl.bindTexture(gl.TEXTURE_2D, null);
    this.baseTex[index] = tex;
  }

  upload1024Immediate(index, bmp) {
    const gl = this.gl;
    const size = 1024;
    const levels = mipLevelsFor(size);
    const prev = this.getBestCompleted(index);

    const tex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
    gl.texStorage2D(gl.TEXTURE_2D, levels, gl.RGBA8, size, size);
    gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, size, size, gl.RGBA, gl.UNSIGNED_BYTE, bmp);
    gl.generateMipmap(gl.TEXTURE_2D);
    configureSamplerParams(gl);
    gl.bindTexture(gl.TEXTURE_2D, null);
    bmp.close();

    this.midTex.set(index, { tex, size });
    if (!this.sharpTex.has(index) && prev.tex) {
      this.startFade(index, prev.tex, prev.size, tex, size);
    }
  }

  enqueueLargeUpload(index, size, bmp) {
    // Avoid duplicate job for same index & size
    const existing = this.uploadQueue.find((j) => j.index === index && j.size === size);
    if (existing) {
      bmp.close();
      return;
    }
    // Cancel any smaller upload job for same index
    for (let i = this.uploadQueue.length - 1; i >= 0; i--) {
      if (this.uploadQueue[i].index === index) {
        this.abortUploadJob(this.uploadQueue[i]);
        this.uploadQueue.splice(i, 1);
      }
    }

    let poolSlot = null;
    let tex = null;

    if (size === 4096 && this.pool4096.length > 0) {
      poolSlot = this.acquire4096Slot(index);
      if (!poolSlot) {
        bmp.close();
        return;
      }
      tex = poolSlot.tex;
    } else {
      const gl = this.gl;
      tex = gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D, tex);
      gl.texStorage2D(gl.TEXTURE_2D, mipLevelsFor(size), gl.RGBA8, size, size);
      configureSamplerParams(gl);
      gl.bindTexture(gl.TEXTURE_2D, null);
    }

    const stripRows = size === 4096 ? 128 : 256;
    this.uploadQueue.push({
      index,
      size,
      tex,
      poolSlot,
      bmp,
      phase: 'strips', // 'strips' -> 'mip1' -> 'mipsRest' -> 'done'
      y: 0,
      stripRows,
      band: 0
    });
  }

  acquire4096Slot(ownerIndex) {
    // Free slot first
    let slot = this.pool4096.find((s) => s.ownerIndex === null);
    if (!slot) {
      // Steal farthest slot not in current active render set
      let bestDist = -1;
      for (const s of this.pool4096) {
        if (s.ownerIndex !== null && !this.isIndexUploading(s.ownerIndex)) {
          const dist = this.ringDistance(this.lastCenterK || 0, s.ownerIndex);
          if (dist > bestDist) {
            bestDist = dist;
            slot = s;
          }
        }
      }
      if (slot && slot.ownerIndex !== null) {
        this.releaseSharp(slot.ownerIndex, false);
      }
    }
    if (slot) {
      slot.ownerIndex = ownerIndex;
    }
    return slot || null;
  }

  isIndexUploading(index) {
    return this.uploadQueue.some((j) => j.index === index);
  }

  abortUploadJob(job) {
    if (job.bmp) {
      try { job.bmp.close(); } catch {}
      job.bmp = null;
    }
    if (job.poolSlot) {
      job.poolSlot.ownerIndex = null;
    } else if (job.tex) {
      this.gl.deleteTexture(job.tex);
    }
  }

  ringDistance(a, b) {
    const fwd = (b - a + RING_COUNT) % RING_COUNT;
    const bwd = (a - b + RING_COUNT) % RING_COUNT;
    return Math.min(fwd, bwd);
  }

  directionalOffsets(k, i, dir) {
    const fwd = (i - k + RING_COUNT) % RING_COUNT;
    const bwd = (k - i + RING_COUNT) % RING_COUNT;
    const ahead = dir >= 0 ? fwd : bwd;
    const behind = dir >= 0 ? bwd : fwd;
    return { ahead, behind, minDist: Math.min(fwd, bwd) };
  }

  getDesiredSharpSize(canvasWidthPx) {
    const isPhone = /Mobi|Android|iPhone|iPod/i.test(navigator.userAgent) ||
      (window.matchMedia('(pointer: coarse)').matches && Math.min(window.innerWidth, window.innerHeight) < 600);
    let desired = 1024;
    if (canvasWidthPx > 1100 && !isPhone) desired = 4096;
    else if (canvasWidthPx > 560) desired = 2048;
    return Math.min(desired, this.maxTexSize);
  }

  startFade(index, prevTex, prevSize, currTex, currSize) {
    if (!prevTex || prevTex === currTex) return;
    this.fades.set(index, {
      prevTex,
      prevSize,
      currTex,
      currSize,
      startTime: performance.now()
    });
  }

  getBestCompleted(index) {
    const sharp = this.sharpTex.get(index);
    if (sharp) return { tex: sharp.tex, size: sharp.size };
    const mid = this.midTex.get(index);
    if (mid) return { tex: mid.tex, size: mid.size };
    return { tex: this.baseTex[index], size: 512 };
  }

  getRenderTextures(index, nowMs) {
    const best = this.getBestCompleted(index);
    const fade = this.fades.get(index);
    if (fade) {
      const elapsed = (nowMs - fade.startTime) / 450; // 0.45 s fade
      if (elapsed >= 1.0) {
        this.fades.delete(index);
      } else {
        // Ensure prevTex wasn't evicted; if it was, skip fade
        if (fade.prevTex && this.gl.isTexture(fade.prevTex)) {
          return {
            texCurr: fade.currTex,
            sizeCurr: fade.currSize,
            texPrev: fade.prevTex,
            sizePrev: fade.prevSize,
            blend: Math.max(0, Math.min(1, elapsed))
          };
        }
        this.fades.delete(index);
      }
    }
    return {
      texCurr: best.tex,
      sizeCurr: best.size,
      texPrev: best.tex,
      sizePrev: best.size,
      blend: 1.0
    };
  }

  releaseMid(index) {
    const entry = this.midTex.get(index);
    if (!entry) return;
    // Clear any fade referencing this texture
    const fade = this.fades.get(index);
    if (fade && (fade.prevTex === entry.tex || fade.currTex === entry.tex)) {
      this.fades.delete(index);
    }
    this.gl.deleteTexture(entry.tex);
    this.midTex.delete(index);
  }

  releaseSharp(index, deletePoolSlot = false) {
    const entry = this.sharpTex.get(index);
    if (!entry) return;
    const fade = this.fades.get(index);
    if (fade && (fade.prevTex === entry.tex || fade.currTex === entry.tex)) {
      this.fades.delete(index);
    }
    if (entry.poolSlot) {
      entry.poolSlot.ownerIndex = null;
      if (deletePoolSlot) {
        this.gl.deleteTexture(entry.tex);
      }
    } else {
      this.gl.deleteTexture(entry.tex);
    }
    this.sharpTex.delete(index);
  }

  /**
   * Called once per frame before drawing:
   * 1. Manage 1024px & Sharp download/eviction policies
   * 2. Advance 1 incremental GPU strip / mipmap step (2 strips on 60Hz)
   */
  update(k, f, dir, absSpeed, canvasWidthPx, is60Hz) {
    this.lastCenterK = k;

    // 1. Evict 1024px beyond 13 away
    for (const idx of Array.from(this.midTex.keys())) {
      if (this.ringDistance(k, idx) > 13) {
        this.releaseMid(idx);
      }
    }

    // 2. Schedule next 1024px download (one at a time, nearest first, 9 ahead & 5 behind)
    if (!this.midInFlight) {
      const candidates = [];
      for (let d = 0; d <= 9; d++) {
        const idx = wrapIndex(k + (dir >= 0 ? d : -d));
        if (!this.midTex.has(idx)) candidates.push({ idx, dist: d, bias: 0 });
      }
      for (let d = 1; d <= 5; d++) {
        const idx = wrapIndex(k + (dir >= 0 ? -d : d));
        if (!this.midTex.has(idx)) candidates.push({ idx, dist: d, bias: 0.25 });
      }
      candidates.sort((a, b) => (a.dist + a.bias) - (b.dist + b.bias));
      if (candidates.length > 0) {
        const targetIdx = candidates[0].idx;
        const controller = new AbortController();
        this.midInFlight = { index: targetIdx, controller };
        this.fetchBitmap(getPictureUrl(targetIdx, 1024), controller.signal)
          .then((bmp) => {
            if (this.midInFlight && this.midInFlight.index === targetIdx) {
              this.midInFlight = null;
              if (this.ringDistance(this.lastCenterK || k, targetIdx) <= 13) {
                this.upload1024Immediate(targetIdx, bmp);
              } else {
                bmp.close();
              }
            } else {
              bmp.close();
            }
          })
          .catch(() => {
            if (this.midInFlight && this.midInFlight.index === targetIdx) {
              this.midInFlight = null;
            }
          });
      }
    } else {
      // Abort 1024px download if moved > 13 away
      if (this.ringDistance(k, this.midInFlight.index) > 13) {
        this.midInFlight.controller.abort();
        this.midInFlight = null;
      }
    }

    // 3. Abort sharp downloads already more than 4 pictures behind
    for (const [idx, dl] of this.sharpDownloads.entries()) {
      const { behind } = this.directionalOffsets(k, idx, dir);
      if (behind > 4 && behind < RING_COUNT - 4) {
        dl.controller.abort();
        this.sharpDownloads.delete(idx);
      }
    }

    // 4. Evict completed sharp textures (>3 away for 4096, >6 away for 2048)
    for (const [idx, entry] of Array.from(this.sharpTex.entries())) {
      const dist = this.ringDistance(k, idx);
      const limit = entry.size === 2048 ? 6 : 3;
      if (dist > limit) {
        this.releaseSharp(idx);
      }
    }

    // Also cancel queued GPU upload jobs if already >3 away
    for (let i = this.uploadQueue.length - 1; i >= 0; i--) {
      const job = this.uploadQueue[i];
      if (this.ringDistance(k, job.index) > 3) {
        this.abortUploadJob(job);
        this.uploadQueue.splice(i, 1);
      }
    }

    // 5. Start sharp downloads (only if speed <= 1.4 pic/s and desiredSize > 1024)
    const desiredSize = this.getDesiredSharpSize(canvasWidthPx);
    if (desiredSize > 1024 && absSpeed <= 1.4 && this.sharpDownloads.size < 3) {
      // Priority: 0 (on screen), +1, +2, +3 in direction of travel, and -1 behind
      const sharpTargets = [
        k,
        wrapIndex(k + (dir >= 0 ? 1 : -1)),
        wrapIndex(k + (dir >= 0 ? 2 : -2)),
        wrapIndex(k + (dir >= 0 ? -1 : 1)),
        wrapIndex(k + (dir >= 0 ? 3 : -3))
      ];
      for (const idx of sharpTargets) {
        if (this.sharpDownloads.size >= 3) break;
        const existing = this.sharpTex.get(idx);
        if (existing && existing.size >= desiredSize) continue;
        if (this.sharpDownloads.has(idx) || this.isIndexUploading(idx)) continue;

        const controller = new AbortController();
        this.sharpDownloads.set(idx, { size: desiredSize, controller });
        this.fetchBitmap(getPictureUrl(idx, desiredSize), controller.signal)
          .then((bmp) => {
            this.sharpDownloads.delete(idx);
            if (this.ringDistance(this.lastCenterK || k, idx) <= 3) {
              this.enqueueLargeUpload(idx, desiredSize, bmp);
            } else {
              bmp.close();
            }
          })
          .catch(() => {
            this.sharpDownloads.delete(idx);
          });
      }
    }

    // 6. Process incremental GPU upload queue (1 step per frame; 2 strips on 60Hz)
    this.stepUploadQueue(is60Hz);
  }

  stepUploadQueue(is60Hz) {
    if (this.uploadQueue.length === 0) return;
    const job = this.uploadQueue[0];
    const gl = this.gl;

    if (job.phase === 'strips') {
      const stripsThisFrame = is60Hz ? 2 : 1;
      gl.bindTexture(gl.TEXTURE_2D, job.tex);
      gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);

      for (let s = 0; s < stripsThisFrame && job.y < job.size; s++) {
        const h = Math.min(job.stripRows, job.size - job.y);
        if (this.stripCanvas.width !== job.size || this.stripCanvas.height !== h) {
          this.stripCanvas.width = job.size;
          this.stripCanvas.height = h;
        }
        this.stripCtx.drawImage(job.bmp, 0, job.y, job.size, h, 0, 0, job.size, h);
        gl.texSubImage2D(
          gl.TEXTURE_2D,
          0,
          0,
          job.y,
          job.size,
          h,
          gl.RGBA,
          gl.UNSIGNED_BYTE,
          this.stripCanvas
        );
        job.y += h;
      }

      gl.bindTexture(gl.TEXTURE_2D, null);
      if (job.y >= job.size) {
        // Done uploading base level, free CPU bitmap right away
        if (job.bmp) {
          try { job.bmp.close(); } catch {}
          job.bmp = null;
        }
        job.phase = 'mip1';
        job.band = 0;
      }
      return;
    }

    if (job.phase === 'mip1') {
      this.downsampleMip1Band(job.tex, job.size, job.band);
      job.band++;
      if (job.band >= 4) {
        job.phase = 'mipsRest';
      }
      return;
    }

    if (job.phase === 'mipsRest') {
      this.downsampleRemainingMips(job.tex, job.size);

      const prev = this.getBestCompleted(job.index);
      this.sharpTex.set(job.index, {
        tex: job.tex,
        size: job.size,
        poolSlot: job.poolSlot
      });
      if (prev.tex && prev.tex !== job.tex) {
        this.startFade(job.index, prev.tex, prev.size, job.tex, job.size);
      }
      this.uploadQueue.shift();
    }
  }

  downsampleMip1Band(tex, baseSize, band) {
    const gl = this.gl;
    const halfSize = baseSize >> 1;
    const y0 = Math.floor((band * halfSize) / 4);
    const y1 = Math.floor(((band + 1) * halfSize) / 4);
    const bandH = y1 - y0;

    gl.bindFramebuffer(gl.FRAMEBUFFER, this.fbo);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 1);

    gl.useProgram(this.downProgram);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_BASE_LEVEL, 0);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAX_LEVEL, 0);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);

    gl.uniform1i(this.downLocSrc, 0);
    gl.uniform2f(this.downLocTexel, 1 / baseSize, 1 / baseSize);

    gl.viewport(0, y0, halfSize, bandH);
    gl.enable(gl.SCISSOR_TEST);
    gl.scissor(0, y0, halfSize, bandH);

    gl.bindVertexArray(this.quadVao);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    gl.bindVertexArray(null);

    gl.disable(gl.SCISSOR_TEST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_BASE_LEVEL, 0);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAX_LEVEL, mipLevelsFor(baseSize) - 1);
    configureSamplerParams(gl);
    gl.bindTexture(gl.TEXTURE_2D, null);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  }

  downsampleRemainingMips(tex, baseSize) {
    const gl = this.gl;
    const maxLevel = mipLevelsFor(baseSize) - 1;

    gl.bindFramebuffer(gl.FRAMEBUFFER, this.fbo);
    gl.useProgram(this.downProgram);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.uniform1i(this.downLocSrc, 0);
    gl.bindVertexArray(this.quadVao);

    for (let lvl = 2; lvl <= maxLevel; lvl++) {
      const srcSize = baseSize >> (lvl - 1);
      const dstSize = baseSize >> lvl;
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, lvl);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_BASE_LEVEL, lvl - 1);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAX_LEVEL, lvl - 1);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.uniform2f(this.downLocTexel, 1 / srcSize, 1 / srcSize);
      gl.viewport(0, 0, dstSize, dstSize);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    }

    gl.bindVertexArray(null);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_BASE_LEVEL, 0);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAX_LEVEL, maxLevel);
    configureSamplerParams(gl);
    gl.bindTexture(gl.TEXTURE_2D, null);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  }
}
