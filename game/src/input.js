// Keyboard and mouse input: a live key set for driving, plus click
// coordinates (in canvas pixels) for the menus.
export class Input {
  constructor(canvas) {
    this.keys = new Set();
    this.mouseX = 0;
    this.mouseY = 0;
    this.clicked = null;
    this.pressed = new Set();
    window.addEventListener('keydown', (e) => {
      if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', ' '].includes(e.key)) e.preventDefault();
      if (!e.repeat) this.pressed.add(e.code);
      this.keys.add(e.code);
    });
    window.addEventListener('keyup', (e) => this.keys.delete(e.code));
    window.addEventListener('blur', () => this.keys.clear());
    canvas.addEventListener('mousemove', (e) => {
      const r = canvas.getBoundingClientRect();
      this.mouseX = ((e.clientX - r.left) / r.width) * canvas.width;
      this.mouseY = ((e.clientY - r.top) / r.height) * canvas.height;
    });
    canvas.addEventListener('click', (e) => {
      const r = canvas.getBoundingClientRect();
      this.clicked = {
        x: ((e.clientX - r.left) / r.width) * canvas.width,
        y: ((e.clientY - r.top) / r.height) * canvas.height,
      };
    });
  }

  /** True while any of the codes is held. */
  down(...codes) {
    return codes.some((c) => this.keys.has(c));
  }

  /** True once for a key pressed since the last frame. */
  wasPressed(code) {
    return this.pressed.has(code);
  }

  endFrame() {
    this.pressed.clear();
    this.clicked = null;
  }

  /** Driving controls for the player's car. */
  drive() {
    return {
      throttle: this.down('KeyW', 'ArrowUp'),
      brake: this.down('KeyS', 'ArrowDown'),
      steer: (this.down('KeyD', 'ArrowRight') ? 1 : 0) - (this.down('KeyA', 'ArrowLeft') ? 1 : 0),
      drift: this.down('Space'),
      nitro: this.down('ShiftLeft', 'ShiftRight'),
    };
  }
}

/** Hit test for a rectangular button against a click. */
export function hitButton(btn, click) {
  return !!click && click.x >= btn.x && click.x <= btn.x + btn.w && click.y >= btn.y && click.y <= btn.y + btn.h;
}
