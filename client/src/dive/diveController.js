const DRIFT_SPEED = 0.085;
const MAX_SPEED = 3.2;

function clamp(v, lo, hi) {
  return Math.max(lo, Math.min(hi, v));
}

export class DiveController {
  constructor(canvas, { onFirstInteract, isInputBlocked } = {}) {
    this.canvas = canvas;
    this.onFirstInteract = onFirstInteract || (() => {});
    this.isInputBlocked = isInputBlocked || (() => false);

    this.T = 4.1;
    this.speed = DRIFT_SPEED;
    this.driftDir = 1;
    this.paused = false;
    this.hasInteracted = false;

    this.reducedMotionQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
    this.reducedMotion = this.reducedMotionQuery.matches;
    this.reducedMotionQuery.addEventListener?.('change', (e) => {
      this.reducedMotion = e.matches;
    });

    this.dragging = false;
    this.lastY = 0;

    this.bindEvents();
  }

  markInteracted() {
    if (!this.hasInteracted) {
      this.hasInteracted = true;
      this.onFirstInteract();
    }
  }

  pushSpeed(delta, setDirection = true) {
    if (!delta) return;
    if (setDirection && Math.abs(delta) > 0.0005) {
      this.driftDir = delta > 0 ? 1 : -1;
    }
    this.speed = clamp(this.speed + delta, -MAX_SPEED, MAX_SPEED);
  }

  jumpTo(targetT) {
    this.T = targetT;
    this.speed = this.reducedMotion || this.paused ? 0 : this.driftDir * DRIFT_SPEED;
  }

  bindEvents() {
    // Wheel / trackpad
    window.addEventListener(
      'wheel',
      (e) => {
        if (this.isInputBlocked()) return;
        e.preventDefault();
        let dy = e.deltaY;
        if (e.deltaMode === 1) dy *= 16;
        else if (e.deltaMode === 2) dy *= window.innerHeight;
        const push = clamp(dy, -240, 240) * 0.0022;
        if (push !== 0) {
          this.markInteracted();
          this.pushSpeed(push, true);
        }
      },
      { passive: false }
    );

    // Mouse drag
    this.canvas.addEventListener('mousedown', (e) => {
      if (e.button !== 0 || this.isInputBlocked()) return;
      this.dragging = true;
      this.lastY = e.clientY;
      this.canvas.classList.add('is-grabbing');
      this.markInteracted();
    });

    window.addEventListener('mousemove', (e) => {
      if (!this.dragging) return;
      const dy = this.lastY - e.clientY; // upward = positive
      this.lastY = e.clientY;
      if (dy !== 0) {
        this.pushSpeed(dy * 0.008, true);
      }
    });

    window.addEventListener('mouseup', () => {
      if (this.dragging) {
        this.dragging = false;
        this.canvas.classList.remove('is-grabbing');
      }
    });

    // Touch drag
    this.canvas.addEventListener(
      'touchstart',
      (e) => {
        if (this.isInputBlocked() || e.touches.length === 0) return;
        this.dragging = true;
        this.lastY = e.touches[0].clientY;
        this.markInteracted();
      },
      { passive: true }
    );

    window.addEventListener(
      'touchmove',
      (e) => {
        if (!this.dragging || e.touches.length === 0) return;
        const y = e.touches[0].clientY;
        const dy = this.lastY - y;
        this.lastY = y;
        if (dy !== 0) {
          this.pushSpeed(dy * 0.008, true);
        }
      },
      { passive: true }
    );

    window.addEventListener('touchend', () => {
      this.dragging = false;
    });

    // Keyboard controls
    window.addEventListener('keydown', (e) => {
      if (this.isInputBlocked()) return;
      const tag = document.activeElement?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;

      if (e.code === 'ArrowDown' || e.code === 'PageDown') {
        e.preventDefault();
        this.markInteracted();
        this.pushSpeed(0.9, true);
      } else if (e.code === 'ArrowUp' || e.code === 'PageUp') {
        e.preventDefault();
        this.markInteracted();
        this.pushSpeed(-0.9, true);
      } else if (e.code === 'Space') {
        e.preventDefault();
        this.markInteracted();
        this.paused = !this.paused;
      }
    });
  }

  step(dtSec) {
    const dt = Math.min(Math.max(dtSec, 0), 0.1);
    const targetDrift = this.reducedMotion || this.paused ? 0 : this.driftDir * DRIFT_SPEED;

    const rate = Math.abs(this.speed) > Math.abs(targetDrift) ? 1.6 : 0.8;
    this.speed += (targetDrift - this.speed) * (1 - Math.exp(-rate * dt));
    this.speed = clamp(this.speed, -MAX_SPEED, MAX_SPEED);

    this.T += this.speed * dt;
    return {
      T: this.T,
      dir: this.speed !== 0 ? (this.speed > 0 ? 1 : -1) : this.driftDir,
      absSpeed: Math.abs(this.speed),
      reducedMotion: this.reducedMotion
    };
  }
}
