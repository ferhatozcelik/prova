const D2R = Math.PI / 180, R2D = 180 / Math.PI;
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const PT3C = 1 / Math.sqrt(Math.pow(2, 1 / 3) - 1), PT2C = 1 / Math.sqrt(Math.SQRT2 - 1);

export const TASARIM = {
  kaynak: 'Simple Drone v23',
  kutle: 0.57345,
  Ixx: 0.0040928, Iyy: 0.0037811, Izz: 0.0059004,
  itkiMax: 1.0703363914373087 * 9.80665,
  tork: 1.41575908946832e-08 / 1.224078418993146e-06,
  surtunme: 0.268,
  motorTau: 0.035, devirMax: 27968 * 2 * Math.PI / 60, rotorJ: 9e-6, akis: 0.54, diskAlan: Math.PI * 0.0635 ** 2, hava: 1.225,
  motorlar: [
    { ad: 'Sağ arka', x: -0.07251, y: -0.09436, cw: 1 },
    { ad: 'Sağ ön', x: 0.08307, y: -0.09431, cw: -1 },
    { ad: 'Sol arka', x: -0.07249, y: 0.09433, cw: -1 },
    { ad: 'Sol ön', x: 0.08299, y: 0.09436, cw: 1 }
  ],
  ayakZ: -0.0313,
  temas: [[.0686, .014, -.0313], [.0686, -.014, -.0313], [.0406, .043, -.0313], [.0406, -.043, -.0313], [-.0354, .043, -.0313], [-.0354, -.043, -.0313], [-.0724, .013, -.0313], [-.0724, -.013, -.0313],
    [.083, .094, -.018], [.083, -.094, -.018], [-.0725, .094, -.018], [-.0725, -.094, -.018], [.12, .12, .002], [.12, -.12, .002], [-.11, .12, .002], [-.11, -.12, .002], [.056, 0, .038], [-.047, 0, .038]]
};
const MIX = [[-1, 1, -1], [-1, -1, 1], [1, 1, 1], [1, -1, -1]];

export function ayarOku(metin) {
  const ana = {}, prof = {}, hiz = {}, aux = [], ozellik = {};
  let yer = ana, ap = 0, ar = 0;
  for (const ham of metin.split('\n')) {
    const s = ham.trim(); let m;
    if ((m = /^profile (\d)/.exec(s))) { ap = +m[1]; yer = prof[ap] ||= {}; }
    else if ((m = /^rateprofile (\d)/.exec(s))) { ar = +m[1]; yer = hiz[ar] ||= {}; }
    else if ((m = /^set (\S+) = (.*)$/.exec(s))) yer[m[1]] = m[2].trim();
    else if ((m = /^feature (-?)(\S+)/.exec(s))) ozellik[m[2]] = !m[1];
    else if ((m = /^aux \d+ (\d+) (\d+) (\d+) (\d+)/.exec(s)) && +m[3] < +m[4]) aux.push({ mod: +m[1], kanal: 4 + +m[2], lo: +m[3], hi: +m[4] });
  }
  if (!aux.some(a => a.mod === 0)) aux.unshift({ mod: 0, kanal: 4, lo: 1700, hi: 2100 });
  return { ham: { ...ana, ...prof[ap], ...hiz[ar] }, aux, ozellik };
}

class Pt {
  constructor(n) { this.n = n; this.s = new Float64Array(n); }
  f(x, hz, dt) {
    if (!(hz > 0)) return x;
    const c = this.n === 3 ? PT3C : this.n === 2 ? PT2C : 1;
    const k = dt / (1 / (2 * Math.PI * hz * c) + dt);
    for (let i = 0; i < this.n; i++) { this.s[i] += k * (x - this.s[i]); x = this.s[i]; }
    return x;
  }
}
const dizi = (n, f) => Array.from({ length: n }, (_, i) => f(i));

export class Sim {
  constructor(ayar, fizik = TASARIM) {
    this.fizik = fizik; this.dt = 1 / 4000;
    this.kartYonu = 180; this.ruzgar = 0; this.otomatik = true; this.kalkisH = 1; this.otoKanal = 6; this.otoIzin = true; this.otoNeden = '';
    this.rc = [1500, 1500, 1500, 1000, 1000, 1000, 1000, 1000]; this.rcVar = true;
    this.olayNo = 0; this.ayarla(ayar); this.sifirla();
  }
  ayarla(ayar) {
    this.ayar = ayar; const h = ayar.ham;
    const n = (k, d = 0) => { const v = parseFloat(h[k]); return Number.isFinite(v) ? v : d; };
    const E = ['roll', 'pitch', 'yaw'];
    this.c = {
      P: E.map(e => n('p_' + e) * 0.032029), I: E.map(e => n('i_' + e) * 0.244381),
      D: E.map(e => n('d_' + e) * 0.000529), F: E.map(e => n('f_' + e) * 0.013754),
      dMin: E.map(e => { const d = n('d_' + e), m = n('d_min_' + e); return m > 0 && m < d ? m / d : 0; }),
      dMinGain: 0.00008 * n('d_max_gain', 37) / 35,
      rc: E.map(e => n(e + '_rc_rate') * 10), sr: E.map(e => n(e + '_srate') * 10), ex: E.map(e => n(e + '_expo') / 100),
      aciLimit: n('angle_limit', 60), aciP: n('angle_p_gain', 50) / 10, aciF: n('angle_feedforward', 50) / 100,
      aciFHz: 1000 / (2 * Math.PI * n('angle_feedforward_smoothing_ms', 80)), dunya: n('angle_earth_ref', 100) / 100,
      mid: n('thr_mid', 50) / 100, expo: n('thr_expo') / 100, limTip: h.throttle_limit_type || 'OFF', lim: n('throttle_limit_percent', 100) / 100,
      boost: n('throttle_boost') / 10, boostHz: n('throttle_boost_cutoff', 15),
      gazHz: n('rc_smoothing_throttle_cutoff') || 130 * 1.5 / (1 + n('rc_smoothing_auto_factor_throttle', 30) / 10),
      cubukHz: n('rc_smoothing_setpoint_cutoff') || 130 * 1.5 / (1 + n('rc_smoothing_auto_factor', 30) / 10),
      minCheck: n('min_check', 1050), kucukAci: n('small_angle', 25), dusukGazPid: h.pid_at_min_throttle === 'ON',
      bosta: n('dshot_idle_value', 550) / 10000, egimGaz: n('thr_corr_value') / 1000, egimAci: n('thr_corr_angle', 800) / 10, yon: n('align_board_yaw'), yawTers: h.yaw_motors_reversed === 'ON',
      pidLim: [n('pidsum_limit', 500), n('pidsum_limit', 500), n('pidsum_limit_yaw', 400)], iLim: n('iterm_limit', 400),
      windup: 1 / Math.max(0.01, 1 - n('iterm_windup', 85) / 100), relaxHz: n('iterm_relax_cutoff', 15), relax: (h.iterm_relax || 'RP') !== 'OFF',
      tpa: n('tpa_rate', 65) / 100, tpaBp: (n('tpa_breakpoint', 1350) - 1000) / 1000, tpaPD: h.tpa_mode === 'PD',
      dMin1: n('dterm_lpf1_dyn_min_hz'), dMax1: n('dterm_lpf1_dyn_max_hz'), d1: n('dterm_lpf1_static_hz'), d2: n('dterm_lpf2_static_hz'),
      g1: n('gyro_lpf1_dyn_min_hz') || n('gyro_lpf1_static_hz'), g2: n('gyro_lpf2_static_hz'), yawLp: n('yaw_lowpass_hz', 100),
      airmode: !!ayar.ozellik.AIRMODE, fsGecikme: n('failsafe_delay', 15) / 10
    };
  }
  sifirla() {
    this.p = [0, 0, -this.fizik.ayakZ]; this.v = [0, 0, 0]; this.q = [1, 0, 0, 0]; this.w = [0, 0, 0];
    this.u = [0, 0, 0, 0]; this.vi = [0, 0, 0, 0]; this.cikis = [0, 0, 0, 0]; this.t = 0;
    this.kurulu = false; this.armHazir = false; this.devrildi = false; this.olay = ''; this.neden = ''; this.sonInis = null; this.enYuksek = 0;
    this.yerde = true; this.rcYok = 0; this.gaz = 0; this.mixAralik = 0;
    this.oto = { mod: 'kapali', acik: null, vRef: 0, zI: 0, gaz: 0, hedef: 0, cubuk: false, temas: 0 };
    this.fc = this.fcSifir();
  }
  fcSifir() {
    return {
      I: [0, 0, 0], dOnce: [0, 0, 0], hedef: [0, 0], hedefOnce: [0, 0], yawSp: 0, sp: [0, 0, 0],
      gaz: new Pt(3), cubuk: dizi(3, () => new Pt(3)), ff: dizi(2, () => new Pt(3)), aci: dizi(2, () => new Pt(3)), boost: new Pt(1),
      g1: dizi(3, () => new Pt(1)), g2: dizi(3, () => new Pt(1)), d1: dizi(3, () => new Pt(1)), d2: dizi(3, () => new Pt(1)),
      relax: dizi(3, () => new Pt(1)), yawP: new Pt(1), dr: dizi(3, () => new Pt(2)), dl: dizi(3, () => new Pt(2)), ilk: true
    };
  }
  mod(no) { return this.ayar.aux.some(a => a.mod === no && this.rc[a.kanal] >= a.lo && this.rc[a.kanal] < a.hi); }
  hiz(e, x) {
    const c = this.c, a = Math.abs(x), ex = c.ex[e];
    return x * c.rc[e] + Math.max(0, c.sr[e] - c.rc[e]) * a * (Math.pow(x, 5) * ex + x * (1 - ex));
  }
  gazEgrisi(pwm) {
    const c = this.c, x = clamp((pwm - c.minCheck) / (2000 - c.minCheck), 0, 1);
    const t = x - c.mid, y = t > 0 ? 1 - c.mid : c.mid;
    return y > 0 ? clamp(c.mid + t * (1 - c.expo + c.expo * t * t / (y * y)), 0, 1) : x;
  }
  limit(g) { const c = this.c; return c.limTip === 'SCALE' ? g * c.lim : c.limTip === 'CLIP' ? Math.min(g, c.lim) : g; }
  yukariDunya() { const [w, x, y, z] = this.q; return [2 * (x * z + w * y), 2 * (y * z - w * x), 1 - 2 * (x * x + y * y)]; }
  yukari() { const [w, x, y, z] = this.q; return [2 * (x * z - w * y), 2 * (y * z + w * x), 1 - 2 * (x * x + y * y)]; }
  aciBul(u) { return [Math.atan2(u[1], u[2]) * R2D, Math.asin(clamp(-u[0], -1, 1)) * R2D]; }
  gercekAci() { return this.aciBul(this.yukari()); }
  motorYonu(i) { return this.fizik.motorlar[i].cw * (this.c.yawTers ? -1 : 1); }
  yonu() { const [w, x, y, z] = this.q; return Math.atan2(2 * (w * z + x * y), 1 - 2 * (y * y + z * z)) * R2D; }
  kartta(v) {
    const d = (this.c.yon - this.kartYonu) * D2R, k = Math.cos(d), s = Math.sin(d);
    return [v[0] * k - v[1] * s, v[0] * s + v[1] * k, v[2]];
  }
  kartAci() { return this.aciBul(this.kartta(this.yukari())); }
  dunyaya(b) {
    const [w, x, y, z] = this.q, [a, c, d] = b;
    const tx = 2 * (y * d - z * c), ty = 2 * (z * a - x * d), tz = 2 * (x * c - y * a);
    return [a + w * tx + y * tz - z * ty, c + w * ty + z * tx - x * tz, d + w * tz + x * ty - y * tx];
  }
  armKontrol(dt) {
    const c = this.c, istek = this.mod(0);
    this.rcYok = this.rcVar ? 0 : this.rcYok + dt;
    if (!istek) { if (this.devrildi) this.sifirla(); this.armHazir = this.rcVar; this.kurulu = false; this.neden = ''; return; }
    if (this.kurulu) {
      if (this.rcYok > c.fsGecikme) { this.kurulu = false; this.armHazir = false; this.neden = 'Sinyal koptu, motorlar durdu'; this.olayNo++; this.olay = 'Sinyal koptu'; }
      return;
    }
    const a = this.kartAci();
    if (this.devrildi) this.neden = 'Devrildi. Anahtarı kapat, baştan başlar';
    else if (!this.rcVar) this.neden = 'Kumanda sinyali yok';
    else if (this.rc[3] >= c.minCheck) { this.neden = 'Gaz aşağıda değil'; this.armHazir = false; }
    else if (!this.armHazir) this.neden = 'Anahtarı kapatıp tekrar aç';
    else if (c.kucukAci < 180 && Math.hypot(a[0], a[1]) > c.kucukAci) this.neden = 'Drone çok eğik';
    else { this.kurulu = true; this.neden = ''; this.olay = ''; this.fc = this.fcSifir(); this.enYuksek = 0; this.sonInis = null; }
  }
  kontrol(dt) {
    const c = this.c, f = this.fc;
    const gy = this.kartta(this.w).map((g, i) => f.g2[i].f(f.g1[i].f(g * R2D, c.g1, dt), c.g2, dt));
    const aci = this.kartAci(), aciModu = this.aciModu = this.mod(1);
    const ham = clamp(this.rc[3], 1000, 2000);
    let egri = f.gaz.f(this.gazEgrisi(ham), c.gazHz, dt);
    if (aciModu && c.egimGaz > 0) {
      const k = this.yukari()[2];
      if (k > 0.015) egri += c.egimGaz * Math.sin(Math.min(90, Math.acos(Math.min(1, k)) * R2D * 90 / c.egimAci) * D2R);
    }
    let gaz = this.limit(clamp(egri, 0, 1));
    const dusuk = this.rc[3] < c.minCheck && this.oto.mod === 'kapali';
    const tpa = 1 - (c.tpaBp < 1 ? c.tpa / (1 - c.tpaBp) : 0) * Math.max(0, gaz - c.tpaBp);
    if (c.boost > 0) gaz = clamp(gaz + c.boost * (gaz - f.boost.f(gaz, c.boostHz, dt)), 0, 1);
    if (this.oto.mod !== 'kapali') gaz = this.otoGaz(dt);
    const x = [0, 1, 2].map(e => clamp((this.rc[e] - 1500) / 500, -1, 1) * (e === 2 ? -1 : 1));
    const sp = x.map((v, e) => f.cubuk[e].f(this.hiz(e, v), c.cubukHz, dt));
    const eski = [f.hedef[0], f.hedef[1]];
    if (aciModu) for (let e = 0; e < 2; e++) {
      const hedef = c.aciLimit * sp[e] / Math.max(1, c.sr[e], c.rc[e]);
      const ff = f.ff[e].f((hedef - f.hedefOnce[e]) / dt * c.aciF, c.aciFHz, dt);
      const yan = Math.sin(eski[1 - e] * D2R) * (e === 0 ? -1 : 1);
      sp[e] = f.aci[e].f((hedef - aci[e]) * c.aciP + ff + sp[2] * yan * c.dunya, 50, dt);
      f.hedef[e] = f.hedefOnce[e] = hedef;
    }
    const dyn = c.dMin1 > 0 ? (c.dMax1 - c.dMin1) * (gaz * (1 - gaz) * 0.5 + gaz) + c.dMin1 : c.d1;
    const windup = clamp((1 - this.mixAralik) * c.windup, 0, 1);
    const top = [0, 0, 0];
    for (let e = 0; e < 3; e++) {
      const hata = sp[e] - gy[e];
      let P = c.P[e] * hata * (c.tpaPD ? tpa : 1);
      if (e === 2) P = f.yawP.f(P, c.yawLp, dt);
      let iHata = hata;
      if (c.relax && e < 2) iHata *= Math.max(0, 1 - Math.abs(sp[e] - f.relax[e].f(sp[e], c.relaxHz, dt)) / 40);
      f.I[e] = clamp(f.I[e] + c.I[e] * windup * dt * iHata, -c.iLim, c.iLim);
      const gd = f.d2[e].f(f.d1[e].f(gy[e], dyn, dt), c.d2, dt);
      const delta = f.ilk ? 0 : -(gd - f.dOnce[e]) / dt; f.dOnce[e] = gd;
      let D = c.D[e] * delta;
      if (c.dMin[e] > 0) {
        const g = Math.abs(f.dr[e].f(delta, 85, dt)) * c.dMinGain;
        D *= Math.min(1, f.dl[e].f(c.dMin[e] + (1 - c.dMin[e]) * g, 35, dt));
      }
      const F = aciModu && e < 2 ? 0 : c.F[e] * (f.ilk ? 0 : (sp[e] - f.sp[e]) / dt) * 0.01;
      f.sp[e] = sp[e]; top[e] = P + f.I[e] + D * tpa + F;
    }
    f.ilk = false;
    if (dusuk && !c.airmode) { f.I.fill(0); if (!c.dusukGazPid) top.fill(0); }
    this.pid = top;
    const s = top.map((v, e) => clamp(v, -c.pidLim[e], c.pidLim[e]) / 1000);
    if (!c.yawTers) s[2] = -s[2];
    const mix = MIX.map(m => s[0] * m[0] + s[1] * m[1] + s[2] * m[2]);
    const mx = Math.max(0, ...mix), mn = Math.min(0, ...mix); this.mixAralik = mx - mn;
    const oran = (!c.airmode && gaz < 0.5 ? 0.5 + gaz : 1) / Math.max(1, mx - mn);
    const g2 = clamp(gaz, -mn * oran, 1 - mx * oran);
    this.gaz = gaz;
    this.cikis = mix.map(m => clamp(c.bosta + (1 - c.bosta) * (m * oran + g2), c.bosta, 1));
  }
  askiCikis(egim = 1) {
    const u = Math.sqrt(this.fizik.kutle * 9.80665 / 4 / this.fizik.itkiMax / Math.max(0.5, egim));
    return (u - this.c.bosta) / (1 - this.c.bosta);
  }
  otoDolu() { return this.ayar.aux.some(a => a.kanal === this.otoKanal && (a.mod === 0 || a.lo > 1000)); }
  otoKontrol(dt) {
    const o = this.oto, acik = this.rc[this.otoKanal] > 1700, once = o.acik;
    if (!this.kurulu || !this.otomatik || this.otoDolu()) { o.mod = 'kapali'; o.acik = this.kurulu ? acik : null; return; }
    if (once === null) { o.acik = acik; return; }
    o.acik = acik;
    if (acik && !once) {
      const h = this.yukseklik(), yerden = this.yerde && h < 0.1;
      if (yerden && !this.otoIzin) { this.olayNo++; this.olay = 'Otomatik kalkış kilitli: ' + this.otoNeden; return; }
      if (o.mod === 'kapali') { o.vRef = yerden ? 0 : this.v[2]; o.zI = 0; o.gaz = yerden ? this.gaz : this.askiCikis(); }
      o.mod = yerden ? 'kalkis' : 'aski'; o.hedef = yerden ? this.kalkisH : Math.max(this.kalkisH, h); o.cubuk = false; o.temas = 0;
      this.olayNo++; this.olay = yerden ? 'Otomatik kalkış' : 'Havada sabit';
    } else if (!acik && once && o.mod !== 'kapali') { o.mod = 'inis'; o.temas = 0; this.olayNo++; this.olay = 'Otomatik iniş'; }
    if (o.mod === 'inis') {
      o.temas = this.yerde ? o.temas + dt : 0;
      if (o.temas > 0.4) { this.kurulu = false; this.armHazir = false; o.mod = 'kapali'; this.olayNo++; this.olay = 'İniş tamam, motorlar durdu'; }
    }
  }
  otoGaz(dt) {
    const o = this.oto, t = this.t, x = (clamp(this.rc[3], 1000, 2000) - 1500) / 500, aski = this.askiCikis(this.yukari()[2]);
    const olcum = this.yukseklik() + 0.06 * Math.sin(t * 0.31) + 0.03 * Math.sin(t * 0.83 + 1);
    if (Math.abs(x) < 0.2) o.cubuk = true;
    let istek = 0;
    if (o.mod === 'aski' && o.cubuk && this.rc[3] >= this.c.minCheck && Math.abs(x) >= 0.2) istek = (x - Math.sign(x) * 0.2) / 0.8 * 0.6;
    if (istek) o.hedef = clamp(o.hedef + istek * dt, 0.4, 10);
    if (o.mod === 'kalkis' && Math.abs(olcum - o.hedef) < 0.08) o.mod = 'aski';
    const vHedef = o.mod === 'inis' ? (olcum > 0.5 ? -0.35 : -0.18) : clamp((o.hedef - olcum) * 0.9 + istek, -0.5, o.mod === 'kalkis' ? 0.4 : 0.6);
    if (this.yerde && o.mod !== 'inis' && o.gaz < aski) { o.vRef = 0; o.zI = 0; o.gaz = Math.min(aski, o.gaz + 0.3 * dt); return o.gaz; }
    if (this.yerde && o.mod === 'inis') { o.gaz = Math.max(0, o.gaz - 0.6 * dt); return o.gaz; }
    o.vRef += clamp(vHedef - o.vRef, -0.5 * dt, 0.5 * dt);
    const hata = o.vRef - this.v[2]; o.zI = clamp(o.zI + hata * 0.15 * dt, -0.1, 0.1);
    o.gaz = clamp(aski + hata * 0.1 + o.zI, 0.05, 0.65);
    return o.gaz;
  }
  esinti() { return this.ruzgar * (1 + 0.25 * Math.sin(this.t * 0.7) + 0.15 * Math.sin(this.t * 1.9)) * clamp(this.p[2], 0.2, 1); }
  adim() {
    const dt = this.dt, F = this.fizik; this.t += dt;
    this.armKontrol(dt); this.otoKontrol(dt);
    if (this.kurulu) this.kontrol(dt); else { this.cikis.fill(0); this.gaz = 0; this.aciModu = this.mod(1); }
    const tau = [0, 0, 0], yk = this.yukari(), yd = this.yukariDunya(); let it = 0;
    const bv = [this.v[0], this.v[1] - this.esinti(), this.v[2]], va = bv[0] * yd[0] + bv[1] * yd[1] + bv[2] * yd[2];
    const vd = Math.sqrt(Math.max(0, bv[0] ** 2 + bv[1] ** 2 + bv[2] ** 2 - va * va));
    for (let i = 0; i < 4; i++) {
      const ivme = (this.cikis[i] - this.u[i]) / F.motorTau; this.u[i] += ivme * dt;
      const u0 = this.u[i], T0 = F.itkiMax * u0 * u0, vh = Math.sqrt(T0 / (2 * F.hava * F.diskAlan)), m = F.motorlar[i];
      const T = Math.max(0, T0 - F.akis * u0 * (this.vi[i] - vh + va));
      this.vi[i] += (T / (2 * F.hava * F.diskAlan * Math.max(1, Math.hypot(vd, va + this.vi[i]))) - this.vi[i]) * Math.min(1, dt / 0.02);
      it += T; tau[0] += m.y * T; tau[1] -= m.x * T; tau[2] += this.motorYonu(i) * (F.tork * F.itkiMax * u0 * u0 + F.rotorJ * F.devirMax * ivme);
    }
    const kuv = this.dunyaya([0, 0, it]); kuv[2] -= F.kutle * 9.80665;
    kuv[0] -= F.surtunme * this.v[0]; kuv[1] -= F.surtunme * bv[1]; kuv[2] -= F.surtunme * this.v[2];
    let temas = false; const u = yk;
    for (const [ax, ay, az] of F.temas) {
      const r = this.dunyaya([ax, ay, az]), h = this.p[2] + r[2];
      if (h >= 0) continue;
      temas = true;
      const ww = this.dunyaya(this.w);
      const hx = this.v[0] + ww[1] * r[2] - ww[2] * r[1], hy = this.v[1] + ww[2] * r[0] - ww[0] * r[2], hz = this.v[2] + ww[0] * r[1] - ww[1] * r[0];
      const N = Math.max(0, -h * 700 - hz * 12), sur = Math.hypot(hx, hy), k = Math.min(0.7 * N / Math.max(sur, 1e-6), 12);
      const fx = -hx * k, fy = -hy * k;
      kuv[0] += fx; kuv[1] += fy; kuv[2] += N;
      const tw = [r[1] * N - r[2] * fy, r[2] * fx - r[0] * N, r[0] * fy - r[1] * fx], q = this.q;
      this.q = [q[0], -q[1], -q[2], -q[3]]; const tb = this.dunyaya(tw); this.q = q;
      tau[0] += tb[0]; tau[1] += tb[1]; tau[2] += tb[2];
    }
    if (temas && !this.yerde && this.enYuksek > 0.15) {
      this.sonInis = -this.v[2];
      if (this.sonInis > 2.5) { this.olayNo++; this.olay = 'Sert düşüş'; } else if (!this.devrildi) { this.olayNo++; this.olay = this.sonInis > 1.2 ? 'Sert iniş' : 'Yumuşak iniş'; }
      this.enYuksek = 0;
    }
    if (this.kurulu && !temas) this.enYuksek = Math.max(this.enYuksek, this.p[2] + F.ayakZ);
    this.yerde = temas;
    if (temas && u[2] < 0.4 && !this.devrildi) { this.devrildi = true; this.kurulu = false; this.olayNo++; this.olay = 'Takla attı'; }
    const w = this.w;
    w[0] += dt * (tau[0] - (F.Izz - F.Iyy) * w[1] * w[2]) / F.Ixx;
    w[1] += dt * (tau[1] - (F.Ixx - F.Izz) * w[2] * w[0]) / F.Iyy;
    w[2] += dt * (tau[2] - (F.Iyy - F.Ixx) * w[0] * w[1] - 0.002 * w[2]) / F.Izz;
    for (let i = 0; i < 3; i++) { this.v[i] += dt * kuv[i] / F.kutle; this.p[i] += dt * this.v[i]; }
    const [a, b, c, d] = this.q, h = dt / 2;
    const n = [a - h * (b * w[0] + c * w[1] + d * w[2]), b + h * (a * w[0] + c * w[2] - d * w[1]), c + h * (a * w[1] - b * w[2] + d * w[0]), d + h * (a * w[2] + b * w[1] - c * w[0])];
    const l = Math.hypot(...n); this.q = n.map(v => v / l);
  }
  ilerle(sn) { for (let k = Math.round(sn / this.dt); k > 0; k--) this.adim(); }
  yukseklik() { return Math.max(0, this.p[2] + this.fizik.ayakZ); }
  askiGazi() {
    const c = this.c, ist = (Math.sqrt(this.fizik.kutle * 9.80665 / 4 / this.fizik.itkiMax) - c.bosta) / (1 - c.bosta);
    for (let p = 1000; p <= 2000; p++) if (this.limit(this.gazEgrisi(p)) >= ist) return p;
    return null;
  }
}
