const K = 'drone-sim-kumanda';
const VARSAYILAN = { roll: { e: 0 }, pitch: { e: 1, ters: true }, gaz: { e: 2 }, yaw: { e: 3 }, arm: { e: 4 }, oto: { e: 5 } };
const OYUN_KOLU = { roll: { e: 2 }, pitch: { e: 3, ters: true }, gaz: { e: 1, ters: true }, yaw: { e: 0 }, arm: { d: 0, gecis: true }, oto: { d: 1, gecis: true } };
export const ISLEV = [['roll', 'Sağa / sola'], ['pitch', 'İleri / geri'], ['gaz', 'Gaz'], ['yaw', 'Kendi etrafında dönüş'], ['arm', 'Motor açma'], ['oto', 'Otomatik kalkış ve iniş']];
const acKapa = (a, acik) => acik ? Math.round((a.lo + a.hi) / 2) : a.lo > 1000 ? 1000 : 2000;

export class UsbKumanda {
  constructor() { this.gecis = {}; this.onceki = {}; try { this.kayit = JSON.parse(localStorage.getItem(K)) ?? {}; } catch { this.kayit = {}; } }
  cihaz() { return [...navigator.getGamepads()].find(g => g?.connected && g.axes.length >= 2) ?? null; }
  harita(g) { return this.kayit[g.id] ?? (g.mapping === 'standard' ? OYUN_KOLU : VARSAYILAN); }
  deger(g, h) { if (!h) return -1; const v = h.d !== undefined ? (g.buttons[h.d]?.pressed ? 1 : -1) : g.axes[h.e] ?? -1; return h.ters ? -v : v; }
  oku(armAux, otoKanal) {
    const g = this.cihaz(); if (!g) return null; const h = this.harita(g), rc = Array(8).fill(1000), p = v => Math.round(1500 + v * 500);
    rc[0] = p(this.deger(g, h.roll)); rc[1] = p(this.deger(g, h.pitch)); rc[2] = p(this.deger(g, h.yaw)); rc[3] = p(this.deger(g, h.gaz));
    const anahtar = ad => { const v = this.deger(g, h[ad]) > .3; if (!h[ad]?.gecis) return v; if (v && !this.onceki[ad]) this.gecis[ad] = !this.gecis[ad]; this.onceki[ad] = v; return !!this.gecis[ad]; };
    const oto = anahtar('oto'); if (otoKanal !== armAux.kanal) rc[otoKanal] = oto ? 2000 : 1000; rc[armAux.kanal] = acKapa(armAux, anahtar('arm')); return rc;
  }
  async ata(ad, dur) {
    const g0 = this.cihaz(); if (!g0) throw new Error('USB kumanda yok'); const e0 = [...g0.axes], b0 = g0.buttons.map(b => b.pressed), son = performance.now() + 8000;
    while (performance.now() < son && !dur.iptal) {
      await new Promise(r => setTimeout(r, 30)); const g = this.cihaz(); if (!g) break;
      const d = g.buttons.findIndex((b, i) => b.pressed && !b0[i]); let yeni = null;
      if (d >= 0 && (ad === 'arm' || ad === 'oto')) yeni = { d, gecis: g.mapping === 'standard' };
      else { let en = .55, e = -1; g.axes.forEach((v, i) => { if (Math.abs(v - e0[i]) > en) { en = Math.abs(v - e0[i]); e = i; } }); if (e >= 0) yeni = { e, ters: g.axes[e] < e0[e] }; }
      if (yeni) { this.kayit[g.id] = { ...this.harita(g), [ad]: yeni }; this.kaydet(); return true; }
    }
    return false;
  }
  cevir(ad) { const g = this.cihaz(); if (!g) return; const h = this.harita(g); this.kayit[g.id] = { ...h, [ad]: { ...h[ad], ters: !h[ad].ters } }; this.kaydet(); }
  sifirla() { const g = this.cihaz(); if (g) { delete this.kayit[g.id]; this.kaydet(); } }
  kaydet() { try { localStorage.setItem(K, JSON.stringify(this.kayit)); } catch (e) { console.warn('Kumanda ataması saklanamadı', e); } }
}

const TUSLAR = ['Space', 'KeyW', 'KeyA', 'KeyS', 'KeyD', 'KeyT', 'KeyH', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'];
export class Klavye {
  constructor(aktif, askiGazi) {
    this.t = new Set(); this.sifirla();
    addEventListener('keydown', e => {
      if (!aktif() || !TUSLAR.includes(e.code) || e.metaKey || e.ctrlKey || e.target.closest('input,textarea,select,dialog')) return;
      e.preventDefault(); if (document.activeElement?.tagName === 'BUTTON') document.activeElement.blur(); if (e.repeat) return; this.t.add(e.code);
      if (e.code === 'Space') { this.arm = !this.arm; this.oto = false; if (this.arm) this.gaz = 1000; }
      if (e.code === 'KeyT') this.oto = !this.oto; if (e.code === 'KeyH' && this.arm) this.gaz = askiGazi() ?? this.gaz;
    });
    addEventListener('keyup', e => this.t.delete(e.code)); addEventListener('blur', () => this.t.clear());
  }
  sifirla() { this.gaz = 1000; this.arm = this.oto = false; }
  oku(armAux, otoKanal, dt) {
    const y = (a, b) => (this.t.has(a) ? 1 : 0) - (this.t.has(b) ? 1 : 0), rc = Array(8).fill(1000);
    this.gaz = Math.min(2000, Math.max(1000, this.gaz + y('KeyW', 'KeyS') * 300 * dt));
    rc[0] = 1500 + 350 * y('ArrowRight', 'ArrowLeft'); rc[1] = 1500 + 350 * y('ArrowUp', 'ArrowDown'); rc[2] = 1500 + 350 * y('KeyD', 'KeyA'); rc[3] = this.gaz;
    if (otoKanal !== armAux.kanal) rc[otoKanal] = this.oto ? 2000 : 1000; rc[armAux.kanal] = acKapa(armAux, this.arm); return rc;
  }
}
