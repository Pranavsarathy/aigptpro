import { PICTURES, wrapIndex } from './pictures.js';
import { TextureManager } from './textureManager.js';

const VERT_SRC = `#version 300 es
precision highp float;
layout(location = 0) in vec2 aPos;
void main() {
  gl_Position = vec4(aPos, 0.0, 1.0);
}`;

const FRAG_SRC = `#version 300 es
precision highp float;

uniform vec2 uRes;          // Canvas dimensions in device pixels
uniform float uBaseSize;    // max(viewportW, viewportH) * dpr
uniform float uFrac;        // f in [0, 1)
uniform float uTime;        // seconds
uniform float uReducedMotion;

// Layer 0 (k), Layer 1 (k+1), Layer 2 (k+2)
uniform sampler2D uTex0A;
uniform sampler2D uTex0B;
uniform float uSize0A;
uniform float uSize0B;
uniform float uBlend0;
uniform vec4 uWater0;       // (enabled, top, halfWidth, widening)

uniform sampler2D uTex1A;
uniform sampler2D uTex1B;
uniform float uSize1A;
uniform float uSize1B;
uniform float uBlend1;
uniform vec4 uWater1;

uniform sampler2D uTex2A;
uniform sampler2D uTex2B;
uniform float uSize2A;
uniform float uSize2B;
uniform float uBlend2;
uniform vec4 uWater2;

out vec4 outColor;

vec3 sampleSharp(sampler2D tex, vec2 uv, float texSize, float screenSide) {
  float lod = max(0.0, log2(texSize / screenSide) - 0.5);
  vec3 c = textureLod(tex, uv, lod).rgb;

  float pxPerTexel = screenSide / texSize;
  float strength = clamp((pxPerTexel - 0.7) / 0.9, 0.0, 1.0) * 1.4;
  if (strength > 0.001) {
    float inv = 1.0 / texSize;
    vec3 n = textureLod(tex, uv + vec2(0.0, -inv), lod).rgb;
    vec3 s = textureLod(tex, uv + vec2(0.0,  inv), lod).rgb;
    vec3 e = textureLod(tex, uv + vec2( inv, 0.0), lod).rgb;
    vec3 w = textureLod(tex, uv + vec2(-inv, 0.0), lod).rgb;
    vec3 avg = 0.25 * (n + s + e + w);
    vec3 mn = min(min(n, s), min(e, w));
    vec3 mx = max(max(n, s), max(e, w));
    c = clamp(c + strength * (c - avg), min(c, mn), max(c, mx));
  }
  return c;
}

vec2 applyWaterRipple(vec2 uv, vec4 water, float screenSide, out float glintAmt) {
  glintAmt = 0.0;
  if (water.x < 0.5 || uReducedMotion > 0.5) return uv;

  float top = water.y;
  float halfW = water.z;
  float widening = water.w;

  if (uv.y < top) return uv;

  float yNorm = clamp((uv.y - top) / max(1.0 - top, 0.001), 0.0, 1.0);
  float vMask = smoothstep(top, top + 0.035, uv.y) * smoothstep(1.0, 0.93, uv.y);

  float hw = halfW + widening * yNorm;
  float dxC = abs(uv.x - 0.5);
  float hMask = (halfW >= 0.99)
    ? smoothstep(0.0, 0.055, min(uv.x, 1.0 - uv.x))
    : (1.0 - smoothstep(max(0.0, hw - 0.06), hw, dxC)) * smoothstep(0.0, 0.04, min(uv.x, 1.0 - uv.x));

  // Keep inner ring join (0.25..0.75) exact
  float ringDist = max(abs(uv.x - 0.5), abs(uv.y - 0.5));
  float innerFade = smoothstep(0.25, 0.315, ringDist);

  float wMask = vMask * hMask * innerFade;
  if (wMask <= 0.0005) return uv;

  float w1 = sin(uv.y * 260.0 - uTime * 1.15 + uv.x * 16.0);
  float w2 = sin(uv.y * 430.0 + uTime * 0.85 - uv.x * 24.0);
  float wave = 0.62 * w1 + 0.38 * w2;

  float pxDisp = (0.55 / max(screenSide, 1.0)) * wave * wMask;
  glintAmt = pow(max(0.0, wave), 4.0) * 0.04 * wMask;

  return clamp(uv + vec2(pxDisp, 0.25 * pxDisp), vec2(0.0), vec2(1.0));
}

vec3 evalLayer0(vec2 uv, float screenSide) {
  float glint = 0.0;
  vec2 wuv = applyWaterRipple(uv, uWater0, screenSide, glint);
  vec3 c = sampleSharp(uTex0A, wuv, uSize0A, screenSide);
  if (uBlend0 < 0.999) {
    vec3 prevC = sampleSharp(uTex0B, wuv, uSize0B, screenSide);
    c = mix(prevC, c, smoothstep(0.0, 1.0, uBlend0));
  }
  return clamp(c + glint * vec3(1.0, 0.92, 0.78), 0.0, 1.0);
}

vec3 evalLayer1(vec2 uv, float screenSide) {
  float glint = 0.0;
  vec2 wuv = applyWaterRipple(uv, uWater1, screenSide, glint);
  vec3 c = sampleSharp(uTex1A, wuv, uSize1A, screenSide);
  if (uBlend1 < 0.999) {
    vec3 prevC = sampleSharp(uTex1B, wuv, uSize1B, screenSide);
    c = mix(prevC, c, smoothstep(0.0, 1.0, uBlend1));
  }
  return clamp(c + glint * vec3(1.0, 0.92, 0.78), 0.0, 1.0);
}

vec3 evalLayer2(vec2 uv, float screenSide) {
  float glint = 0.0;
  vec2 wuv = applyWaterRipple(uv, uWater2, screenSide, glint);
  vec3 c = sampleSharp(uTex2A, wuv, uSize2A, screenSide);
  if (uBlend2 < 0.999) {
    vec3 prevC = sampleSharp(uTex2B, wuv, uSize2B, screenSide);
    c = mix(prevC, c, smoothstep(0.0, 1.0, uBlend2));
  }
  return clamp(c + glint * vec3(1.0, 0.92, 0.78), 0.0, 1.0);
}

float softEdgeAlpha(vec2 uv, float edgeWidth) {
  if (edgeWidth <= 0.00001) return 1.0;
  float mx = smoothstep(0.0, edgeWidth, min(uv.x, 1.0 - uv.x));
  float my = smoothstep(0.0, edgeWidth, min(uv.y, 1.0 - uv.y));
  return mx * my;
}

bool inSquare(vec2 uv) {
  return uv.x >= 0.0 && uv.x <= 1.0 && uv.y >= 0.0 && uv.y <= 1.0;
}

void main() {
  vec2 offset = gl_FragCoord.xy - 0.5 * uRes;
  vec2 d = vec2(offset.x, -offset.y);

  float S0 = uBaseSize * exp2(uFrac);
  float S1 = S0 * 0.5;
  float S2 = S0 * 0.25;

  vec2 uv0 = 0.5 + d / S0;
  vec2 uv1 = 0.5 + d / S1;
  vec2 uv2 = 0.5 + d / S2;

  // Soft edge for layer 1 closes from 3% to 0 as f goes from 0.72 to 1
  float e1 = 0.03 * (1.0 - smoothstep(0.72, 1.0, uFrac));
  float e2 = 0.03;

  vec3 col;

  if (inSquare(uv2)) {
    float a2 = softEdgeAlpha(uv2, e2);
    if (a2 >= 0.9999) {
      col = evalLayer2(uv2, S2);
    } else {
      vec3 c2 = evalLayer2(uv2, S2);
      vec3 c1 = evalLayer1(uv1, S1);
      col = mix(c1, c2, a2);
    }
  } else if (inSquare(uv1)) {
    float a1 = softEdgeAlpha(uv1, e1);
    if (a1 >= 0.9999) {
      col = evalLayer1(uv1, S1);
    } else {
      vec3 c1 = evalLayer1(uv1, S1);
      vec3 c0 = evalLayer0(uv0, S0);
      col = mix(c0, c1, a1);
    }
  } else {
    col = evalLayer0(clamp(uv0, 0.0, 1.0), S0);
  }

  outColor = vec4(col, 1.0);
}`;

function compile(gl, type, src) {
  const s = gl.createShader(type);
  gl.shaderSource(s, src);
  gl.compileShader(s);
  if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) {
    throw new Error('Zoom shader error: ' + gl.getShaderInfoLog(s));
  }
  return s;
}

export class WebGLZoomRenderer {
  constructor(canvas) {
    this.canvas = canvas;
    const gl = canvas.getContext('webgl2', {
      alpha: false,
      antialias: false,
      depth: false,
      stencil: false,
      powerPreference: 'high-performance'
    });
    if (!gl) {
      throw new Error('WebGL 2 is required to view AERIS Sky Homes.');
    }
    this.gl = gl;
    this.textures = new TextureManager(gl);

    this.program = gl.createProgram();
    const vs = compile(gl, gl.VERTEX_SHADER, VERT_SRC);
    const fs = compile(gl, gl.FRAGMENT_SHADER, FRAG_SRC);
    gl.attachShader(this.program, vs);
    gl.attachShader(this.program, fs);
    gl.linkProgram(this.program);
    gl.deleteShader(vs);
    gl.deleteShader(fs);
    if (!gl.getProgramParameter(this.program, gl.LINK_STATUS)) {
      throw new Error('Program link error: ' + gl.getProgramInfoLog(this.program));
    }

    // Fullscreen quad
    this.vao = gl.createVertexArray();
    this.buf = gl.createBuffer();
    gl.bindVertexArray(this.vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.buf);
    gl.bufferData(
      gl.ARRAY_BUFFER,
      new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]),
      gl.STATIC_DRAW
    );
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    gl.bindVertexArray(null);

    // Uniform locations
    this.u = {
      res: gl.getUniformLocation(this.program, 'uRes'),
      baseSize: gl.getUniformLocation(this.program, 'uBaseSize'),
      frac: gl.getUniformLocation(this.program, 'uFrac'),
      time: gl.getUniformLocation(this.program, 'uTime'),
      reducedMotion: gl.getUniformLocation(this.program, 'uReducedMotion')
    };

    for (let i = 0; i < 3; i++) {
      this.u[`tex${i}A`] = gl.getUniformLocation(this.program, `uTex${i}A`);
      this.u[`tex${i}B`] = gl.getUniformLocation(this.program, `uTex${i}B`);
      this.u[`size${i}A`] = gl.getUniformLocation(this.program, `uSize${i}A`);
      this.u[`size${i}B`] = gl.getUniformLocation(this.program, `uSize${i}B`);
      this.u[`blend${i}`] = gl.getUniformLocation(this.program, `uBlend${i}`);
      this.u[`water${i}`] = gl.getUniformLocation(this.program, `uWater${i}`);
    }

    this.dpr = 1;
    this.cssWidth = window.innerWidth;
    this.cssHeight = window.innerHeight;
    this.resize();
  }

  resize() {
    this.cssWidth = window.innerWidth;
    this.cssHeight = window.innerHeight;

    let dpr = Math.min(window.devicePixelRatio || 1, 2);
    while (dpr > 0.5 && (this.cssWidth * dpr) * (this.cssHeight * dpr) > 9500000) {
      dpr = Math.max(0.5, dpr - 0.25);
    }
    this.dpr = dpr;

    const pw = Math.max(1, Math.round(this.cssWidth * dpr));
    const ph = Math.max(1, Math.round(this.cssHeight * dpr));
    if (this.canvas.width !== pw || this.canvas.height !== ph) {
      this.canvas.width = pw;
      this.canvas.height = ph;
    }
  }

  async preload(onProgress) {
    await this.textures.preloadBase512(onProgress);
  }

  render(T, dir, absSpeed, timeSec, reducedMotion, is60Hz) {
    const gl = this.gl;
    const floorT = Math.floor(T);
    const f = T - floorT;
    const k0 = wrapIndex(floorT);
    const k1 = wrapIndex(floorT + 1);
    const k2 = wrapIndex(floorT + 2);

    this.textures.update(k0, f, dir, absSpeed, this.canvas.width, is60Hz);

    const nowMs = performance.now();
    const layers = [k0, k1, k2];
    const baseSize = Math.max(this.cssWidth, this.cssHeight) * this.dpr;

    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, this.canvas.width, this.canvas.height);
    gl.useProgram(this.program);

    gl.uniform2f(this.u.res, this.canvas.width, this.canvas.height);
    gl.uniform1f(this.u.baseSize, baseSize);
    gl.uniform1f(this.u.frac, f);
    gl.uniform1f(this.u.time, timeSec);
    gl.uniform1f(this.u.reducedMotion, reducedMotion ? 1.0 : 0.0);

    for (let i = 0; i < 3; i++) {
      const idx = layers[i];
      const info = this.textures.getRenderTextures(idx, nowMs);
      const unitA = i * 2;
      const unitB = i * 2 + 1;

      gl.activeTexture(gl.TEXTURE0 + unitA);
      gl.bindTexture(gl.TEXTURE_2D, info.texCurr);
      gl.uniform1i(this.u[`tex${i}A`], unitA);
      gl.uniform1f(this.u[`size${i}A`], info.sizeCurr);

      gl.activeTexture(gl.TEXTURE0 + unitB);
      gl.bindTexture(gl.TEXTURE_2D, info.texPrev);
      gl.uniform1i(this.u[`tex${i}B`], unitB);
      gl.uniform1f(this.u[`size${i}B`], info.sizePrev);

      gl.uniform1f(this.u[`blend${i}`], info.blend);

      const w = PICTURES[idx].water;
      if (w) {
        gl.uniform4f(this.u[`water${i}`], 1.0, w.top, w.halfWidth, w.widening);
      } else {
        gl.uniform4f(this.u[`water${i}`], 0.0, 0.0, 0.0, 0.0);
      }
    }

    gl.bindVertexArray(this.vao);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    gl.bindVertexArray(null);
  }
}
