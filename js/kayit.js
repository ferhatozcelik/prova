const AD = 'drone-sim', SAKLA = 30;
const BAYRAK = ['Gyro yok', 'Failsafe', 'Kumanda sinyali yok', 'Yeniden kapat aç', 'Failsafe anahtarı', 'Kalkış koruması', 'Çarpma algılandı', 'Gaz aşağıda değil', 'Drone eğik', 'Açılış bekleniyor', 'Ön hazırlık yok', 'İşlemci yükü', 'Kalibrasyon', 'CLI kullanıldı', 'Menü açık', 'BST', 'Simülatör motor kilidi', 'Felç modu', 'GPS', 'Kurtarma anahtarı', 'ESC yanıtı yok', 'Yeniden başlatma gerekli', 'DShot', 'İvmeölçer kalibrasyonsuz', 'Motor protokolü', 'Motor anahtarı açık'];
export const bayrakMetni = b => BAYRAK.filter((_, i) => b & (1 << i)).join(', ') || 'engel yok';
const saat = t => new Date(t).toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit', second: '2-digit' });
export const UCUS_BASLIK = 'sn,yatma_kanali,burun_kanali,donus_kanali,gaz_kanali,aux1,aux2,aux3,aux4,yukseklik_m,dikey_hiz,yatay_hiz,yatma_derece,burun_derece,yon_derece,motor1,motor2,motor3,motor4,gaz,mod,kart_yatma,kart_burun,kart_volt';
const KART_BASLIK = 'saat,kanal1,kanal2,kanal3,kanal4,aux1,aux2,aux3,aux4,yatma_derece,burun_derece,volt,kumanda,engeller';
export function indir(ad, metin) { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob(['﻿' + metin], { type: 'text/plain;charset=utf-8' })); a.download = ad; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000); }
export const damga = (t = Date.now()) => new Date(t - new Date(t).getTimezoneOffset() * 60000).toISOString().slice(0, 19).replace(/[:T]/g, '-');

export class Kayit extends EventTarget {
  constructor() { super(); this.olaylar = []; this.ucuslar = []; this.kart = []; this.ucus = null; this.sonKart = 0; this.db = this.ac().catch(e => { console.warn('Kayıtlar saklanamayacak', e); return null; }); }
  ac() { return new Promise((t, h) => { const r = indexedDB.open(AD, 1); r.onupgradeneeded = () => r.result.createObjectStore('ucus', { keyPath: 'bas' }); r.onsuccess = () => t(r.result); r.onerror = () => h(r.error); }); }
  async is(mod, f) { const d = await this.db; if (!d) return null; return new Promise((t, h) => { const x = d.transaction('ucus', mod), r = f(x.objectStore('ucus')); x.oncomplete = () => t(r?.result); x.onerror = () => h(x.error); }); }
  async yukle() { try { this.ucuslar = ((await this.is('readonly', s => s.getAll())) ?? []).sort((a, b) => b.bas - a.bas); } catch (e) { console.warn(e); } this.degisti(); }
  degisti() { this.dispatchEvent(new Event('degisti')); }
  olay(kaynak, mesaj, onem = '') { this.olaylar.unshift({ t: Date.now(), kaynak, mesaj, onem }); if (this.olaylar.length > 1500) this.olaylar.pop(); this.degisti(); }
  kartEkle(k) {
    const t = Date.now(); if (t - this.sonKart < 100) return; this.sonKart = t;
    this.kart.push([t, ...k.rc, ...k.aci, k.volt, k.kumanda ? 1 : 0, k.bayraklar ?? 0]); if (this.kart.length > 18000) this.kart.splice(0, 1000);
  }
  ucusAdim(sim, kaynak, kart) {
    if (sim.kurulu && !this.ucus) this.ucus = { bas: Date.now(), t0: sim.t, kaynak, veri: [], enYuksek: 0, enHiz: 0, enEgim: 0, son: -1 };
    const u = this.ucus; if (!u) return;
    if (sim.t < u.t0 || (!sim.kurulu && sim.t - (u.bitis ??= sim.t) > 1)) { this.ucusBitir(sim); return; }
    if (sim.kurulu) u.bitis = undefined;
    if (sim.t - u.son < .05) return; u.son = sim.t;
    const a = sim.gercekAci(), h = sim.yukseklik(), v = Math.hypot(sim.v[0], sim.v[1]), y = (x, n = 2) => +x.toFixed(n);
    u.enYuksek = Math.max(u.enYuksek, h); u.enHiz = Math.max(u.enHiz, v); if (!sim.devrildi) u.enEgim = Math.max(u.enEgim, Math.hypot(...a)); if (sim.devrildi) u.takla = true; u.inis = sim.sonInis;
    u.veri.push([y(sim.t - u.t0), ...sim.rc.slice(0, 8).map(Math.round), y(h), y(sim.v[2]), y(v), y(a[0], 1), y(a[1], 1), y(sim.yonu(), 1), ...sim.u.map(x => y(x, 3)), y(sim.gaz, 3), sim.oto.mod, ...(kart.bagli && kart.aci.length ? kart.aci : ['', '']), kart.bagli ? kart.volt : '']);
  }
  ucusBitir(sim) {
    const u = this.ucus; this.ucus = null; if (!u || u.veri.length < 20) return; const { son, t0, bitis, ...k } = u; k.sure = u.veri.at(-1)[0]; k.sonuc = u.takla ? 'Takla' : u.inis > 2.5 ? 'Sert düşüş' : u.inis > 1.2 ? 'Sert iniş' : u.enYuksek < .1 ? 'Kalkmadı' : 'Normal';
    this.ucuslar.unshift(k); const fazla = this.ucuslar.splice(SAKLA); this.is('readwrite', s => { s.put(k); for (const x of fazla) s.delete(x.bas); }).catch(e => this.olay('Uygulama', 'Uçuş kaydı saklanamadı: ' + e.message, 'kotu'));
    this.olay('Simülasyon', `Uçuş kaydedildi: ${k.sure.toFixed(0)} sn, en yüksek ${k.enYuksek.toFixed(1).replace('.', ',')} m, ${k.sonuc.toLocaleLowerCase('tr')}`);
  }
  ucusSil(b) { this.ucuslar = this.ucuslar.filter(u => u.bas !== b); this.is('readwrite', s => s.delete(b)); this.degisti(); }
  ucusCsv(u) { return UCUS_BASLIK + '\n' + u.veri.map(r => r.join(',')).join('\n'); }
  kartCsv() { return KART_BASLIK + '\n' + this.kart.map(r => [new Date(r[0]).toISOString(), ...r.slice(1, -1), '"' + bayrakMetni(r.at(-1)) + '"'].join(',')).join('\n'); }
  olayMetni() { return this.olaylar.toReversed().map(o => `${new Date(o.t).toISOString()}\t${o.kaynak}\t${o.mesaj}`).join('\n'); }
  saat(t) { return saat(t); }
}
