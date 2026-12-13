import * as THREE from 'three';
import { Sky } from '../vendor/jsm/objects/Sky.js';
import { GLTFLoader } from '../vendor/jsm/loaders/GLTFLoader.js';
import { mergeGeometries } from '../vendor/jsm/utils/BufferGeometryUtils.js';

const ISIK = {
  gunduz: { yukseklik: 42, yon: 215, bulaniklik: 2.2, rayleigh: 1.1, pus: '#bcd0da', gunes: '#fff3df', guc: 5.2, gok: '#b9d6ee', yer: '#4c5a2c', dolgu: .95, poz: 0.5, kapali: .42, sis: [70, 420] },
  aksam: { yukseklik: 8, yon: 238, bulaniklik: 5, rayleigh: 2.2, pus: '#d9a98a', gunes: '#ffb070', guc: 7.5, gok: '#c3b4d6', yer: '#6b5a38', dolgu: 2.2, poz: 0.62, kapali: .5, sis: [50, 360] }
};
let tohum = 11;
const rast = (a = 0, b = 1) => { tohum = (tohum * 16807) % 2147483647; return a + (tohum / 2147483647) * (b - a); };
const yumusak = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const dalga = (x, z) => Math.sin(x * .021 + 1.3) * Math.cos(z * .017 - .6) + .5 * Math.sin(x * .047 - z * .031) + .25 * Math.cos(x * .09 + z * .083);
const yer = (x, z) => {
  const r = Math.hypot(x, z), tepe = yumusak(75, 190, r) * (5 + 6 * dalga(x, z));
  return tepe + yumusak(190, 330, r) * (26 + 30 * Math.abs(dalga(x * .6 + 40, z * .6 - 9)));
};
export const konum = (x, y, z) => new THREE.Vector3(-y, z, -x);

function tuval(w, h, f) { const c = document.createElement('canvas'); c.width = w; c.height = h; f(c.getContext('2d'), w, h); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t; }
const mat = (color, o = {}) => new THREE.MeshStandardMaterial({ color, roughness: .85, ...o });

export class Sahne {
  constructor(kap) {
    this.kap = kap; this.sahne = new THREE.Scene();
    this.cizer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    Object.assign(this.cizer, { toneMapping: THREE.ACESFilmicToneMapping }); this.cizer.setPixelRatio(Math.min(devicePixelRatio, 1.75));
    this.cizer.shadowMap.enabled = true; this.cizer.shadowMap.type = THREE.PCFShadowMap; kap.append(this.cizer.domElement);
    this.kam = new THREE.PerspectiveCamera(46, 1, .03, 2000); this.kam.position.set(1.4, 1.3, 3.4);
    this.bakis = new THREE.Vector3(0, .45, 0); this.zum = 1; this.donus = 0; this.mod = 'pilot'; this.bosluk = { sag: 0, alt: 0 };
    this.zaman = { value: 0 }; this.ruzgar = { value: 0 };
    this.gunes = new THREE.DirectionalLight(); this.gunes.castShadow = true; this.gunes.shadow.mapSize.set(2048, 2048); this.gunes.shadow.bias = -.0004; this.gunes.shadow.normalBias = .012; this.gunes.shadow.radius = 3;
    this.dolgu = new THREE.HemisphereLight(); this.sahne.add(this.gunes, this.gunes.target, this.dolgu);
    this.gok = new Sky(); this.gok.scale.setScalar(1500); this.sahne.add(this.gok);
    this.pmrem = new THREE.PMREMGenerator(this.cizer); this.sahne.fog = new THREE.Fog('#fff', 60, 400);
    this.arazi(); this.cimen(); this.agaclar(); this.pist(); this.parkur(); this.direk(); this.cit(); this.kulube(); this.tulum(); this.isik('gunduz');
    this.drone = new THREE.Group(); this.sahne.add(this.drone); this.rotor = [];
    this.fare();
  }
  isik(ad) {
    const i = ISIK[ad], y = new THREE.Vector3().setFromSphericalCoords(1, THREE.MathUtils.degToRad(90 - i.yukseklik), THREE.MathUtils.degToRad(i.yon));
    const u = this.gok.material.uniforms; u.turbidity.value = i.bulaniklik; u.rayleigh.value = i.rayleigh; u.mieCoefficient.value = .004; u.mieDirectionalG.value = .78; u.sunPosition.value.copy(y); u.cloudCoverage.value = i.kapali; u.cloudDensity.value = .55; u.cloudElevation.value = .55; u.showSunDisc.value = 1;
    this.gunesYon = y; this.gunes.color.set(i.gunes); this.gunes.intensity = i.guc; this.dolgu.color.set(i.gok); this.dolgu.groundColor.set(i.yer); this.dolgu.intensity = i.dolgu;
    this.cizer.toneMappingExposure = i.poz; this.sahne.fog.color.set(i.pus); [this.sahne.fog.near, this.sahne.fog.far] = i.sis;
    const s = new THREE.Scene(), g = this.gok.clone(); s.add(g); this.cevre?.dispose(); this.cevre = this.pmrem.fromScene(s, 0, .1, 2000); this.sahne.environment = this.cevre.texture; this.sahne.environmentIntensity = .28;
  }
  arazi() {
    const g = new THREE.PlaneGeometry(900, 900, 220, 220); g.rotateX(-Math.PI / 2); const p = g.attributes.position, r = new Float32Array(p.count * 3), c = new THREE.Color(), a = new THREE.Color('#4f6f27'), b = new THREE.Color('#74823a'), d = new THREE.Color('#43583a');
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), z = p.getZ(i), h = yer(x, z); p.setY(i, h);
      c.copy(a).lerp(b, .5 + .5 * Math.sin(x * .05 + Math.cos(z * .043) * 2)).lerp(d, yumusak(22, 60, h)); c.multiplyScalar(.95 + .1 * Math.sin(x * 3.1 + z * 1.7)); c.toArray(r, i * 3);
    }
    g.setAttribute('color', new THREE.BufferAttribute(r, 3)); g.computeVertexNormals();
    const t = tuval(512, 512, (q, w, h) => { q.fillStyle = '#d9d9d9'; q.fillRect(0, 0, w, h); for (let i = 0; i < 16000; i++) { const v = 150 + rast(0, 105) | 0; q.strokeStyle = `rgba(${v},${v},${v - 12},.5)`; const x = rast(0, w), y = rast(0, h); q.beginPath(); q.moveTo(x, y); q.lineTo(x + rast(-3, 3), y - rast(2, 8)); q.stroke(); } });
    t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(260, 260);
    const m = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ vertexColors: true, map: t, roughness: 1, envMapIntensity: .3 })); m.receiveShadow = true; this.sahne.add(m);
    const serit = new THREE.Mesh(new THREE.PlaneGeometry(11, 60, 1, 1), new THREE.MeshStandardMaterial({ map: tuval(256, 1024, (q, w, h) => { for (let i = 0; i < 8; i++) { q.fillStyle = i % 2 ? 'rgba(142,168,66,.30)' : 'rgba(52,84,26,.30)'; q.fillRect(i * w / 8, 0, w / 8, h); } }), transparent: true, roughness: 1, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 }));
    serit.rotation.x = -Math.PI / 2; serit.position.y = .001; serit.receiveShadow = true; this.sahne.add(serit);
  }
  ruzgarli(m, kuvvet, koken = 'instanceMatrix[3].xz') {
    m.onBeforeCompile = s => {
      s.uniforms.zaman = this.zaman; s.uniforms.ruzgar = this.ruzgar;
      s.vertexShader = 'uniform float zaman; uniform float ruzgar;\n' + s.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
        vec2 kok = ${koken}; float kat = max(0., position.y);
        float es = (sin(zaman * 1.7 + kok.x * .6 + kok.y * .35) * (.35 + ruzgar * .12) + sin(zaman * 4.3 + kok.x * 2.1) * .12 + ruzgar * .16) * ${kuvvet} * kat * kat;
        transformed.x -= es; transformed.z += es * .3;`);
    };
    return m;
  }
  cimen() {
    const g = new THREE.BufferGeometry(), u = [], n = [], r = [];
    for (const a of [0, 2.1, 4.2]) { const x = Math.cos(a), z = Math.sin(a), e = .006; u.push(-x * e + z * .012, 0, -z * e, x * e + z * .012, 0, z * e, z * .03, 1, x * .03); for (let i = 0; i < 3; i++) { n.push(0, 1, 0); const k = i < 2 ? .42 : 1.1; r.push(k, k, k * .85); } }
    g.setAttribute('position', new THREE.Float32BufferAttribute(u, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(n, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(r, 3));
    const N = 52000, m = new THREE.InstancedMesh(g, this.ruzgarli(new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }), '.35'), N), o = new THREE.Object3D(), c = new THREE.Color(); let i = 0;
    while (i < N) {
      const a = rast(0, 6.283), q = .78 + Math.pow(rast(), .62) * 21, x = Math.cos(a) * q, z = Math.sin(a) * q; const kisa = Math.abs(x) < 5.5;
      o.position.set(x, 0, z); o.rotation.y = rast(0, 6.28); const h = (kisa ? rast(.016, .034) : rast(.06, .17)); o.scale.set(rast(.7, 1.5), h, rast(.7, 1.5)); o.updateMatrix(); m.setMatrixAt(i, o.matrix);
      m.setColorAt(i, c.setHSL(rast(.19, .27), rast(.42, .62), rast(.18, .31))); i++;
    }
    m.receiveShadow = true; m.frustumCulled = false; this.sahne.add(m);
    const cicek = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(.011, 0), new THREE.MeshLambertMaterial(), 420);
    for (let k = 0; k < 420; k++) { const s = rast() < .5 ? -1 : 1; o.position.set(s * rast(5.8, 17), rast(.08, .17), rast(-17, 15)); o.scale.setScalar(rast(.7, 1.5)); o.rotation.set(0, 0, 0); o.updateMatrix(); cicek.setMatrixAt(k, o.matrix); cicek.setColorAt(k, c.set(['#f4f1e4', '#f0c93c', '#c9463b', '#8d7bc4'][k % 4])); }
    this.sahne.add(cicek);
  }
  agaclar() {
    const tac = [], boya = (g, f) => { const p = g.attributes.position, r = new Float32Array(p.count * 3); for (let i = 0; i < p.count; i++) { const k = f(p.getY(i)); r.set([k, k, k], i * 3); } g.setAttribute('color', new THREE.BufferAttribute(r, 3)); return g; };
    for (let i = 0; i < 9; i++) { const g = new THREE.IcosahedronGeometry(rast(.7, 1.25), 2), p = g.attributes.position; for (let k = 0; k < p.count; k++) { const x = p.getX(k), y = p.getY(k), z = p.getZ(k), b = 1 + .13 * Math.sin(x * 6 + i) * Math.cos(y * 7) + .1 * Math.sin(z * 9 + y * 4); p.setXYZ(k, x * b, y * b * .86, z * b); } g.translate(rast(-.9, .9), 2.5 + rast(-.5, 1.5), rast(-.9, .9)); tac.push(g); }
    const yaprak = boya(mergeGeometries(tac), y => .5 + .62 * yumusak(1.3, 4.4, y)); yaprak.computeVertexNormals();
    const cam = boya(mergeGeometries([0, 1, 2, 3].map(i => { const g = new THREE.ConeGeometry(1.35 - i * .28, 1.75, 9, 1); g.translate(0, 1.6 + i * .95, 0); g.deleteAttribute('uv'); return g; })), y => .5 + .12 * y);
    const govde = new THREE.CylinderGeometry(.1, .19, 2.3, 7); govde.translate(0, 1.1, 0);
    const yer1 = [], yer2 = []; const o = new THREE.Object3D(), c = new THREE.Color();
    const koy = (l, x, z, s) => { o.position.set(x, yer(x, z) - .1, z); o.rotation.y = rast(0, 6.28); o.scale.set(s * rast(.85, 1.15), s * rast(.9, 1.25), s * rast(.85, 1.15)); o.updateMatrix(); l.push(o.matrix.clone()); };
    for (let i = 0; i < 46; i++) { const a = rast(0, 6.283), q = rast(27, 62); if (Math.abs(Math.cos(a) * q) < 9) continue; koy(rast() < .7 ? yer1 : yer2, Math.cos(a) * q, Math.sin(a) * q, rast(1.2, 2.1)); }
    for (let k = 0; k < 30; k++) { const a = rast(0, 6.283), q = rast(70, 235), cx = Math.cos(a) * q, cz = Math.sin(a) * q, tip = rast() < .5 ? yer1 : yer2; for (let i = 0; i < 15; i++) koy(tip, cx + rast(-17, 17), cz + rast(-17, 17), rast(1.5, 2.9)); }
    const cogalt = (g, m, l, renk) => { const t = new THREE.InstancedMesh(g, m, l.length); l.forEach((x, i) => { t.setMatrixAt(i, x); if (renk) t.setColorAt(i, renk(c)); }); t.castShadow = true; t.receiveShadow = true; t.frustumCulled = false; this.sahne.add(t); };
    cogalt(yaprak, this.ruzgarli(mat('#fff', { vertexColors: true, roughness: 1 }), '.012'), yer1, q => q.setHSL(rast(.2, .29), rast(.3, .46), rast(.2, .31)));
    cogalt(cam, this.ruzgarli(mat('#fff', { vertexColors: true, roughness: 1, flatShading: true }), '.008'), yer2, q => q.setHSL(rast(.31, .38), rast(.22, .34), rast(.15, .23)));
    cogalt(govde, mat('#5a4636', { roughness: 1 }), [...yer1, ...yer2]);
  }
  parkur() {
    // Açık koridorun dışındaki renkli eğitim kapıları.
    const boru = new THREE.TorusGeometry(1.45, .075, 8, 48);
    const ayak = new THREE.CylinderGeometry(.045, .06, 1, 8);
    const beyaz = mat('#fff6dc');
    for (const [x,y,z,renk] of [[2,1.7,-12,'#ff671e'],[-3,3,-16,'#12a6bf'],[2,3.6,-24,'#ffb31e']]) {
      const halka = new THREE.Mesh(boru, mat(renk));
      halka.position.set(x,y,z);
      halka.castShadow = true;
      this.sahne.add(halka);
      for (const yon of [-1,1]) {
        const destek = new THREE.Mesh(ayak, beyaz);
        destek.scale.y = y - 1.16;
        destek.position.set(x + yon * .87, destek.scale.y / 2, z);
        destek.castShadow = true;
        this.sahne.add(destek);
      }
    }
  }
  pist() {
    const t = tuval(1024, 1024, (q, w) => {
      const m = w / 2; q.fillStyle = '#e2601c'; q.beginPath(); q.arc(m, m, m, 0, 7); q.fill(); q.fillStyle = '#23282b'; q.beginPath(); q.arc(m, m, m * .86, 0, 7); q.fill();
      q.strokeStyle = '#f2efe6'; q.lineWidth = 14; q.beginPath(); q.arc(m, m, m * .62, 0, 7); q.stroke(); q.fillStyle = '#f2efe6'; for (const x of [-120, 72]) q.fillRect(m + x, m - 150, 48, 300); q.fillRect(m - 80, m - 24, 160, 48);
      q.beginPath(); q.moveTo(m, m - 405); q.lineTo(m + 34, m - 345); q.lineTo(m - 34, m - 345); q.fill();
    });
    const p = new THREE.Mesh(new THREE.CylinderGeometry(.55, .56, .006, 72), [mat('#c04f14'), mat('#fff', { map: t, roughness: .8 }), mat('#222')]); p.position.y = .001; p.rotation.y = Math.PI / 2; p.receiveShadow = true;
    t.center.set(.5, .5); t.rotation = 0; this.sahne.add(p);
  }
  yazi(m, y, x, z, b = .2) { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: tuval(256, 96, (q, w, h) => { q.fillStyle = 'rgba(27,34,38,.86)'; q.beginPath(); q.roundRect(0, 0, w, h, 22); q.fill(); q.fillStyle = '#fff'; q.font = '600 58px "Barlow Semi Condensed",sans-serif'; q.textAlign = 'center'; q.textBaseline = 'middle'; q.fillText(m, w / 2, h / 2 + 4); }), depthWrite: false, toneMapped: false })); s.position.set(x, y, z); s.scale.set(b, b * .375, 1); this.sahne.add(s); }
  direk() {
    const g = new THREE.Group(); for (let i = 0; i < 12; i++) { const p = new THREE.Mesh(new THREE.CylinderGeometry(.014, .014, .25, 12), mat(i % 2 ? '#f0ede4' : '#c4302b', { roughness: .5 })); p.position.y = .125 + i * .25; p.castShadow = true; g.add(p); }
    g.position.set(-1.05, 0, -.75); this.sahne.add(g); for (const y of [1, 2, 3]) this.yazi(y + ' m', y, -1.23, -.75);
  }
  cit() {
    const d = new THREE.BoxGeometry(.11, 1.15, .11), k = new THREE.BoxGeometry(3, .1, .04), l1 = [], l2 = [], o = new THREE.Object3D(), m = mat('#8d7a63', { roughness: 1 });
    const hat = (x0, z0, x1, z1) => { const n = Math.round(Math.hypot(x1 - x0, z1 - z0) / 3), a = Math.atan2(-(z1 - z0), x1 - x0); for (let i = 0; i <= n; i++) { const x = x0 + (x1 - x0) * i / n, z = z0 + (z1 - z0) * i / n; o.rotation.set(0, a, 0); o.position.set(x, .55, z); o.updateMatrix(); l1.push(o.matrix.clone()); if (i < n) for (const y of [.45, .9]) { o.position.set(x + (x1 - x0) / n / 2, y, z + (z1 - z0) / n / 2); o.updateMatrix(); l2.push(o.matrix.clone()); } } };
    hat(-23, -24, 22, -24); hat(-23, -24, -23, 21); hat(22, -24, 22, 21);
    for (const [g, l] of [[d, l1], [k, l2]]) { const t = new THREE.InstancedMesh(g, m, l.length); l.forEach((x, i) => t.setMatrixAt(i, x)); t.castShadow = true; t.receiveShadow = true; this.sahne.add(t); }
  }
  kulube() {
    const g = new THREE.Group(), kutu = (w, h, d, m, x, y, z) => { const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); b.position.set(x, y, z); b.castShadow = b.receiveShadow = true; g.add(b); return b; };
    const ahsap = mat('#fff');
    ahsap.map = tuval(256, 256, (q, w, h) => { q.fillStyle = '#9c4a3a'; q.fillRect(0, 0, w, h); for (let i = 0; i < 16; i++) { q.fillStyle = `rgba(40,12,8,${rast(.1, .35)})`; q.fillRect(i * 16, 0, 2, h); q.fillStyle = `rgba(255,220,200,${rast(0, .1)})`; q.fillRect(i * 16 + 2, 0, 14, h); } });
    kutu(5, 2.5, 3.6, ahsap, 0, 1.25, 0); const beyaz = mat('#ece7da'), koyu = mat('#2b3338', { roughness: .25, metalness: .1 });
    kutu(1.15, 2, .06, beyaz, -1.2, 1, 1.81); kutu(.95, 1.85, .08, mat('#6b3328'), -1.2, .95, 1.82); kutu(1.4, 1.1, .06, beyaz, 1.1, 1.45, 1.81); kutu(1.2, .9, .08, koyu, 1.1, 1.45, 1.82);
    const c = new THREE.Shape([new THREE.Vector2(-2.5, 0), new THREE.Vector2(2.5, 0), new THREE.Vector2(0, 1.35)]), alin = new THREE.Mesh(new THREE.ExtrudeGeometry(c, { depth: 3.6, bevelEnabled: false }), ahsap); alin.position.set(0, 2.5, -1.8); alin.castShadow = true; g.add(alin);
    for (const s of [-1, 1]) { const t = kutu(2.95, .1, 4.1, mat('#4a5358', { roughness: .7 }), s * 1.33, 3.2, 0); t.rotation.z = -s * .495; }
    g.position.set(13, 0, -17); g.rotation.y = -.5; this.sahne.add(g);
  }
  tulum() {
    const g = new THREE.Group(), d = new THREE.Mesh(new THREE.CylinderGeometry(.03, .045, 4.4, 10), mat('#e9e6dc', { roughness: .5 })); d.position.y = 2.2; d.castShadow = true; g.add(d);
    this.bez = []; let ust = new THREE.Group(); ust.position.y = 4.3; g.add(ust); this.bezKok = ust;
    for (let i = 0; i < 5; i++) { const r0 = .19 - i * .022, b = new THREE.Mesh(new THREE.CylinderGeometry(r0 - .022, r0, .32, 18, 1, true), mat(i % 2 ? '#f2efe6' : '#e2601c', { side: THREE.DoubleSide })); b.rotation.z = Math.PI / 2; b.position.x = -.16; b.castShadow = true; const e = new THREE.Group(); e.add(b); e.position.x = i ? -.32 : -.05; ust.add(e); this.bez.push(e); ust = e; }
    g.position.set(-6.8, 0, -8.5); this.sahne.add(g);
  }
  async droneYukle(yol) {
    const g = (await new GLTFLoader().loadAsync(yol)).scene;
    g.traverse(o => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
    for (let i = 0; i < 4; i++) {
      const r = g.getObjectByName('rotor_' + i), d = new THREE.Mesh(new THREE.CircleGeometry(.0648, 56), new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, side: THREE.DoubleSide, depthWrite: false, map: tuval(128, 128, (q, w) => { const x = q.createRadialGradient(w / 2, w / 2, 8, w / 2, w / 2, w / 2); x.addColorStop(0, 'rgba(255,255,255,.35)'); x.addColorStop(.8, 'rgba(255,255,255,.55)'); x.addColorStop(1, 'rgba(255,255,255,.9)'); q.fillStyle = x; q.fillRect(0, 0, w, w); }), color: i % 2 ? '#c4302b' : '#2a2d30' }));
      // GLB düğümünün başlangıcı milin tam merkezinde değil.
      const mil = r.children.find(o => o.material?.name === 'celik');
      const merkez = new THREE.Vector3();
      if (mil) {
        mil.geometry.computeBoundingBox();
        mil.geometry.boundingBox.getCenter(merkez);
        merkez.y = 0;
      }
      const pivot = new THREE.Group();
      pivot.position.copy(r.position).add(merkez);
      r.parent.add(pivot);
      pivot.add(r);
      r.position.copy(merkez).negate();
      d.rotation.x = -Math.PI / 2;
      d.position.y = -.002;
      pivot.add(d);
      const p = [];
      r.traverse(o => {
        if (!o.isMesh || !/pervane/.test(o.material.name)) return;
        o.material = o.material.clone();
        o.material.transparent = true;
        p.push(o);
      });
      this.rotor.push({ pivot, d, p });
    }
    this.drone.add(g);
  }
  fare() {
    const c = this.cizer.domElement; let x = null; c.style.touchAction = 'none';
    c.addEventListener('pointerdown', e => { x = e.clientX; c.setPointerCapture(e.pointerId); }); c.addEventListener('pointermove', e => { if (x !== null) { this.donus -= (e.clientX - x) * .005; x = e.clientX; } }); for (const o of ['pointerup', 'pointercancel']) c.addEventListener(o, () => { x = null; });
    c.addEventListener('dblclick', () => { this.donus = 0; this.zum = 1; }); c.addEventListener('wheel', e => { e.preventDefault(); this.zum = Math.min(5, Math.max(.4, this.zum * Math.exp(e.deltaY * .001))); }, { passive: false });
  }
  boyut() {
    const w = innerWidth, h = innerHeight, b = this.bosluk; this.cizer.setSize(w, h); this.kam.aspect = w / h; this.kam.setViewOffset(w, h, b.sag / 2, b.alt / 2, w, h);
  }
  ciz(sim, dt) {
    const D = this.drone; D.position.copy(konum(...sim.p)); const [w, x, y, z] = sim.q; D.quaternion.set(-y, z, -x, w);
    this.rotor.forEach(({pivot, d, p}, i) => {
      const u = sim.u[i], hizli = yumusak(.04, .32, u);
      // Üç kanatlı pervanenin kareler arasında ters dönüyor görünmesini önle.
      const adim = Math.min(.85, 30 * Math.tanh(u * 4) * dt);
      pivot.rotation.y -= sim.motorYonu(i) * adim;
      d.material.opacity = hizli * .52;
      for (const kanat of p) {
        kanat.material.opacity = 1 - hizli * .94;
        kanat.material.depthWrite = hizli < .1;
        kanat.castShadow = hizli < .4;
      }
    });
    this.zaman.value += dt; this.ruzgar.value += (sim.ruzgar - this.ruzgar.value) * Math.min(1, dt * 2);
    const r = this.ruzgar.value, sark = Math.max(0, 1 - r / 6.5); this.bezKok.rotation.y = Math.sin(this.zaman.value * .5) * .12; this.bez.forEach((b, i) => { b.rotation.z = (i ? .16 : .9) * sark + Math.sin(this.zaman.value * (3 + r) - i * .8) * .03 * (1 + r * .2); });
    this.gok.material.uniforms.time.value += dt; this.gunes.target.position.copy(D.position); this.gunes.position.copy(D.position).addScaledVector(this.gunesYon, 40);
    const g = 2.2 + Math.max(0, D.position.y) * 1.2, sc = this.gunes.shadow.camera; if (Math.abs(sc.right - 2*g) > .4) { Object.assign(sc, { left: -g * 2, right: g * 2, top: g * 2, bottom: -g * 2, near: 1, far: 110 }); sc.updateProjectionMatrix(); }
    const a = 1 - Math.exp(-dt * 4.5), hedef = new THREE.Vector3(), bak = new THREE.Vector3(), don = (v, t) => v.applyAxisAngle(THREE.Object3D.DEFAULT_UP, t);
    if (this.mod === 'ust') {
      hedef.copy(don(new THREE.Vector3(0, 9, 4).multiplyScalar(this.zum), this.donus)).add(D.position);
      bak.copy(D.position);
    }
    else if (this.mod === 'takip') { const t = sim.yonu() * Math.PI / 180; hedef.copy(don(konum(-1.05 * Math.cos(t), -1.05 * Math.sin(t), .42).multiplyScalar(this.zum), this.donus)).add(D.position); bak.copy(D.position); }
    else if (this.mod === 'yakin') { hedef.copy(don(new THREE.Vector3(.34, .24, .5).multiplyScalar(this.zum), this.donus)).add(D.position); bak.copy(D.position); }
    else { const uz = Math.max(0, Math.hypot(D.position.x, D.position.z) - 2); hedef.copy(don(new THREE.Vector3(.62, .62, 2.05 + uz * .35).multiplyScalar(this.zum), this.donus)); hedef.x += D.position.x * .35; hedef.z += D.position.z * .5; hedef.y += Math.min(1.1, D.position.y * .45); bak.set(D.position.x, Math.max(.46, D.position.y * .92), D.position.z); }
    hedef.y = Math.max(hedef.y, yer(hedef.x, hedef.z) + .12); this.kam.position.lerp(hedef, a); this.bakis.lerp(bak, Math.min(1, a * 1.5)); this.kam.lookAt(this.bakis); this.cizer.render(this.sahne, this.kam);
  }
}
