export class GameAudio {
  private context?: AudioContext;
  private master?: GainNode;

  unlock(): void {
    if (!this.context) {
      this.context = new AudioContext();
      this.master = this.context.createGain();
      this.master.gain.value = 0.17;
      this.master.connect(this.context.destination);
    }
    void this.context.resume();
  }

  jump(): void { this.tone(210, 490, 0.14, 'square', 0.32); }
  land(): void { this.tone(95, 55, 0.11, 'triangle', 0.4); }
  collect(): void {
    this.tone(580, 930, 0.12, 'sine', 0.36);
    window.setTimeout(() => this.tone(880, 1320, 0.15, 'sine', 0.28), 65);
  }
  checkpoint(): void {
    [0, 100, 210].forEach((delay, index) => window.setTimeout(() => this.tone(260 + index * 170, 400 + index * 220, 0.18, 'triangle', 0.32), delay));
  }

  private tone(from: number, to: number, duration: number, type: OscillatorType, gain: number): void {
    if (!this.context || !this.master) return;
    const now = this.context.currentTime;
    const oscillator = this.context.createOscillator();
    const envelope = this.context.createGain();
    oscillator.type = type;
    oscillator.frequency.setValueAtTime(from, now);
    oscillator.frequency.exponentialRampToValueAtTime(Math.max(1, to), now + duration);
    envelope.gain.setValueAtTime(0.0001, now);
    envelope.gain.exponentialRampToValueAtTime(gain, now + 0.012);
    envelope.gain.exponentialRampToValueAtTime(0.0001, now + duration);
    oscillator.connect(envelope).connect(this.master);
    oscillator.start(now);
    oscillator.stop(now + duration + 0.03);
  }
}
