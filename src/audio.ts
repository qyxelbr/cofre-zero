// Sintetizador Web Audio de tensão crescente para COFRE ZERO

export class VaultAudio {
  private ctx: AudioContext | null = null;

  unlock(): void {
    if (typeof window === 'undefined') return;
    if (!this.ctx) {
      const Ctx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (Ctx) this.ctx = new Ctx();
    }
    if (this.ctx && this.ctx.state === 'suspended') void this.ctx.resume();
  }

  playSafe(step: number): void {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    const freq = 360 + Math.min(step, 16) * 48;
    this.tone(freq, 'triangle', 0.1, 0.2, now);
    this.tone(freq * 1.5, 'sine', 0.14, 0.14, now + 0.03);
  }

  playGem(): void {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    this.tone(784, 'sine', 0.12, 0.2, now);
    this.tone(1046.5, 'sine', 0.18, 0.2, now + 0.05);
  }

  playAlarm(): void {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    this.tone(180, 'sawtooth', 0.22, 0.24, now);
    this.tone(130, 'sawtooth', 0.3, 0.24, now + 0.14);
  }

  playCashout(): void {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    this.tone(523.25, 'triangle', 0.1, 0.2, now);
    this.tone(659.25, 'triangle', 0.1, 0.2, now + 0.07);
    this.tone(1046.5, 'sine', 0.28, 0.24, now + 0.14);
  }

  private tone(freq: number, type: OscillatorType, dur: number, vol: number, start: number): void {
    if (!this.ctx) return;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, start);
    gain.gain.setValueAtTime(vol, start);
    gain.gain.exponentialRampToValueAtTime(0.001, start + dur);
    osc.connect(gain);
    gain.connect(this.ctx.destination);
    osc.start(start);
    osc.stop(start + dur + 0.01);
  }
}
