const bt16 = id => `0000${id}-0000-1000-8000-00805f9b34fb`;
const BT_PROFILLER = [
  ['00ff', 'ff01', 'ff02'], ['abf0', 'abf1', 'abf2'], ['1000', '1001', '1002'], ['ffe0', 'ffe1', 'ffe2']
].map(p => p.map(bt16)).concat([['6e400001-b5a3-f393-e0a9-e50e24dcca9e', '6e400002-b5a3-f393-e0a9-e50e24dcca9e', '6e400003-b5a3-f393-e0a9-e50e24dcca9e']]);
const MSP = { SURUM: 2, AYAR_KILIT: 99, DURUM: 101, RC: 105, GPS: 106, ACI: 108, ANALOG: 110, VTX: 88, PIL: 130, DURUM_EX: 150 };
const KILIT_BIT = 1 << 16;
const bekle = ms => new Promise(r => setTimeout(r, ms));

export const destek = { bt: 'bluetooth' in navigator, usb: 'serial' in navigator };

class UsbHat {
  static async sec() {
    const port = await navigator.serial.requestPort();
    const h = new UsbHat(); h.port = port; h.tur = 'USB';
    await port.open({ baudRate: 115200 });
    h.yazici = port.writable.getWriter(); h.okuma = h.oku();
    return h;
  }
  async oku() {
    this.okuyucu = this.port.readable.getReader();
    try { for (;;) { const { value, done } = await this.okuyucu.read(); if (done) break; this.veri?.(value); } } catch (e) { this.hata = e; }
    this.okuyucu.releaseLock(); if (!this.kapandi) this.koptu?.();
  }
  yaz(b) { return this.yazici.write(b); }
  async kapat() {
    this.kapandi = true;
    await this.okuyucu.cancel().catch(() => {});
    await this.okuma;
    this.yazici.releaseLock();
    await this.port.close().catch(e => console.warn('USB kapatma', e));
  }
}

class BtHat {
  static async sec() {
    const servisler = BT_PROFILLER.map(p => p[0]);
    const cihaz = await navigator.bluetooth.requestDevice({ filters: [{ namePrefix: 'SpeedyBee' }, { namePrefix: 'Betaflight' }, ...servisler.map(s => ({ services: [s] }))], optionalServices: servisler });
    const h = new BtHat(); h.cihaz = cihaz; h.tur = 'Bluetooth'; h.kuyruk = Promise.resolve();
    cihaz.addEventListener('gattserverdisconnected', () => { if (!h.kapandi) h.koptu?.(); });
    try { await h.ac(); } catch (e) { h.kapandi = true; cihaz.gatt.disconnect(); throw e; }
    return h;
  }
  async ac() {
    const gatt = await this.cihaz.gatt.connect(); this.adaylar = [];
    for (const s of await gatt.getPrimaryServices()) {
      const p = BT_PROFILLER.find(x => x[0] === s.uuid); if (!p) continue;
      const k = await s.getCharacteristics(), sec = (l, f) => l.map(u => k.find(c => c.uuid === u && f(c.properties))).find(Boolean) ?? k.find(c => f(c.properties));
      const yazan = sec([p[1], p[2]], o => o.write || o.writeWithoutResponse), okuyan = sec([p[2], p[1]], o => o.notify || o.indicate);
      if (yazan && okuyan) this.adaylar.push({ yazan, okuyan, ad: s.uuid.slice(4, 8) });
    }
    if (!await this.sonraki()) throw new Error('Bu Bluetooth cihazında uçuş kartı bulunamadı');
  }
  async sonraki() {
    if (this.okuyan) { this.okuyan.removeEventListener('characteristicvaluechanged', this.dinle); await this.okuyan.stopNotifications().catch(e => console.warn('Bluetooth dinleme kapatma', e)); this.okuyan = null; }
    const a = this.adaylar.shift(); if (!a) return false;
    this.yazan = a.yazan; this.okuyan = a.okuyan; this.ayrinti = `servis ${a.ad}, yazma ${a.yazan.uuid.slice(4, 8)}, okuma ${a.okuyan.uuid.slice(4, 8)}`;
    this.dinle = e => { const v = e.target.value; this.veri?.(new Uint8Array(v.buffer.slice(v.byteOffset, v.byteOffset + v.byteLength))); };
    a.okuyan.addEventListener('characteristicvaluechanged', this.dinle);
    try { await a.okuyan.startNotifications(); return true; }
    catch (e) {
      a.okuyan.removeEventListener('characteristicvaluechanged', this.dinle);
      this.okuyan = null;
      if (!this.adaylar.length) throw e;
      return this.sonraki();
    }
  }
  yaz(b) {
    const is = this.kuyruk.then(async () => {
      for (let i = 0; i < b.length; i += 20) {
        const p = b.slice(i, i + 20);
        if (this.yazan.properties.write) await this.yazan.writeValueWithResponse(p); else await this.yazan.writeValueWithoutResponse(p);
      }
    });
    this.kuyruk = is.catch(() => {}); return is;
  }
  async kapat() { this.kapandi = true;
    this.okuyan?.removeEventListener('characteristicvaluechanged', this.dinle);
    this.cihaz.gatt.disconnect(); }
}

export class Kart extends EventTarget {
  constructor() { super(); this.sira = Promise.resolve(); this.sifir(); }
  sirayla(is) { const s = this.sira.then(is); this.sira = s.catch(() => {}); return s; }
  sifir() { this.bagli = this.kilitli = this.kumanda = false; this.rc = []; this.aci = []; this.volt = 0; this.rssi = null; this.hiz = 0; this.mesaj = ''; this.donanim = { gps: null, vtx: null, hucre: 0 }; }
  olay(ad, d) { this.dispatchEvent(new CustomEvent(ad, { detail: d })); }

  async baglan(tur) {
    if (this.hat) await this.kes();
    this.sifir(); this.mesaj = tur === 'bt' ? 'Bluetooth bağlanıyor' : 'USB bağlanıyor'; this.olay('degisti');
    try {
      this.hat = await (tur === 'bt' ? BtHat : UsbHat).sec();
      const hat = this.hat; this.tampon = new Uint8Array(0); this.cli = null;
      hat.veri = b => this.geldi(b); hat.koptu = () => { if (this.hat === hat) this.dustu('Bağlantı koptu'); };
      await bekle(250);
      await this.tanis(hat);
      await this.kilitle(); this.bagli = true; this.mesaj = ''; this.olay('degisti');
      await this.ayarOku(); await this.donanimOku(); this.dongu(hat);
    } catch (e) {
      const h = this.hat; this.hat = null; this.sifir(); if (h) await h.kapat();
      this.olay('degisti'); if (!h && e.name === 'NotFoundError') return false;
      if (e.name === 'SecurityError' || e.name === 'NotAllowedError') throw new Error('Cihaz izni verilmedi. Site izinlerini kontrol et.');
      if (e.name === 'NetworkError' || e.name === 'InvalidStateError') throw new Error('Cihaz meşgul. Betaflight sekmesini ya da SpeedyBee uygulamasını kapat', { cause: e });
      throw e;
    }
    return true;
  }
  async tanis(hat) {
    for (;;) {
      if (hat.ayrinti) this.olay('not', 'Bluetooth: ' + hat.ayrinti);
      for (let d = 0; d < 2; d++) {
        try {
          const ad = new TextDecoder().decode(await this.iste(MSP.SURUM, [], 2));
          if (ad !== 'BTFL') throw new Error('Bu cihazda Betaflight yok');
          return;
        } catch (e) { if (!e.zaman) throw e; }
        if (!d) { this.olay('not', 'Kart sessiz, açık kalmış CLI oturumu kapatılıyor'); await this.sirayla(() => hat.yaz(new TextEncoder().encode('\nexit noreboot\n'))); await bekle(700); this.tampon = new Uint8Array(0); }
      }
      if (!hat.sonraki || !await hat.sonraki()) throw new Error('Kart yanıt vermiyor. Kartın hem USB kablosunu hem bataryasını çıkar, 5 saniye bekle, yeniden tak ve tekrar bağlan');
    }
  }
  async kes() { const h = this.hat; this.hat = null; this.reddet?.(new Error('Bağlantı kapatıldı')); if (h) await h.kapat(); this.sifir(); this.olay('degisti'); }
  dustu(m) { const h = this.hat; this.hat = null; this.reddet?.(new Error(m)); h?.kapat(); this.sifir(); this.mesaj = m; this.olay('degisti'); }

  geldi(b) {
    if (this.cli) { this.cli.metin += new TextDecoder('latin1').decode(b); this.cli.son = performance.now(); return; }
    const t = new Uint8Array(this.tampon.length + b.length); t.set(this.tampon); t.set(b, this.tampon.length);
    let i = 0;
    for (;;) {
      while (i < t.length - 1 && !(t[i] === 0x24 && t[i + 1] === 0x4d)) i++;
      if (t.length < i + 6) break;
      const n = t[i + 3]; if (t.length < i + 6 + n) break;
      let k = 0; for (let j = i + 3; j < i + 5 + n; j++) k ^= t[j];
      if (k !== t[i + 5 + n]) { if (this.bekleyen?.kod === t[i + 4]) { const c = this.bekleyen, e = new Error('Karttan bozuk veri geldi'); this.bekleyen = null; e.zaman = true; c.hata(e); } i += 2; continue; }
      if (this.bekleyen?.kod === t[i + 4]) {
        const c = this.bekleyen; this.bekleyen = null;
        if (t[i + 2] === 0x3e) c.tamam(t.slice(i + 5, i + 5 + n)); else c.hata(new Error('Kart isteği reddetti'));
      }
      i += 6 + n;
    }
    this.tampon = t.slice(i);
  }
  iste(kod, yuk = [], deneme = 4) { return this.sirayla(() => this.dene(kod, yuk, deneme)); }
  async dene(kod, yuk, deneme) {
    for (let d = 1; ; d++) {
      try { return await this.tekIste(kod, yuk); } catch (e) { if (d >= deneme || !this.hat || !e.zaman) throw e; }
    }
  }
  tekIste(kod, yuk) {
    if (!this.hat) return Promise.reject(new Error('Kart bağlı değil'));
    const b = new Uint8Array(6 + yuk.length); b.set([0x24, 0x4d, 0x3c, yuk.length, kod]); b.set(yuk, 5);
    let k = yuk.length ^ kod; for (const x of yuk) k ^= x; b[b.length - 1] = k;
    return new Promise((tamam, hata) => {
      const s = setTimeout(() => { if (this.bekleyen === c) this.bekleyen = null; const e = new Error('Kart yanıt vermiyor'); e.zaman = true; hata(e); }, 900);
      const c = { kod, tamam: v => { clearTimeout(s); tamam(v); }, hata: e => { clearTimeout(s); hata(e); } };
      this.bekleyen = c; this.reddet = c.hata; this.hat.yaz(b).catch(c.hata);
    });
  }
  async bayrak() { const d = await this.iste(MSP.DURUM_EX), i = 16 + d[15]; return new DataView(d.buffer, d.byteOffset).getUint32(i + 1, true); }
  async kilitle() {
    await this.iste(MSP.AYAR_KILIT, [1, 0]);
    if (!((await this.bayrak()) & KILIT_BIT)) throw new Error('Motor güvenlik kilidi kurulamadı');
    this.kilitli = true;
  }

  async cliYaz(metin, sessiz) {
    this.cli.metin = ''; this.cli.son = performance.now(); const bas = this.cli.son;
    await this.hat.yaz(new TextEncoder().encode(metin));
    while (performance.now() - this.cli.son < sessiz && performance.now() - bas < 60000) { if (!this.hat) throw new Error('Bağlantı koptu'); await bekle(40); }
    return this.cli.metin.replaceAll('\r', '');
  }
  cliIcinde(is) {
    return this.sirayla(async () => {
      if (!this.hat) throw new Error('Kart bağlı değil');
      const yavas = this.hat.tur === 'Bluetooth' ? 2 : 1;
      this.cli = { metin: '', son: 0 };
      try {
        const g = await this.cliYaz('#\r\n', 700 * yavas);
        if (!g.includes('CLI')) throw new Error('Kart CLI moduna geçmedi');
        return await is((k, s = 350) => this.cliYaz(k + '\n', s * yavas));
      } finally { if (this.hat) await this.cliYaz('exit noreboot\n', 400 * yavas).catch(e => console.warn('CLI çıkış', e)); this.cli = null; this.tampon = new Uint8Array(0); }
    });
  }
  async dump(yaz) {
    let m = '';
    for (const k of ['dump master', 'dump profile', 'dump rates']) m += await yaz(k, 700) + '\n';
    return m.split('\n').filter(s => !/^(mcu_id|signature)/.test(s)).join('\n');
  }
  async ayarOku() {
    this.mesaj = 'Ayarlar okunuyor'; this.olay('degisti');
    let m = '';
    for (let d = 0; d < 2; d++) { m = await this.cliIcinde(y => this.dump(y)); if (this.tamMi(m)) break; }
    this.mesaj = '';
    if (!this.tamMi(m)) throw new Error('Ayarlar eksik okundu, yeniden bağlan');
    await this.kilitle(); this.olay('ayar', m); this.olay('degisti');
  }
  tamMi(m) { return ['p_roll', 'angle_limit', 'throttle_limit_percent', 'align_board_yaw', 'yaw_srate'].every(k => m.includes(`set ${k} = `)) && (m.match(/^set \S+ = .*$/gm) ?? []).length > 300; }
  async cliUygula(satirlar) {
    const d = await this.iste(MSP.DURUM); if (d[6] & 1) throw new Error('Motorlar açıkken yazılamaz');
    await this.kilitle();
    const hatali = await this.cliIcinde(async y => {
      for (const k of satirlar) {
        const c = (await y(k)).replace(/^#?\s*/, '').trim(); this.olay('cli', { komut: k, yanit: c });
        if (/error|invalid|unknown/i.test(c) || (k.startsWith('set ') && !c.includes(' set to '))) return k;
      }
      const c = await y('save noreboot', 1500); this.olay('cli', { komut: 'save noreboot', yanit: c.trim() });
      if (!c.includes('saving')) throw new Error('Kart kaydı onaylamadı');
      return null;
    });
    if (hatali) throw new Error(`Kart "${hatali}" komutunu kabul etmedi. Hiçbir şey kaydedilmedi. Kartın USB ve bataryasını çıkarıp takınca eski haline döner`);
    await this.ayarOku();
  }

  async donanimOku() {
    const oku = async (kod, f) => { try { return f(await this.iste(kod, [], 1)); } catch (e) { if (!this.hat) throw e; return null; } };
    const gps = await oku(MSP.GPS, d => d.length >= 2 ? { fix: d[0], uydu: d[1] } : null);
    const vtx = await oku(MSP.VTX, d => d.length >= 4 ? { tur: d[0], bant: d[1], kanal: d[2], guc: d[3], frekans: d.length >= 7 ? d[5] | d[6] << 8 : 0, hazir: d.length >= 8 ? !!d[7] : true } : null);
    const hucre = await oku(MSP.PIL, d => d[0] ?? 0);
    this.donanim = { gps, vtx, hucre: hucre ?? 0, an: performance.now() }; this.olay('donanim');
  }
  async dongu(hat) {
    let n = 0, b = 0, sayac = 0, t = performance.now(), hata = 0;
    while (this.hat === hat) {
      const bas = performance.now();
      try {
        const d = await this.iste(MSP.RC), v = new DataView(d.buffer, d.byteOffset); this.rc = Array.from({ length: Math.min(8, d.length >> 1) }, (_, i) => v.getUint16(i * 2, true));
        if (n % 12 === 0) { b = await this.bayrak(); this.kumanda = !(b & 0b110); this.bayraklar = b; if (!(b & KILIT_BIT)) { this.kilitli = false; await this.kilitle(); } }
        else if (n % 3 === 0) { const a = await this.iste(MSP.ACI), w = new DataView(a.buffer, a.byteOffset); this.aci = [w.getInt16(0, true) / 10, w.getInt16(2, true) / 10]; }
        else if (n % 60 === 1) { const a = await this.iste(MSP.ANALOG), w = new DataView(a.buffer, a.byteOffset); this.volt = w.getUint16(7, true) / 100; this.rssi = Math.round(w.getUint16(3, true) / 10.23); }
        else if (n % 150 === 2) await this.donanimOku();
        hata = 0; this.an = performance.now(); sayac++;
        if (this.an - t > 1000) { this.hiz = Math.round(sayac * 1000 / (this.an - t)); sayac = 0; t = this.an; this.olay('degisti'); }
        this.olay('rc');
      } catch (e) {
        if (this.hat !== hat) return;
        if (++hata > 3) { console.error(e); this.dustu(e.message); return; }
      }
      n++; await bekle(Math.max(0, 10 - (performance.now() - bas)));
    }
  }
}
