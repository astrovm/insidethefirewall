const FADE_OUT = 0.2;
const FADE_IN = 0.3;

/** Fades to black, makes a change while the screen is black, then fades back in. */
export class Fader {
  /** 0 is clear, 1 is black. */
  value = 0;
  private change: (() => void) | null = null;
  private fadingIn = false;

  get busy(): boolean {
    return this.change !== null;
  }

  /** Ignored while another change is waiting, so double clicks don't start two games. */
  to(change: () => void): void {
    if (this.change) return;
    this.change = change;
  }

  /** Starts black and fades in, replacing any queued change. */
  fadeIn(): void {
    this.change = null;
    this.value = 1;
    this.fadingIn = true;
  }

  update(seconds: number): void {
    const change = this.change;
    if (change) {
      this.value = Math.min(1, this.value + seconds / FADE_OUT);
      if (this.value < 1) return;
      this.change = null;
      this.fadingIn = true;
      change();
    } else if (this.fadingIn) {
      this.value = Math.max(0, this.value - seconds / FADE_IN);
      if (this.value === 0) this.fadingIn = false;
    }
  }
}
