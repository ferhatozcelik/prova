import { Sim, ayarOku } from './sim.js';
import { Kart, destek } from './baglanti.js';
import { Sahne } from './sahne.js';
import { Ses } from './ses.js';
import { UsbKumanda, Klavye, ISLEV } from './kumanda.js';
import { Kayit, bayrakMetni, indir, damga } from './kayit.js';
import { cliCoz, setler, metne } from './cli.js';

const $ = id => document.getElementById(id);
const el = (ad, o = {}, ...c) => { const e = Object.assign(document.createElement(ad), o); e.append(...c); return e; };
const tr = (v, n = 1) => (Math.abs(v) < .5 * 10 ** -n ? 0 : v).toFixed(n).replace('.', ',');
const GRUP = [
  ['Gaz', [['throttle_limit_percent', 'En fazla motor gücü', '%'], ['thr_mid', 'Hassas bölgenin yeri', '%'], ['thr_expo', 'Hassas bölgenin yumuşaklığı', '%'], ['rc_smoothing_throttle_cutoff', 'Gaz yumuşatma', 'Hz, düşük olan sakin'], ['thr_corr_value', 'Yatarken irtifa koruma', 'gaz ekler']]],
  ['Yatma ve dönüş', [['angle_limit', 'En fazla yatma', 'derece'], ['angle_p_gain', 'Düzelme gücü', ''], ['angle_feedforward', 'Çubuğa ani tepki', ''], ['rc_smoothing_setpoint_cutoff', 'Yön yumuşatma', 'Hz, düşük olan sakin'], ['yaw_rc_rate', 'Dönüş, orta', 'x10 derece/sn'], ['yaw_srate', 'Dönüş, en fazla', 'x10 derece/sn']]],
  ['PID', [['p_roll', 'Yatma P', ''], ['i_roll', 'Yatma I', ''], ['d_roll', 'Yatma D, en çok', ''], ['d_min_roll', 'Yatma D, en az', ''], ['p_pitch', 'Burun P', ''], ['i_pitch', 'Burun I', ''], ['d_pitch', 'Burun D, en çok', ''], ['d_min_pitch', 'Burun D, en az', ''], ['p_yaw', 'Dönüş P', ''], ['i_yaw', 'Dönüş I', '']]],
  ['Kart', [['align_board_yaw', 'Kart yönü', 'derece'], ['small_angle', 'Motor açma açı sınırı', 'derece']]]
];
const TEHLIKE = /^(align_|gyro_\d_align|motor_|dshot_|yaw_motors|mixer|min_throttle|serialrx|small_angle|runaway|failsafe|acc_cal|pid_process)/;
const DEPO = 'drone-sim-ayar';

const kart = new Kart(), kayit = new Kayit(), ses = new Ses(), usb = new UsbKumanda(), sahne = new Sahne($('sahne'));
let dump = '', dumpKaynak = 'ornek', asil = null, degisen = {}, oncekiDeger = null, kaynak = 'klavye', kartHata = 0, ucusSecili = null, cliElle = false;

async function ilkAyar() {
  let k = null; try { k = JSON.parse(localStorage.getItem(DEPO)); } catch (e) { console.warn(e); }
  if (k?.metin) { dump = k.metin; dumpKaynak = k.t; } else { const r = await fetch('veri/kart.txt'); if (!r.ok) throw new Error('Örnek ayarlar yüklenemedi'); dump = await r.text(); }
  asil = ayarOku(dump);
}
await ilkAyar();
const sim = new Sim(asil), klavye = new Klavye(() => $('basla').hidden && kaynak === 'klavye', () => sim.askiGazi());
sim.kalkisH = 1;
const armAux = () => sim.ayar.aux.find(a => a.mod === 0);

function simAyarla(sifir = false) {
  sim.ayarla({ ...asil, ham: { ...asil.ham, ...degisen } });
  sim.kartYonu = (+asil.ham.align_board_yaw || 0) + kartHata; if (sifir) bastan();
  const n = Object.keys(degisen).length; $('degisiklik').hidden = !n; $('degSayi').textContent = `${n} değişiklik, yalnız simülasyonda`;
  if (!cliElle) $('cliMetin').value = metne(degisen);
}
function bastan() { sim.sifirla(); klavye.sifirla(); usb.gecis = {}; iz.length = 0; sonOlay = sim.olayNo; }
function secim(id, f) { $(id).addEventListener('click', e => { const b = e.target.closest('button'); if (b) { isaretle(id, b.dataset.v); f(b.dataset.v); } }); }
const isaretle = (id, v) => { for (const b of $(id).children) b.setAttribute('aria-pressed', b.dataset.v === v); };
let olaySon = 0;
function goster(m, kotu = false) { $('olay').textContent = m; $('olay').className = kotu ? 'kotu' : ''; $('olay').hidden = false; olaySon = performance.now() + (kotu ? 6500 : 3500); }
function hata(e, kim = 'Uygulama') { console.error(e); goster(e.message, true); kayit.olay(kim, e.message, 'kotu'); }

function sekme(s) { for (const b of $('sekmeler').children) b.setAttribute('aria-selected', b.dataset.s === s); for (const d of document.querySelectorAll('.icerik')) d.hidden = d.dataset.s !== s; $('panel').dataset.s = s; }
$('sekmeler').addEventListener('click', e => { const b = e.target.closest('button'); if (b) sekme(b.dataset.s); });
function panel(ac) { document.body.classList.toggle('panelsiz', !ac); $('goster').hidden = ac; boyut(); }
$('gizle').onclick = () => panel(false); $('goster').onclick = () => panel(true);
function boyut() { const dar = innerWidth <= 820; sahne.bosluk = { sag: dar || document.body.classList.contains('panelsiz') ? 0 : 372, alt: $('alt').offsetHeight }; document.documentElement.style.setProperty('--altyuk', $('alt').offsetHeight + 'px'); sahne.boyut(); }
addEventListener('resize', boyut);

let baglaniyor = false;
async function baglan(tur) {
  if (baglaniyor || kart.bagli) return;
  if (!destek[tur]) { hata(new Error('Bu tarayıcı desteklemiyor. Bilgisayarda Chrome ya da Edge kullan')); return; }
  kayit.olay('Uygulama', (tur === 'bt' ? 'Bluetooth' : 'USB') + ' ile bağlanılıyor');
  baglaniyor = true;
  const dugmeler = document.querySelectorAll('#btBaglan,#usbBaglan,#basla button');
  const once = Array.from(dugmeler, b => b.disabled);
  dugmeler.forEach(b => b.disabled = true);
  try { if (await kart.baglan(tur)) { $('basla').hidden = true; kaynakSec('kart'); goster('Kart bağlandı, gerçek motorlar kilitli'); kayit.olay('Kart', `${kart.hat.tur} ile bağlandı, motorlar kilitlendi`); } } catch (e) { hata(e, 'Kart'); }
  finally {
    baglaniyor = false;
    dugmeler.forEach((b,i) => b.disabled = once[i]);
  }
}
let guvenlikTur = null;
function guvenlikSor(tur) {
  if (baglaniyor || kart.bagli) return;
  guvenlikTur = tur; document.querySelectorAll('.gkontrol').forEach(k => k.checked = false); $('guvenlikBaglan').disabled = true; $('guvenlik').showModal();
}
$('guvenlik').addEventListener('change', () => { $('guvenlikBaglan').disabled = ![...document.querySelectorAll('.gkontrol')].every(k => k.checked); });
$('guvenlikVazgec').onclick = () => $('guvenlik').close();
$('guvenlikBaglan').onclick = () => { const t = guvenlikTur; $('guvenlik').close(); if (t) baglan(t); };
$('btBaglan').onclick = () => guvenlikSor('bt'); $('usbBaglan').onclick = () => guvenlikSor('usb'); $('kes').onclick = async () => { await kart.kes(); kayit.olay('Kart', 'Bağlantı kesildi'); };
$('basla').addEventListener('click', e => { const b = e.target.closest('button')?.dataset.b; if (b === 'klavye') { $('basla').hidden = true; kaynakSec('klavye'); } else if (b) guvenlikSor(b); });
if (!destek.bt && !destek.usb) $('destekNot').hidden = false;
for (const [id, t] of [['btBaglan', 'bt'], ['usbBaglan', 'usb']]) $(id).disabled = !destek[t];
for (const b of $('basla').querySelectorAll('[data-b]')) if (b.dataset.b !== 'klavye') b.disabled = !destek[b.dataset.b];

kart.addEventListener('ayar', e => {
  const eski = dumpKaynak === 'ornek' ? null : asil.ham; dump = e.detail; dumpKaynak = Date.now(); asil = ayarOku(dump);
  try { localStorage.setItem(DEPO, JSON.stringify({ t: dumpKaynak, metin: dump })); } catch (h) { console.warn(h); }
  const f = eski ? Object.keys(asil.ham).filter(k => eski[k] !== asil.ham[k]) : []; kayit.olay('Kart', `${Object.keys(asil.ham).length} ayar okundu` + (f.length ? `, önceki okumaya göre değişen: ${f.slice(0, 12).join(', ')}` : ''));
  degisen = Object.fromEntries(Object.entries(degisen).filter(([k, v]) => asil.ham[k] !== v)); simAyarla(true); ayarCiz(); dumpCiz();
});
kart.addEventListener('cli', e => kayit.olay('Kart CLI', `${e.detail.komut}  →  ${e.detail.yanit.replace(/\s+/g, ' ').slice(0, 160)}`));
kart.addEventListener('not', e => kayit.olay('Kart', e.detail));
let onceki = {};
kart.addEventListener('degisti', () => {
  if (onceki.bagli && !kart.bagli && kart.mesaj) { hata(new Error(kart.mesaj), 'Kart'); }
  if (kart.bagli && onceki.bagli && onceki.kumanda !== kart.kumanda) kayit.olay('Kart', kart.kumanda ? 'Kumanda sinyali geldi' : 'Kumanda sinyali yok', kart.kumanda ? '' : 'kotu');
  if (kart.bagli && kart.bayraklar !== undefined && onceki.bayraklar !== kart.bayraklar) kayit.olay('Kart', 'Motor açma engelleri: ' + bayrakMetni(kart.bayraklar));
  if (kart.bagli && kart.volt > 5 && Math.abs(kart.volt - (onceki.volt ?? 0)) > .3) { kayit.olay('Kart', `Batarya ${tr(kart.volt)} V`); onceki.volt = kart.volt; }
  onceki = { ...onceki, bagli: kart.bagli, kumanda: kart.kumanda, bayraklar: kart.bagli ? kart.bayraklar : undefined };
});
kart.addEventListener('rc', () => { kayit.kartEkle(kart); kart.rc.forEach((v, i) => { const a = aralik[i] ||= [v, v]; a[0] = Math.min(a[0], v); a[1] = Math.max(a[1], v); }); });
let aralik = [], kontrolImza = '', algila = null;
kart.addEventListener('degisti', () => { if (kart.bagli && !onceki.bagliK) { aralik = []; $('elKamera').checked = $('elMotor').checked = false; } onceki.bagliK = kart.bagli; });
const seriler = () => [...dump.matchAll(/^serial (\d+) (\d+)/gm)].map(m => ({ port: +m[1], is: +m[2] }));
function kontroller() {
  const h = asil.ham, oz = asil.ozellik, d = kart.donanim, L = [], ekle = (ad, durum, metin, duzelt) => L.push({ ad, durum, metin, duzelt });
  const ok = sim.otoKanal, adK = 'AUX' + (ok - 3), a = aralik[ok];
  if (!kart.kumanda) ekle('Alıcı', 'kotu', 'Kumanda sinyali yok. Kumandayı aç, alıcının ışığını kontrol et.');
  else if (oz.RSSI_ADC && /CRSF|GHST/.test(h.serialrx_provider ?? '') && !kart.rssi) ekle('Alıcı', 'uyari', `Sinyal var ama RSSI %0: ${h.serialrx_provider} alıcıda RSSI_ADC açık, sinyal gücü yanlış okunuyor.`, ['feature -RSSI_ADC']);
  else ekle('Alıcı', 'iyi', `Sinyal var, ${kart.hiz}/sn` + (kart.rssi ? `, RSSI %${kart.rssi}` : '') + (h.serialrx_provider ? `, ${h.serialrx_provider}` : ''));
  if (sim.otoDolu()) ekle('Oto anahtarı', 'kotu', `${adK} kartta başka bir moda atanmış. Başka kanal seç ya da "Oto kalkış anahtarını bul".`);
  else if (a && a[1] - a[0] < 50 && Math.abs(a[0] - 1500) < 5) ekle('Oto anahtarı', 'kotu', `${adK} kumandadan gelmiyor (hep 1500). Kumandada bir anahtarı bu kanala ata ya da "Oto kalkış anahtarını bul".`);
  else if (!a || a[1] - a[0] < 400) ekle('Oto anahtarı', 'uyari', `${adK} anahtarını bir kez aç-kapa, çalıştığını göreyim.`);
  else ekle('Oto anahtarı', 'iyi', `${adK} çalışıyor.`);
  const ac = asil.aux.find(x => x.mod === 1), hep = ac && ac.lo <= 900 && ac.hi >= 2100, slot = Math.max(-1, ...[...dump.matchAll(/^aux (\d+) (\d+) (\d+) (\d+) (\d+)/gm)].filter(m => +m[4] < +m[5]).map(m => +m[1])) + 1;
  if (hep) ekle('Açı modu', 'iyi', `Hep açık (AUX${ac.kanal - 3}, her konumda). Drone kendini düz tutar.`);
  else if (ac && sim.aciModu) ekle('Açı modu', 'uyari', `Yalnız AUX${ac.kanal - 3} ${ac.lo}-${ac.hi} arasında açık. Anahtar kayarsa akro moduna geçer.`, [`aux ${dump.match(/^aux (\d+) 1 /m)?.[1] ?? slot} 1 ${ac.kanal - 4} 900 2100 0 0`]);
  else ekle('Açı modu', 'kotu', 'Açı modu kapalı: drone kendini düz tutmaz, yeni başlayan için tehlikeli.', [`aux ${ac ? dump.match(/^aux (\d+) 1 /m)?.[1] ?? slot : slot} 1 1 900 2100 0 0`]);
  if (!oz.GPS) ekle('GPS', 'kotu', 'Ayarlarda GPS kapalı. GPS takılıysa hangi UART\'a bağlı olduğunu söyle; port bilinmeden açılmaz.');
  else if (!seriler().some(s => s.is & 2)) ekle('GPS', 'kotu', 'GPS hiçbir porta atanmamış (Betaflight → Portlar).');
  else if (!d.gps) ekle('GPS', 'uyari', 'GPS yanıt vermiyor. Kabloyu ve baud hızını kontrol et.');
  else if (!d.gps.fix || d.gps.uydu < 6) ekle('GPS', 'uyari', `Konum bekleniyor, ${d.gps.uydu} uydu. Açık havada bekle, en az 6 gerekir.`);
  else ekle('GPS', 'iyi', `Konum var, ${d.gps.uydu} uydu.`);
  if (!d.vtx || d.vtx.tur === 0 || d.vtx.tur === 255) ekle('VTX', 'uyari', 'Kart VTX\'i tanımıyor (SmartAudio, Tramp ya da MSP bağlı değil). Kanal ve güç karttan ayarlanamaz; görüntü yine gelebilir.');
  else ekle('VTX', 'iyi', `Bant ${d.vtx.bant}, kanal ${d.vtx.kanal}, güç ${d.vtx.guc}` + (d.vtx.frekans ? `, ${d.vtx.frekans} MHz` : '') + (d.vtx.hazir ? '' : ', hazır değil'));
  const osd = oz.OSD ? '' : ' OSD kapalı, ekranda kart bilgisi çıkmaz.';
  ekle('Kamera', $('elKamera').checked ? (osd ? 'uyari' : 'iyi') : 'elle', ($('elKamera').checked ? 'Görüntü onaylandı.' : 'Görüntüyü gördüğünü onayla.') + osd);
  const esc = kart.volt > 5 && kart.bayraklar & (1 << 20), yonM = h.yaw_motors_reversed === 'ON' ? 'ters yön (props out)' : 'normal yön (props in)';
  ekle('Motorlar', esc ? 'kotu' : !$('elMotor').checked ? 'elle' : kart.volt > 5 ? 'iyi' : 'uyari', `${h.mixer ?? 'QUADX'}, ${h.motor_pwm_protocol ?? ''}, ${yonM}. ` + (esc ? 'ESC yanıt vermiyor.' : kart.volt > 5 ? '' : 'Batarya takılı değil, ESC\'ler görülemedi. ') + ($('elMotor').checked ? '' : 'Betaflight Motorlar sekmesinde pervanesiz test et, sonra onayla.'));
  if (kart.volt <= 5) ekle('Batarya', 'uyari', 'Takılı değil, kart USB ile çalışıyor.');
  else { const c = d.hucre || Math.round(kart.volt / 3.85), v = kart.volt / c; ekle('Batarya', v < 3.5 ? 'kotu' : 'iyi', `${tr(kart.volt)} V, ${c} hücre, hücre başı ${tr(v, 2)} V` + (v < 3.5 ? '. Şarj et.' : '')); }
  return L;
}
function kontrolYaz() {
  $('kontrolBolum').hidden = !kart.bagli;
  const L = kart.bagli ? kontroller() : [], engel = L.find(k => k.durum === 'kotu' || k.durum === 'elle');
  sim.otoIzin = kaynak !== 'kart' || !kart.bagli || !engel; sim.otoNeden = engel ? engel.ad.toLowerCase() : '';
  const imza = JSON.stringify(L) + !!algila; if (imza === kontrolImza) return; kontrolImza = imza;
  $('kontrolListe').replaceChildren(...L.map(k => el('li', { className: 'k-' + k.durum }, el('i'), el('div', {}, el('strong', { textContent: k.ad }), el('span', { textContent: k.metin }), ...(k.duzelt ? [el('button', { textContent: 'Düzeltmeyi simülasyonda dene', onclick: () => { $('cliMetin').value = k.duzelt.join('\n'); cliGor('degisen'); $('cliDene').click(); sekme('cli'); } })] : [])))));
  $('kontrolOzet').textContent = algila ? 'Oto kalkış için kullanacağın anahtarı şimdi aç-kapa…' : engel ? `Otomatik kalkış kilitli: ${engel.ad}. Elle uçabilirsin.` : 'Hepsi tamam, otomatik kalkış açık.';
  $('otoAlgila').disabled = !!algila;
}
$('otoAlgila').onclick = () => {
  const ilk = sim.rc.slice(), arm = armAux().kanal, bas = performance.now(); algila = true; kontrolImza = '';
  const bak = () => {
    const i = [4, 5, 6, 7].find(k => k !== arm && Math.abs(sim.rc[k] - ilk[k]) > 400);
    if (i) { sim.otoKanal = i; $('otoKanal').value = i; goster(`Oto kalkış anahtarı AUX${i - 3} olarak seçildi`); kayit.olay('Uygulama', `Oto kalkış anahtarı bulundu: AUX${i - 3}`); }
    else if (performance.now() - bas < 10000) return setTimeout(bak, 50);
    else hata(new Error('10 saniyede oynayan anahtar bulunamadı. Kumandada anahtarın bir kanala atandığını kontrol et.'));
    algila = null; kontrolImza = '';
  }; bak();
};

function kaynakSec(v) { const degisti = kaynak !== v; if (degisti) kayit.olay('Uygulama', 'Kumanda kaynağı: ' + { kart: 'karttan', usb: 'USB kumanda', klavye: 'klavye' }[v]); kaynak = v; isaretle('kaynak', v); $('tuslar').hidden = v !== 'klavye'; if (degisti) bastan(); }
secim('kaynak', v => { $('basla').hidden = true; kaynakSec(v); });
const atamaSatir = ISLEV.map(([ad, et]) => {
  const m = el('meter', { min: -1, max: 1 }), a = el('button', { textContent: 'Ata' }), t = el('button', { textContent: 'Ters', title: 'Yönü çevir' });
  a.onclick = async () => { a.textContent = 'Oynat…'; a.disabled = true; try { if (!await usb.ata(ad, {})) goster(`${et}: hareket algılanmadı`, true); } catch (e) { hata(e); } a.textContent = 'Ata'; a.disabled = false; }; t.onclick = () => usb.cevir(ad);
  $('atama').append(el('tr', {}, el('td', { textContent: et }), el('td', {}, m, a, ' ', t))); return [ad, m];
});
$('atamaSifir').onclick = () => usb.sifirla();
addEventListener('gamepadconnected', e => { kayit.olay('Kumanda', 'USB kumanda takıldı: ' + e.gamepad.id.slice(0, 60)); if (kaynak === 'klavye' && !sim.kurulu) { $('basla').hidden = true; kaynakSec('usb'); } });
addEventListener('gamepaddisconnected', () => kayit.olay('Kumanda', 'USB kumanda çıkarıldı', 'kotu'));

$('oto').onchange = e => { sim.otomatik = e.target.checked; }; $('otoKanal').onchange = e => { sim.otoKanal = +e.target.value; };
$('kalkisH').oninput = e => { sim.kalkisH = +e.target.value; $('kalkisHV').textContent = tr(sim.kalkisH, sim.kalkisH % 1 ? 1 : 0) + ' m'; };
$('ruzgar').oninput = e => { sim.ruzgar = +e.target.value; $('ruzgarV').textContent = tr(sim.ruzgar, sim.ruzgar % 1 ? 1 : 0) + ' m/s'; }; $('ruzgar').onchange = () => kayit.olay('Simülasyon', `Rüzgar ${tr(sim.ruzgar)} m/s`);
$('ses').onchange = e => e.target.checked ? ses.ac() : ses.kapat(); $('kartHata').onchange = e => { kartHata = +e.target.value; simAyarla(true); kayit.olay('Simülasyon', `Kart yönü hatası ${kartHata}°`); };
secim('isik', v => sahne.isik(v)); secim('kamera', v => { sahne.mod = v; sahne.zum = 1; sahne.donus = 0; }); $('bastan').onclick = bastan;

function ayarSatir(k, et, birim) {
  const v = asil.ham[k], gec = degisen[k] ?? v, sayi = /^-?\d+(\.\d+)?$/.test(v), g = v === 'ON' || v === 'OFF' ? el('select', {}, el('option', { value: 'ON', textContent: 'Açık' }), el('option', { value: 'OFF', textContent: 'Kapalı' })) : el('input', { type: sayi ? 'number' : 'text', step: 'any' });
  g.value = gec; g.id = 'a_' + k; const alt = el('small'), s = el('div', { className: 'ayar' }, el('label', { htmlFor: g.id }, et, alt), g);
  const yaz = () => { const d = k in degisen; s.classList.toggle('degisti', d); alt.textContent = d ? `kartta ${v}` : et === k ? '' : [k, birim].filter(Boolean).join(', '); }; yaz();
  g.onchange = () => { const y = g.value.trim(); if (!y || y === v || (sayi && +y === +v)) { delete degisen[k]; g.value = v; } else { degisen[k] = y; kayit.olay('Simülasyon', `${k}: ${v} → ${y} deneniyor`); } cliElle = false; yaz(); simAyarla(); };
  return s;
}
function ayarCiz() {
  const a = $('ara').value.trim().toLowerCase(), h = asil.ham;
  $('ayarKaynak').textContent = dumpKaynak === 'ornek' ? 'Örnek ayarlar gösteriliyor. Kartı bağlayınca kendi ayarların gelir.' : `Karttan okundu: ${new Date(dumpKaynak).toLocaleString('tr-TR', { dateStyle: 'short', timeStyle: 'short' })}. Değişiklikler önce yalnız simülasyonda denenir.`;
  if (a) { const l = Object.keys(h).filter(k => k.includes(a)).sort(); $('ayarlar').replaceChildren(el('p', { className: 'not', textContent: `${l.length} sonuç` + (l.length > 120 ? ', ilk 120 gösteriliyor' : '') }), ...l.slice(0, 120).map(k => ayarSatir(k, k, ''))); return; }
  $('ayarlar').replaceChildren(...GRUP.map(([ad, l]) => el('div', { className: 'grup' }, el('h2', { textContent: ad }), ...l.filter(([k]) => k in h).map(x => ayarSatir(...x)))));
}
$('ara').oninput = ayarCiz;
$('degCli').onclick = () => { cliElle = false; $('cliMetin').value = metne(degisen); cliGor('degisen'); sekme('cli'); }; $('degVazgec').onclick = () => { degisen = {}; cliElle = false; simAyarla(); ayarCiz(); kayit.olay('Simülasyon', 'Denenen değişiklikler bırakıldı'); };

const cliGor = v => { isaretle('cliGorunum', v); $('cliYaz').hidden = v !== 'degisen'; $('cliKart').hidden = v !== 'kart'; }; secim('cliGorunum', cliGor);
const dumpCiz = () => { $('dump').textContent = dump.trim(); };
const cliNot = (m, k = false) => { $('cliNot').textContent = m; $('cliNot').className = 'not' + (k ? ' kotu' : ''); };
$('cliMetin').oninput = () => { cliElle = true; cliNot(''); };
async function kopyala(m) { try { await navigator.clipboard.writeText(m); goster('Kopyalandı'); } catch (e) { hata(new Error('Kopyalanamadı, metni seçip kopyala', { cause: e })); } }
$('cliKopya').onclick = () => { const m = $('cliMetin').value.trim(); if (m) kopyala(m + '\nsave\n'); else cliNot('Kopyalanacak komut yok.', true); }; $('dumpKopya').onclick = () => kopyala(dump); $('dumpIndir').onclick = () => indir(`kart-yedek-${damga()}.txt`, dump);
$('yenile').onclick = async () => { if (!kart.bagli) { hata(new Error('Önce kartı bağla')); return; } if (sim.kurulu) { hata(new Error('Önce sanal drone\'u indir')); return; } try { await kart.ayarOku(); goster('Ayarlar yeniden okundu'); } catch (e) { hata(e, 'Kart'); } };
function cliAl() {
  const { komut, hata: h } = cliCoz($('cliMetin').value); if (h.length) { cliNot(h.slice(0, 3).join('. ') + '.', true); return null; }
  const bil = Object.keys(setler(komut)).filter(k => !(k in asil.ham)); if (bil.length) { cliNot('Kartta olmayan ayar: ' + bil.join(', '), true); return null; }
  if (!komut.length) { cliNot('Önce bir komut yaz ya da Ayarlar sekmesinde değer değiştir.', true); return null; } return komut;
}
$('cliDene').onclick = () => { const k = cliAl(); if (!k) return; degisen = Object.fromEntries(Object.entries(setler(k)).filter(([a, v]) => asil.ham[a] !== v)); cliElle = true; simAyarla(); ayarCiz(); const d = k.filter(x => !x.startsWith('set ')).length; cliNot(`${Object.keys(degisen).length} ayar simülasyonda deneniyor.` + (d ? ` ${d} komut yalnız karta yazılınca etkili olur.` : '')); kayit.olay('Simülasyon', 'CLI komutları deneniyor: ' + k.join('; ').slice(0, 300)); };
let yazilacak = null;
$('kartaYaz').onclick = () => {
  if (!kart.bagli) { cliNot('Karta yazmak için önce kartı bağla. Komutları kopyalayıp Betaflight CLI\'ya da yapıştırabilirsin.', true); return; } const k = cliAl(); if (!k) return; yazilacak = k;
  $('onayListe').replaceChildren(el('table', {}, ...k.map(x => { const m = /^set (\S+) = (.*)$/.exec(x); return el('tr', {}, el('td', { textContent: m ? m[1] : x }), el('td', { textContent: m ? `${asil.ham[m[1]]} → ${m[2]}` : '' })); })));
  const t = k.filter(x => TEHLIKE.test(x.replace(/^set /, '')) || !x.startsWith('set ')); $('onayUyari').hidden = !t.length; $('onayUyari').textContent = 'Dikkat, uçuşu ya da motorları doğrudan etkiler: ' + t.map(x => x.replace(/^set (\S+).*/, '$1')).join(', ');
  $('onaySokulu').checked = false; $('onayYaz').disabled = true; $('onay').showModal();
};
$('onaySokulu').onchange = e => { $('onayYaz').disabled = !e.target.checked; }; $('onayVazgec').onclick = () => $('onay').close();
$('onayYaz').onclick = async () => {
  $('onay').close(); const k = yazilacak; yazilacak = null; if (!k) return; indir(`kart-yedek-${damga()}.txt`, dump); const s = setler(k), o = Object.fromEntries(Object.keys(s).map(a => [a, asil.ham[a]]));
  $('kartaYaz').disabled = true; cliNot('Karta yazılıyor…'); bastan(); kayit.olay('Kart', `${k.length} komut yazılıyor`);
  try { await kart.cliUygula(k); oncekiDeger = o; $('geriGetir').hidden = !Object.keys(o).length; const f = Object.entries(s).filter(([a, v]) => asil.ham[a] !== v && +asil.ham[a] !== +v).map(([a]) => a); if (f.length) throw new Error('Yazıldı ama kart farklı okudu: ' + f.join(', ')); degisen = {}; cliElle = false; simAyarla(true); ayarCiz(); cliNot('Yazıldı ve karttan okunarak doğrulandı. Gerçek uçuştan önce kartın USB ve bataryasını çıkarıp tak.'); goster('Karta yazıldı'); kayit.olay('Kart', 'Yazılanlar doğrulandı'); } catch (e) { cliNot(e.message, true); hata(e, 'Kart'); }
  $('kartaYaz').disabled = false;
};
$('geriGetir').onclick = () => { cliElle = true; $('cliMetin').value = metne(oncekiDeger); cliNot('Önceki değerler hazır. Geri almak için "Karta yaz"a bas.'); };

let tur = 'olay', kirli = true; kayit.addEventListener('degisti', () => { kirli = true; });
const hucre = (m, c = '') => el('td', { textContent: m, className: c }), basliklar = (...l) => el('tr', {}, ...l.map(x => el('th', { textContent: x, scope: 'col' })));
function kayitCiz() {
  kirli = false; const t = $('kayitTablo'); $('kayitTemizle').hidden = tur === 'ucus';
  if (tur === 'olay') { $('kayitOzet').textContent = `${kayit.olaylar.length} olay`; t.replaceChildren(basliklar('Saat', 'Kaynak', 'Olay'), ...kayit.olaylar.slice(0, 250).map(o => el('tr', {}, hucre(kayit.saat(o.t)), hucre(o.kaynak), hucre(o.mesaj, 'mesaj ' + o.onem)))); }
  else if (tur === 'ucus') {
    $('kayitOzet').textContent = kayit.ucuslar.length ? `${kayit.ucuslar.length} uçuş, son 30 tanesi bu tarayıcıda saklanır` : 'Henüz uçuş yok. Motorları açıp kapatınca burada görünür.';
    t.replaceChildren(basliklar('Başlangıç', 'Kumanda', 'Süre', 'En yüksek', 'En hızlı', 'En çok yatma', 'Sonuç', ''), ...kayit.ucuslar.map(u => {
      const g = el('button', { textContent: 'Grafik' }), c = el('button', { textContent: 'CSV' }), s = el('button', { textContent: 'Sil', className: 'sade' }); g.onclick = () => { ucusSecili = ucusSecili === u ? null : u; kirli = true; }; c.onclick = () => indir(`ucus-${damga(u.bas)}.csv`, kayit.ucusCsv(u)); s.onclick = () => { if (ucusSecili === u) ucusSecili = null; kayit.ucusSil(u.bas); };
      return el('tr', { className: ucusSecili === u ? 'secili' : '' }, hucre(new Date(u.bas).toLocaleString('tr-TR', { dateStyle: 'short', timeStyle: 'medium' })), hucre({ kart: 'Karttan', usb: 'USB', klavye: 'Klavye' }[u.kaynak]), hucre(tr(u.sure, 0) + ' sn'), hucre(tr(u.enYuksek) + ' m'), hucre(tr(u.enHiz) + ' m/s'), hucre(tr(u.enEgim, 0) + '°'), hucre(u.sonuc, /Takla|Sert/.test(u.sonuc) ? 'kotu' : ''), el('td', {}, g, ' ', c, ' ', s)); }));
  } else {
    $('kayitOzet').textContent = kayit.kart.length ? `${kayit.kart.length} satır, saniyede en çok 10, son 30 dakika. Tablo son 100 satırı gösterir.` : 'Kart bağlanınca gelen veriler burada listelenir.';
    t.replaceChildren(basliklar('Saat', 'Yatma', 'Burun', 'Dönüş', 'Gaz', 'AUX1', 'AUX2', 'AUX3', 'AUX4', 'Duruş', 'Batarya', 'Sinyal'), ...kayit.kart.slice(-100).reverse().map(r => el('tr', {}, hucre(kayit.saat(r[0])), ...r.slice(1, 9).map(x => hucre(x)), hucre(r.length > 11 ? `${tr(r[9])}° / ${tr(r[10])}°` : ''), hucre(tr(r.at(-3)) + ' V'), hucre(r.at(-2) ? 'var' : 'yok', r.at(-2) ? '' : 'kotu'))));
  }
}
secim('kayitTur', v => { tur = v; kirli = true; }); $('kayitAc').onclick = () => { const a = $('kayitlar').hidden; $('kayitlar').hidden = !a; $('kayitAc').setAttribute('aria-expanded', a); kirli = true; boyut(); };
$('kayitTemizle').onclick = () => { if (tur === 'olay') kayit.olaylar = []; else kayit.kart = []; kirli = true; };
$('kayitIndir').onclick = () => { if (tur === 'olay') indir(`olaylar-${damga()}.txt`, kayit.olayMetni()); else if (tur === 'kart') indir(`kart-verisi-${damga()}.csv`, kayit.kartCsv()); else { const u = ucusSecili ?? kayit.ucuslar[0]; if (u) indir(`ucus-${damga(u.bas)}.csv`, kayit.ucusCsv(u)); else goster('İndirilecek uçuş yok', true); } };

function rcAl(dt) {
  if (kaynak === 'klavye') { sim.rc = klavye.oku(armAux(), sim.otoKanal, dt); sim.rcVar = true; }
  else if (kaynak === 'usb') { const r = usb.oku(armAux(), sim.otoKanal); sim.rcVar = !!r; if (r) sim.rc = r; }
  else { sim.rcVar = kart.bagli && kart.kilitli && kart.kumanda && performance.now() - kart.an < 700; if (kart.bagli && kart.rc.length >= 8) sim.rc = kart.rc.slice(); else if (!kart.bagli) sim.rc = [1500, 1500, 1500, 1000, 1000, 1000, 1000, 1000]; }
}
const iz = []; let sonOlay = sim.olayNo, sonArm = false;
function bilgi() {
  if (!$('basla').hidden) return ''; const aux = i => 'AUX' + (i - 3), arm = kaynak === 'klavye' ? 'Boşluk tuşu' : aux(armAux().kanal) + ' anahtarı', oto = kaynak === 'klavye' ? 'T tuşu' : aux(sim.otoKanal) + ' anahtarı';
  if (sim.kurulu) { if (sim.oto.mod !== 'kapali' || sim.yukseklik() > .05) return ''; if (!sim.otomatik || sim.otoDolu()) return 'Motorlar açık. Gazı yavaşça ortaya getir.'; return sim.oto.acik ? `${oto} zaten açık. Kapatıp yeniden aç.` : `Motorlar açık. Kalkmak için: ${oto}.`; }
  if (kaynak === 'kart' && !kart.bagli) return kart.mesaj || 'Kart bağlı değil. Panelden bağlan ya da klavyeyi seç.'; if (kart.mesaj) return kart.mesaj;
  if (kaynak === 'kart' && !kart.kumanda) return 'Kumanda sinyali yok. Kumandayı aç.'; if (kaynak === 'usb' && !sim.rcVar) return 'USB kumanda görünmüyor. Takıp bir çubuğu oynat.';
  return sim.neden || `Motorları açmak için gaz en aşağıdayken: ${arm}.`;
}
const yon = (v, a, b) => Math.abs(v) < 1.5 ? 'düz' : `${v > 0 ? a : b} ${tr(Math.abs(v), 0)}°`;
function panelYaz() {
  const h = sim.yukseklik(); $('yuk').firstChild.data = tr(h); $('mod').textContent = sim.devrildi ? 'Devrildi' : !sim.kurulu ? 'Motorlar kapalı' : { kapali: h < .03 ? 'Motorlar açık' : sim.aciModu ? 'Elle uçuş, açı modu' : 'Elle uçuş, akro', kalkis: 'Otomatik kalkış', aski: `Havada sabit, hedef ${tr(sim.oto.hedef)} m`, inis: 'Otomatik iniş' }[sim.oto.mod];
  $('hizlar').textContent = `Dikey ${tr(sim.v[2])} m/s, yatay ${tr(Math.hypot(sim.v[0], sim.v[1]))} m/s`; const b = bilgi(); if ($('bilgi').textContent !== b) $('bilgi').textContent = b;
  $('btBaglan').disabled = baglaniyor || kart.bagli || !destek.bt;
  $('usbBaglan').disabled = baglaniyor || kart.bagli || !destek.usb;
  const d = $('kartDurum'); d.className = kart.bagli ? (kart.mesaj ? 'bekliyor' : 'iyi') : kart.mesaj ? 'bekliyor' : ''; $('kes').hidden = !kart.bagli; $('kdBaslik').textContent = kart.bagli ? `${kart.hat?.tur ?? 'Kart'} ile bağlı` : kart.mesaj || 'Kart bağlı değil';
  $('kdAlt').textContent = kart.bagli ? [kart.kilitli ? 'Motorlar kilitli' : 'Motor kilidi yok', kart.kumanda ? `kumanda var, ${kart.hiz}/sn` : 'kumanda sinyali yok', kart.volt > 5 ? tr(kart.volt) + ' V' : ''].filter(Boolean).join(', ') : 'Klavye ya da USB kumanda ile de uçabilirsin';
  kontrolYaz(); $('durusBolum').hidden = !kart.bagli; $('gercek').textContent = kart.bagli && kart.aci.length ? `Yatma: ${yon(kart.aci[0], 'sağa', 'sola')}. Burun: ${yon(kart.aci[1], 'aşağı', 'yukarı')}.` : 'Kart bağlı değil';
  const g = usb.cihaz(); $('usbAyar').hidden = kaynak !== 'usb' || !g; $('kaynakNot').textContent = kaynak === 'kart' ? 'Karta bağlı alıcıyla çalışan her kumanda olur: FlySky, FrSky, RadioMaster, TBS, DJI ve diğerleri.' : kaynak === 'usb' ? (g ? g.id.replace(/\(.*/, '').slice(0, 60) + '. Yanlış çalışan işlevde "Ata"ya basıp o çubuğu oynat.' : 'USB ile bilgisayara takılan kumanda ya da oyun kolu. Takıp bir çubuğu oynat.') : '';
  if (g && kaynak === 'usb') { const m = usb.harita(g); for (const [ad, e] of atamaSatir) e.value = usb.deger(g, m[ad]); }
  const ar = armAux(), m = sim.ayar.aux; $('anahtarlar').replaceChildren(...[4, 5, 6, 7].map(i => { const is = i === ar.kanal ? 'Motor' : i === sim.otoKanal && sim.otomatik && !sim.otoDolu() ? 'Oto kalkış' : m.some(a => a.kanal === i && a.lo > 1000) ? 'Mod' : ''; const a = sim.rc[i] > 1700; return el('div', { className: a ? 'acik' : '' }, el('span', { textContent: `AUX${i - 3} ${is}` }), el('span', { textContent: a ? 'açık' : 'kapalı' })); }));
  if (sonOlay !== sim.olayNo) { sonOlay = sim.olayNo; const m2 = sim.olay + (/^(Yumuşak|Sert)/.test(sim.olay) ? `, ${tr(sim.sonInis)} m/s` : ''), k = /Takla|Sert|koptu/.test(sim.olay); goster(m2, k); kayit.olay('Simülasyon', m2, k ? 'kotu' : ''); }
  if (sonArm !== sim.kurulu) { sonArm = sim.kurulu; if (sonArm) ucusSecili = null; kayit.olay('Simülasyon', sim.kurulu ? 'Motorlar açıldı' : 'Motorlar kapandı'); } if (performance.now() > olaySon) $('olay').hidden = true; if (kirli && !$('kayitlar').hidden) kayitCiz();
}
function tuval(c) { const o = Math.min(devicePixelRatio, 2), w = c.clientWidth, h = c.clientHeight; if (c.width !== Math.round(w * o) || c.height !== Math.round(h * o)) { c.width = Math.round(w * o); c.height = Math.round(h * o); } const g = c.getContext('2d'); g.setTransform(o, 0, 0, o, 0, 0); g.clearRect(0, 0, w, h); g.font = '500 12.5px Barlow,sans-serif'; return [g, w, h]; }
function cubukCiz() {
  const [g, w, h] = tuval($('cubuklar')), b = Math.min(h, (w - 10) / 2), r = sim.rc, n = v => Math.min(1, Math.max(0, (v - 1000) / 1000));
  [[0, r[2], r[3]], [b + 10, r[0], r[1]]].forEach(([s, x, y]) => { g.fillStyle = '#e1e7ea'; g.beginPath(); g.roundRect(s, 0, b, b, 8); g.fill(); g.strokeStyle = '#c3cdd2'; g.beginPath(); g.moveTo(s + b / 2, 8); g.lineTo(s + b / 2, b - 8); g.moveTo(s + 8, b / 2); g.lineTo(s + b - 8, b / 2); g.stroke(); g.fillStyle = sim.rcVar ? '#b92b26' : '#9aa7ae'; g.beginPath(); g.arc(s + 12 + n(x) * (b - 24), b - 12 - n(y) * (b - 24), 8, 0, 7); g.fill(); });
}
function grafikCiz() {
  const [g, w, h] = tuval($('grafik')); if (w < 60) return; const u = ucusSecili, d = u ? u.veri.map(r => [r[0], r[9]]) : iz, t1 = u ? u.sure : sim.t, t0 = u ? 0 : sim.t - 30, sol = 30, ust = 20, alt = h - 4, ek = Math.max(2, Math.ceil(d.reduce((m, p) => Math.max(m, p[1]), 0) + .2)), X = t => sol + (t - t0) / (t1 - t0) * (w - sol), Y = v => alt - v / ek * (alt - ust);
  g.textBaseline = 'middle'; g.fillStyle = '#1b2226'; g.textAlign = 'left'; g.fillText(u ? `Yükseklik, ${new Date(u.bas).toLocaleTimeString('tr-TR')} uçuşu, ${tr(u.sure, 0)} sn` : 'Yükseklik, son 30 sn', 0, 7);
  g.strokeStyle = '#d0d9dd'; g.fillStyle = '#59656c'; g.textAlign = 'right'; const a = Math.ceil(ek / 3); for (let i = 0; i <= ek; i += a) { g.beginPath(); g.moveTo(sol, Y(i)); g.lineTo(w, Y(i)); g.stroke(); g.fillText(i + ' m', sol - 5, Math.min(h - 6, Y(i))); }
  if (d.length > 1) { const y = new Path2D(); d.forEach((p, i) => y[i ? 'lineTo' : 'moveTo'](X(p[0]), Y(p[1]))); const f = new Path2D(y); f.lineTo(X(d.at(-1)[0]), alt); f.lineTo(X(d[0][0]), alt); g.fillStyle = 'rgba(185,43,38,.12)'; g.fill(f); g.strokeStyle = '#b92b26'; g.lineWidth = 2; g.stroke(y); g.lineWidth = 1; }
}
let once = performance.now(), birikim = 0, sonPanel = 0;
function dongu(simdi) {
  const dt = Math.min(.05, Math.max(0, (simdi - once) / 1000)); once = simdi; rcAl(dt); birikim += dt; while (birikim >= sim.dt) { sim.adim(); birikim -= sim.dt; } if (!sim.p.every(Number.isFinite)) { kayit.olay('Simülasyon', 'Hesap hatası, baştan başlatıldı', 'kotu'); bastan(); }
  if (iz.length && iz.at(-1)[0] > sim.t) iz.length = 0; if (!iz.length || sim.t - iz.at(-1)[0] > .05) iz.push([sim.t, sim.yukseklik()]); while (iz.length && iz[0][0] < sim.t - 30) iz.shift();
  kayit.ucusAdim(sim, kaynak, kart); sahne.ciz(sim, dt); ses.guncelle(sim.u, sahne.kam.position.distanceTo(sahne.drone.position)); if (simdi - sonPanel > 70) { sonPanel = simdi; panelYaz(); cubukCiz(); grafikCiz(); } requestAnimationFrame(dongu);
}
kaynakSec('klavye'); isaretle('kamera', 'pilot'); simAyarla(true); ayarCiz(); dumpCiz(); boyut(); kayit.yukle(); kayit.olay('Uygulama', 'Simülatör açıldı');
sahne.droneYukle('model/drone.glb').catch(e => hata(new Error('Drone modeli yüklenemedi', { cause: e }))); window.sim = sim; window.kart = kart; requestAnimationFrame(dongu);
