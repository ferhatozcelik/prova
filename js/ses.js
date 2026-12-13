export class Ses {
  ac() {
    if (this.c) { this.c.resume(); this.acik = true; return; }
    const c = this.c = new AudioContext(); this.acik = true; this.ana = c.createGain(); this.ana.gain.value = 0; const s = c.createBiquadFilter(); s.type = 'lowpass'; s.frequency.value = 2600; this.suzgec = s; s.connect(this.ana).connect(c.destination);
    this.o = [0, 1, 2, 3].map(i => { const a = c.createOscillator(), g = c.createGain(); a.type = 'sawtooth'; g.gain.value = 0; a.detune.value = i * 7; a.connect(g).connect(s); a.start(); return { a, g }; });
    const b = c.createBuffer(1, c.sampleRate * 2, c.sampleRate), d = b.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    const n = c.createBufferSource(), f = c.createBiquadFilter(); this.g = c.createGain(); this.g.gain.value = 0; n.buffer = b; n.loop = true; f.type = 'bandpass'; f.frequency.value = 900; f.Q.value = .6; n.connect(f).connect(this.g).connect(s); n.start();
  }
  kapat() { this.acik = false; this.ana?.gain.setTargetAtTime(0, this.c.currentTime, .05); }
  guncelle(u, uzak) {
    if (!this.acik) return; const t = this.c.currentTime, y = 1 / (1 + uzak * .35); this.ana.gain.setTargetAtTime(.5 * y, t, .08); this.suzgec.frequency.setTargetAtTime(900 + 2400 * y, t, .1); let m = 0;
    this.o.forEach((o, i) => { m += u[i] / 4; o.a.frequency.setTargetAtTime(30 + u[i] * 1398, t, .03); o.g.gain.setTargetAtTime(Math.min(.09, u[i] * u[i] * .38), t, .04); }); this.g.gain.setTargetAtTime(m * m * .8, t, .05);
  }
}
