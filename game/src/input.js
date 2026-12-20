// Keyboard by KeyboardEvent.code (layout-proof) plus Pointer Events:
// drag to steer, on-screen DROP / throttle buttons for touch.
export class FlightInput {
  constructor(canvas, onAction) {
    this.keys = new Set();
    this.onAction = onAction;
    this.drag = null;       // {id, startX, startY, x, y}
    this.steerTouch = { x: 0, y: 0 };
    this.buttons = [];      // filled by the renderer each frame: {id,x,y,w,h}
    this.pressedButton = null;

    addEventListener('keydown', (e) => {
      if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) e.preventDefault();
      if (!e.repeat) {
        if (e.code === 'Space') onAction('drop');
        if (e.code === 'Enter') onAction('confirm');
        if (e.code === 'KeyP' || e.code === 'Escape') onAction('pause');
        if (e.code === 'KeyR') onAction('restart');
        if (e.code === 'KeyM') onAction('mute');
      }
      this.keys.add(e.code);
    });
    addEventListener('keyup', (e) => this.keys.delete(e.code));
    addEventListener('blur', () => { this.keys.clear(); this.drag = null; this.steerTouch = { x: 0, y: 0 }; });

    canvas.addEventListener('pointerdown', (e) => {
      canvas.setPointerCapture(e.pointerId);
      const hit = this.buttons.find((b) =>
        e.clientX >= b.x && e.clientX <= b.x + b.w && e.clientY >= b.y && e.clientY <= b.y + b.h);
      if (hit) {
        this.pressedButton = hit.id;
        onAction(hit.id);
        return;
      }
      this.drag = { id: e.pointerId, startX: e.clientX, startY: e.clientY };
      onAction('confirm');
    });
    canvas.addEventListener('pointermove', (e) => {
      if (!this.drag || e.pointerId !== this.drag.id) return;
      const dx = (e.clientX - this.drag.startX) / 130;
      const dy = (e.clientY - this.drag.startY) / 130;
      this.steerTouch.x = Math.max(-1, Math.min(1, dx));
      this.steerTouch.y = Math.max(-1, Math.min(1, -dy));
    });
    const end = (e) => {
      if (this.drag && e.pointerId === this.drag.id) {
        this.drag = null;
        this.steerTouch = { x: 0, y: 0 };
      }
      this.pressedButton = null;
    };
    canvas.addEventListener('pointerup', end);
    canvas.addEventListener('pointercancel', end);
  }

  // -1..1 roll (left/right) and pitch (down/up) from keys or touch drag.
  axes() {
    const k = this.keys;
    let roll = 0, pitch = 0;
    if (k.has('KeyA') || k.has('ArrowLeft')) roll -= 1;
    if (k.has('KeyD') || k.has('ArrowRight')) roll += 1;
    if (k.has('KeyW') || k.has('ArrowUp')) pitch += 1;
    if (k.has('KeyS') || k.has('ArrowDown')) pitch -= 1;
    if (roll === 0) roll = this.steerTouch.x;
    if (pitch === 0) pitch = this.steerTouch.y;
    return { roll, pitch };
  }

  throttleDelta() {
    const k = this.keys;
    let d = 0;
    if (k.has('ShiftLeft') || k.has('ShiftRight') || k.has('KeyE')) d += 1;
    if (k.has('ControlLeft') || k.has('ControlRight') || k.has('KeyQ')) d -= 1;
    return d;
  }
}
