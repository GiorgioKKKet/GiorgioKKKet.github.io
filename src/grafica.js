// Bilocale Deathmatch — aspetto del gioco: post-processing, personaggi cartoon, acqua, erba, particelle (tutto in TSL: gira su WebGPU e su WebGL2)
// Cosa si accende a ogni qualita':
//   BASSA  personaggi cartoon, acqua animata
//   MEDIA  + contorni, bagliore, luce ambientale, ombre di nuvole, erba rada, particelle
//   ALTA   + occlusione ambientale, erba fitta
import * as THREE from 'three/webgpu';
import * as TSL from 'three/tsl';
import { bloom } from 'three/addons/tsl/display/BloomNode.js';
import { ao } from 'three/addons/tsl/display/GTAONode.js';
import { boxBlur } from 'three/addons/tsl/display/boxBlur.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';

const { Fn, attribute, builtinAOContext, colorToDirection, directionToColor, emissive, float, instancedDynamicBufferAttribute, instanceIndex, hash, max, min, mix, modelScale, mrt,
  normalView, output, pass, positionGeometry, positionLocal, positionWorld, rtt, sample, screenUV, sin, smoothstep, step, texture, time, transformNormalToView, uniform, uniformArray, uv, vec2, vec3, vec4 } = TSL;

let renderer, scene, cam, eye = null, quality = 2;   // eye: telecamera in prima persona (Sopravvivenza FPS), se accesa

// ================= RUMORE: una texture che si ripete, calcolata una volta =================
// R = linee d'acqua (distanza tra le due celle piu' vicine) · G = macchie morbide (nuvole, onde larghe)
const NOISE = (() => {
  const S = 256, data = new Uint8Array(S * S * 4), rnd = (() => { let s = 7; return () => (s = (s * 16807) % 2147483647) / 2147483647; })();
  const cells = n => ({ n, p: Array.from({ length: n * n }, () => [rnd(), rnd()]) });
  const edge = (c, u, v) => { const x = u * c.n, y = v * c.n, i = Math.floor(x), j = Math.floor(y); let a = 9, b = 9;
    for (let dj = -1; dj < 2; dj++) for (let di = -1; di < 2; di++) { const [px, py] = c.p[((j + dj + c.n) % c.n) * c.n + (i + di + c.n) % c.n], d = Math.hypot(i + di + px - x, j + dj + py - y); if (d < a) { b = a; a = d; } else if (d < b) b = d; }
    return b - a; };
  const lattice = n => ({ n, p: Array.from({ length: n * n }, rnd) });
  const soft = (c, u, v) => { const x = u * c.n, y = v * c.n, i = Math.floor(x), j = Math.floor(y), f = t => t * t * (3 - 2 * t), fx = f(x - i), fy = f(y - j), g = (a, b) => c.p[(b % c.n) * c.n + a % c.n];
    return (g(i, j) * (1 - fx) + g(i + 1, j) * fx) * (1 - fy) + (g(i, j + 1) * (1 - fx) + g(i + 1, j + 1) * fx) * fy; };
  const w = cells(9), l1 = lattice(4), l2 = lattice(9), l3 = lattice(19);
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) { const u = x / S, v = y / S, k = (y * S + x) * 4;
    data[k] = 255 * Math.max(0, 1 - edge(w, u, v) * 3.2); data[k + 1] = 255 * (soft(l1, u, v) * .55 + soft(l2, u, v) * .3 + soft(l3, u, v) * .15); data[k + 3] = 255; }
  const t = new THREE.DataTexture(data, S, S); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.needsUpdate = true; return t;
})();

// ================= PERSONAGGI, NEMICI E COSTRUZIONI: stile cartoon =================
// Ogni mesh ha in userData.look l'aspetto del suo modello (lampo quando viene colpito, luce di bordo): un solo materiale serve tutti.
const GRAD = new THREE.DataTexture(new Uint8Array([105, 105, 190, 255].flatMap(v => [v, v, v, 255])), 4, 1); GRAD.minFilter = GRAD.magFilter = THREE.NearestFilter; GRAD.needsUpdate = true;
const BLACK = new THREE.Color(0);
const uFlash = uniform(0).onObjectUpdate(({ object }) => object.userData.look?.flash || 0), uRim = uniform(new THREE.Color()).onObjectUpdate(({ object }) => object.userData.look?.rim || BLACK);
const toonOut = Fn(() => { const rim = smoothstep(.5, .95, normalView.z.oneMinus());
  return vec4(mix(output.rgb.add(uRim.mul(rim)), vec3(1.6), uFlash), output.a); })();
const TOON = new WeakMap();
function toon(m) {
  if (!m || m.transparent || m.isNodeMaterial || !(m.isMeshStandardMaterial || m.isMeshLambertMaterial)) return m;
  let t = TOON.get(m); if (t) return t;
  t = new THREE.MeshToonNodeMaterial({ map: m.map, vertexColors: m.vertexColors, gradientMap: GRAD, side: m.side, alphaTest: m.alphaTest });
  // colore ed emissione restano quelli dell'originale: se il gioco li anima (bobine, lava, scudo) si animano anche qui
  t.color = m.color; t.emissive = m.emissive; t.emissiveMap = m.emissiveMap;
  Object.defineProperty(t, 'emissiveIntensity', { get: () => m.emissiveIntensity ?? 1, set() {} });
  t.outputNode = toonOut; TOON.set(m, t); return t;
}
// contorno: la stessa mesh vista dal retro e gonfiata; normali lisciate per posizione, se no gli spigoli dei voxel si aprono
const uOut = uniform(.05);
const OUTLINE = new THREE.MeshBasicNodeMaterial({ color: 0x160d24, side: THREE.BackSide });
OUTLINE.positionNode = positionLocal.add(attribute('onrm', 'vec3').div(max(modelScale, vec3(.0001))).mul(uOut));
function smoothNormals(g) {
  if (g.attributes.onrm) return; const P = g.attributes.position, N = g.attributes.normal, at = new Map(), out = new Float32Array(P.count * 3);
  const key = i => `${Math.round(P.getX(i) * 400)},${Math.round(P.getY(i) * 400)},${Math.round(P.getZ(i) * 400)}`;
  for (let i = 0; i < P.count; i++) { const k = key(i), a = at.get(k) || [0, 0, 0]; a[0] += N.getX(i); a[1] += N.getY(i); a[2] += N.getZ(i); at.set(k, a); }
  for (let i = 0; i < P.count; i++) { const [x, y, z] = at.get(key(i)), l = Math.hypot(x, y, z) || 1; out[i * 3] = x / l; out[i * 3 + 1] = y / l; out[i * 3 + 2] = z / l; }
  g.setAttribute('onrm', new THREE.BufferAttribute(out, 3));
}
export const newLook = (rim = 0xffffff, k = .25) => ({ flash: 0, rim: new THREE.Color(rim).multiplyScalar(k) });
// assegna l'aspetto a tutte le mesh di un modello (serve anche dopo un clone)
export function setLook(root, look) { root.traverse(o => { if (o.isMesh) o.userData.look = look; }); root.userData.look = look; return look; }
export function stylize(root, look = newLook(), outline = true) {
  const L = [];
  root.traverse(o => { if (!o.isMesh || o.userData.outl) return; o.material = Array.isArray(o.material) ? o.material.map(toon) : toon(o.material);
    const m = Array.isArray(o.material) ? o.material[0] : o.material;
    if (outline && m.isMeshToonNodeMaterial && !o.isInstancedMesh && !o.renderOrder && o.geometry.attributes.normal) L.push(o); });
  for (const o of L) { smoothNormals(o.geometry); const e = new THREE.Mesh(o.geometry, OUTLINE); e.userData.outl = 1; e.name = 'outl'; o.add(e); }
  setLook(root, look); return root;
}

// ================= COSE CHE BRILLANO =================
// il bagliore prende solo la luce emessa; i materiali "basic" (fiamme, anelli, esplosioni) la dichiarano qui
export function glow(mat, k = 1) { mat.mrtNode = mrt({ output, emissive: vec4(output.rgb.mul(k), output.a) }); return mat; }

// ================= SCINTILLE: 600 sprite riciclati in una sola chiamata di disegno =================
// (i "punti" in WebGPU sono sempre grandi un pixel, quindi servono gli sprite)
export function sparkSprites(N) {
  const pos = new THREE.InstancedBufferAttribute(new Float32Array(N * 3), 3), col = new THREE.InstancedBufferAttribute(new Float32Array(N * 3), 3);
  for (let i = 0; i < N; i++) pos.array[i * 3 + 1] = -50;
  const m = new THREE.SpriteNodeMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending });
  const c = instancedDynamicBufferAttribute(col), d = uv().sub(.5).length().mul(2);
  m.positionNode = instancedDynamicBufferAttribute(pos); m.scaleNode = float(.3).mul(max(c.r, max(c.g, c.b)).clamp(.35, 1));
  m.colorNode = vec4(c.mul(1.6), smoothstep(1, .25, d)); glow(m, .8);
  const s = new THREE.Sprite(m); s.count = N; s.frustumCulled = false; s.renderOrder = 7; return { sprite: s, pos, col };
}

// ================= ACQUA =================
const uShore = texture(new THREE.DataTexture(new Uint8Array([0, 0, 0, 255]), 1, 1)), uShoreSize = uniform(new THREE.Vector2(1, 1));
const PAL = { mare: [0x0b5c9e, 0x2f9fd8, 0xeafcff], laguna: [0x109bb0, 0x5fe0dc, 0xffffff], porto: [0x0d4468, 0x2b7ea6, 0xd8f0fa], fiume: [0x2c5a45, 0x5f9a6f, 0xe4f5dc], canale: [0x2f4530, 0x5f7a45, 0xb9c79a] };
// shoreZ: riva dritta (spiaggia) che avanza e arretra; flow: verso della corrente
export function waterMaterial(kind = 'mare', { shoreZ = null, flow = [.35, .22] } = {}) {
  const [deep, light, foam] = PAL[kind].map(c => vec3(...new THREE.Color(c).toArray())), p = positionWorld.xz, f = vec2(...flow);
  const big = texture(NOISE, p.mul(.028).add(f.mul(time).mul(.02))).g, warp = big.sub(.5).mul(.22);
  const a = texture(NOISE, p.mul(.085).add(f.mul(time).mul(.06)).add(warp)).r, b = texture(NOISE, p.mul(.061).sub(f.yx.mul(time).mul(.045)).sub(warp)).r;
  const lines = smoothstep(.55, .95, a.mul(b).mul(1.5)).mul(smoothstep(.42, .62, texture(NOISE, p.mul(.017).sub(f.mul(time).mul(.012))).g)), inMap = p.div(uShoreSize);
  // distanza dalla riva (in caselle, fino a 2), ricavata dalla forma del pavimento; fuori dalla mappa niente schiuma
  const inside = step(0, inMap.x).mul(step(inMap.x, 1)).mul(step(0, inMap.y)).mul(step(inMap.y, 1));
  let near = uShore.sample(inMap).r.mul(inside); const wob = sin(time.mul(1.3).add(big.mul(14)));
  const m = new THREE.MeshStandardNodeMaterial({ roughness: .32, metalness: 0 });
  if (shoreZ !== null) { const edge = float(shoreZ).add(wob.mul(.16)).add(sin(p.x.mul(.9).add(time.mul(.8))).mul(.12)).add(.3), d = p.y.sub(edge); m.opacityNode = step(0, d); m.alphaTest = .5; near = d.div(2).oneMinus().clamp(0, 1); }
  const rim = smoothstep(.86, .9, near.add(wob.mul(.035))), wash = smoothstep(.55, .62, near.add(wob.mul(.07))).mul(smoothstep(.45, .75, a)).mul(.6);
  const tint = mix(deep, light, big.mul(.55).add(near.mul(.55)).clamp(0, 1));
  m.colorNode = mix(mix(tint, foam, lines.mul(.5)), foam, max(rim, wash)); return m;
}
// riva della mappa corrente: dove il pavimento dipinto e' trasparente c'e' acqua
export function setShore(canvas, W, H) {
  const K = 8, w = W * K, h = H * K, c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(canvas, 0, 0, w, h);
  const px = g.getImageData(0, 0, w, h).data, D = new Float32Array(w * h), M = 2 * K, at = (x, y) => x < 0 || y < 0 || x >= w || y >= h ? M : D[y * w + x];
  for (let i = 0; i < w * h; i++) D[i] = px[i * 4 + 3] > 127 ? 0 : M;
  const r2 = Math.SQRT2;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) D[y * w + x] = Math.min(D[y * w + x], at(x - 1, y) + 1, at(x, y - 1) + 1, at(x - 1, y - 1) + r2, at(x + 1, y - 1) + r2);
  for (let y = h - 1; y >= 0; y--) for (let x = w - 1; x >= 0; x--) D[y * w + x] = Math.min(D[y * w + x], at(x + 1, y) + 1, at(x, y + 1) + 1, at(x + 1, y + 1) + r2, at(x - 1, y + 1) + r2);
  const out = new Uint8Array(w * h * 4); for (let i = 0; i < w * h; i++) { out[i * 4] = 255 * (1 - D[i] / M); out[i * 4 + 3] = 255; }
  const t = new THREE.DataTexture(out, w, h); t.magFilter = t.minFilter = THREE.LinearFilter; t.needsUpdate = true; uShore.value.dispose(); uShore.value = t; uShoreSize.value.set(W, H);
}

// ================= ERBA =================
// I ciuffi nascono dove il pavimento dipinto e' verde, del colore di quel punto; ondeggiano col vento e si piegano sotto i piedi dei giocatori.
const FEET = uniformArray(Array.from({ length: 8 }, () => new THREE.Vector3(0, -99, 0)));
const BLADES = (() => { const pos = [], r = [[0, 0, 1], [.11, .3, .8], [-.1, 2.4, .9], [.03, 4.2, .7], [-.05, 5.3, .62]];
  for (const [o, a, h] of r) { const c = Math.cos(a), s = Math.sin(a), x = o, z = o * .7 * (a > 3 ? -1 : 1); pos.push(x - .045 * c, 0, z - .045 * s, x + .045 * c, 0, z + .045 * s, x + s * .09, h, z + c * .09); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(pos.map((_, i) => i % 3 === 1 ? 1 : 0), 3)); return g; })();
const GRASS = new THREE.MeshLambertNodeMaterial({ side: THREE.DoubleSide });
GRASS.normalNode = transformNormalToView(vec3(0, 1, 0));
GRASS.positionNode = Fn(() => { const h = positionGeometry.y, p = positionLocal.toVar(), root = p.xz, w = sin(time.mul(1.7).add(root.x.mul(.8)).add(root.y.mul(.55))).mul(.07).add(sin(time.mul(3.3).add(root.x.mul(2.1))).mul(.025));
  const push = vec2(0).toVar(), low = float(1).toVar();
  for (let i = 0; i < 8; i++) { const f = FEET.element(i), d = root.sub(f.xz), k = smoothstep(.75, .15, d.length()).mul(step(-1, f.y)); push.addAssign(d.mul(k).mul(.7)); low.subAssign(k.mul(.5)); }
  return vec3(p.x.add(w.add(push.x).mul(h)), p.y.mul(max(low, .25)), p.z.add(w.mul(.5).add(push.y).mul(h))); })();
GRASS.colorNode = vec4(mix(vec3(.62), vec3(1.5), positionGeometry.y), 1);
const isGreen = (r, g, b) => g > 70 && g > r * 1.01 && g > b * 1.25;
let grass = null, grassN = 0;
// caselle (a quarti) coperte da qualcosa che poggia a terra: strade, muretti, tronchi, panchine. Da chiamare prima della fusione delle mesh
export function groundMask(group, W, H) {
  const K = 4, R = 8, w = (W + 2 * R) * K, h = (H + 2 * R) * K, M = new Uint8Array(w * h), b = new THREE.Box3(); group.updateMatrixWorld(true);
  group.traverse(o => { if (!o.isMesh || o.isInstancedMesh) return; b.setFromObject(o); if (b.min.y > .25 || (b.max.x - b.min.x > W * .6 && b.max.z - b.min.z > H * .6)) return;
    const x0 = Math.max(0, Math.floor((b.min.x + R) * K)), x1 = Math.min(w, Math.ceil((b.max.x + R) * K)), z0 = Math.max(0, Math.floor((b.min.z + R) * K)), z1 = Math.min(h, Math.ceil((b.max.z + R) * K));
    for (let z = z0; z < z1; z++) M.fill(1, z * w + x0, z * w + Math.max(x0, x1)); });
  return (x, z) => !M[Math.floor((z + R) * K) * w + Math.floor((x + R) * K)];
}
// canvas: pavimento della mappa · outer: canvas del terreno intorno (o null) · free(x,z): si puo' mettere qui?
export function growGrass(group, canvas, W, H, outer, free, clear) {
  grass = null; const K = 8, c = document.createElement('canvas'), g = c.getContext('2d', { willReadFrequently: true }); c.width = W * K; c.height = H * K; g.drawImage(canvas, 0, 0, c.width, c.height);
  const px = g.getImageData(0, 0, c.width, c.height).data; let around = null;
  if (outer) { const o = document.createElement('canvas'); o.width = o.height = 1; const q = o.getContext('2d'); q.drawImage(outer, 0, 0, 1, 1); around = q.getImageData(0, 0, 1, 1).data; if (!isGreen(...around)) around = null; }
  const P = [], R = 7, area = around ? (W + 2 * R) * (H + 2 * R) : W * H, tries = Math.min(60000, area * 26 | 0);
  for (let k = 0; k < tries && P.length < 11000; k++) { const x = around ? -R + Math.random() * (W + 2 * R) : Math.random() * W, z = around ? -R + Math.random() * (H + 2 * R) : Math.random() * H; if (!clear(x, z)) continue; let col;
    if (x > .1 && z > .1 && x < W - .1 && z < H - .1) { const i = ((z * K | 0) * c.width + (x * K | 0)) * 4; if (px[i + 3] < 200 || !isGreen(px[i], px[i + 1], px[i + 2]) || !free(x, z)) continue; col = [px[i], px[i + 1], px[i + 2]]; }
    else { if (!around) continue; col = around; }
    P.push([x, z, ...col]); }
  if (P.length < 150) return;
  grass = new THREE.InstancedMesh(BLADES, GRASS, P.length); const m = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), col = new THREE.Color();
  P.forEach(([x, z, r, gg, b], i) => { const s = .75 + Math.random() * .6; m.compose(new THREE.Vector3(x, 0, z), q.setFromAxisAngle(up, Math.random() * 6.28), new THREE.Vector3(s, (.2 + Math.random() * .14) * s, s)); grass.setMatrixAt(i, m);
    const v = .85 + Math.random() * .3; grass.setColorAt(i, col.setRGB(r / 255 * v, gg / 255 * v, b / 255 * v, THREE.SRGBColorSpace)); });
  grassN = P.length; grass.frustumCulled = false; grass.receiveShadow = true; grass.userData.dyn = 1; grass.userData.nc = true; grass.name = 'erba'; group.add(grass); grassQuality();
}
function grassQuality() { if (grass) { grass.count = quality >= 2 ? grassN : grassN * .4 | 0; grass.visible = quality >= 1; } }

// ================= PARTICELLE NELL'ARIA =================
const uBox = uniform(new THREE.Vector2(30, 20));
function airMaterial(color, size, glowK) { const m = new THREE.SpriteNodeMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }), i = instanceIndex, r = k => hash(i.add(k * 977));
  const t = time.mul(r(1).mul(.05).add(.03)).add(r(2)), life = t.fract(), x = r(3).mul(1.3).sub(.15).add(sin(time.mul(r(4).add(.2)).add(r(5).mul(6.28))).mul(.03)).add(life.mul(.08)), z = r(6).mul(1.3).sub(.15).add(sin(time.mul(r(7).mul(.6).add(.15))).mul(.03));
  m.positionNode = vec3(x.mul(uBox.x), life.mul(3).add(r(8).mul(1.5)).add(.4), z.mul(uBox.y)); m.scaleNode = r(9).mul(size).add(size * .6);
  const blink = sin(time.mul(r(10).mul(2).add(1)).add(r(11).mul(6.28))).mul(.35).add(.65), d = uv().sub(.5).length().mul(2);
  m.colorNode = vec4(vec3(...new THREE.Color(color).toArray()), smoothstep(1, 0, d).mul(smoothstep(0, .2, life)).mul(smoothstep(1, .7, life)).mul(blink)); return glow(m, glowK); }
const AIR = { polline: [0xfff6c8, .09, .15, 90], lucciole: [0xd8ff6a, .16, 1, 110], spore: [0x7dffe0, .17, .9, 150], neon: [0xff6ad8, .15, .9, 130], brace: [0xffa04a, .1, .9, 70] };
const airCache = {}; let air = null;

// ================= MAPPA: cosa vuole ogni mappa =================
// nuvole: quanto si vedono le loro ombre a terra · aria: particelle
const MOOD = { alien: { aria: 'spore' }, cock: { aria: 'neon' }, valzombie: { aria: 'lucciole' }, bilocale: {}, iper: {}, mola: { nuvole: .16, aria: 'polline' }, amaz: { nuvole: .12, aria: 'lucciole' }, stone: { nuvole: .2, aria: 'brace' } };
let clouds = 0; const uCloud = uniform(0), uView = uniform(new THREE.Vector4(0, 0, 1, 1));
export function mapReady(key, group, W, H) {
  const M = MOOD[key] || { nuvole: .18, aria: 'polline' }; clouds = M.nuvole || 0; uBox.value.set(W, H); air = null;
  if (M.aria) { const [c, s, g, n] = AIR[M.aria]; air = new THREE.Sprite(airCache[M.aria] ||= airMaterial(c, s, g)); air.count = n; air.frustumCulled = false; air.renderOrder = 5; air.userData.dyn = 1; air.name = 'aria'; air.visible = quality >= 1; group.add(air); }
}

// ================= PASSAGGI FINALI =================
const uGray = uniform(0), VIKI = new THREE.Layers(); VIKI.set(1);
const pipes = {};
// schermi oltre i 4 milioni di pixel (4K, retina): i pixel sono cosi' piccoli che l'antialiasing non serve, e il costo crescerebbe con loro
const FITTO = screen.width * screen.height * devicePixelRatio ** 2 > 4e6;
// vignettatura, saturazione e ombre di nuvole (il punto a terra si ricava dallo schermo: la telecamera e' ortografica)
const grade = Fn(([c]) => { const l = c.rgb.dot(vec3(.2126, .7152, .0722)), d = screenUV.sub(.5);
  const g = vec2(d.x.mul(uView.z).add(uView.x), d.y.mul(uView.w).add(uView.y)), n = texture(NOISE, g.mul(.0105).add(vec2(time.mul(.0035), time.mul(.0018)))).g;
  return mix(vec3(l), c.rgb, 1.1).max(0).mul(smoothstep(.5, .66, n).mul(uCloud).oneMinus()).mul(d.dot(d).mul(.5).oneMinus()); });
function pipe(kind) {   // le pipeline sono legate alla telecamera: quelle in prima persona sono a parte
  const id = eye ? kind + ' fps' : kind, C = eye || cam; if (pipes[id]) return pipes[id]; const P = new THREE.RenderPipeline(renderer), sp = pass(scene, C, FITTO ? { samples: 0 } : {});
  // BASSA: solo la scena. Passa comunque di qui, se no su WebGPU i materiali che dichiarano il bagliore non si compilano
  if (kind === 'bassa') P.outputNode = sp.getTextureNode();
  else if (kind === 'fermo') { // tempo fermo: tutto in grigio e sopra, a colori, solo chi l'ha fermato (layer 1)
    const c = sp.getTextureNode(), vp = pass(scene, C).setLayers(VIKI), v = vp.getTextureNode(), on = step(vp.getTextureNode('depth').r, .99999), l = c.rgb.dot(vec3(.2126, .7152, .0722));
    P.outputNode = vec4(mix(mix(grade(c), vec3(l.mul(.92).add(.015)), uGray), v.rgb, on), 1);
  } else {
    sp.setMRT(mrt({ output, emissive: vec4(emissive, output.a) })); const c = sp.getTextureNode(), b = bloom(sp.getTextureNode('emissive'), .75, .55); b.setResolutionScale(.25);
    if (kind === 'alta') { const pre = pass(scene, C, { samples: 0 }); pre.transparent = false; pre.setResolutionScale(.5); pre.setMRT(mrt({ output: directionToColor(normalView) }));   // solo gli oggetti pieni: scritte e barre non fanno ombra
      const nt = pre.getTextureNode(), g = ao(pre.getTextureNode('depth'), sample(at => colorToDirection(nt.sample(at))), C);
      g.resolutionScale = FITTO ? .25 : .5; g.radius.value = .7; g.scale.value = 1.25; g.samples.value = 8;
      sp.contextNode = builtinAOContext(rtt(boxBlur(g.getTextureNode(), { size: 2 }), null, null, { type: THREE.HalfFloatType, resolutionScale: FITTO ? .25 : .5 }).sample(screenUV).r); }
    P.outputNode = vec4(grade(c).add(b.rgb), 1);
  }
  return pipes[id] = P;
}
export function draw(gray = 0) {
  const e = cam.matrixWorld.elements, k = -cam.position.y / e[9] * -1;   // punto a terra al centro dello schermo
  uView.value.set(cam.position.x - e[8] * k, cam.position.z - e[10] * k, cam.right - cam.left, -(cam.top - cam.bottom) / e[9]);
  uCloud.value = eye ? 0 : clouds;   // le ombre di nuvole si calcolano dalla vista dall'alto
  if (gray > 0) { uGray.value = gray; pipe('fermo').render(); } else pipe(['bassa', 'media', 'alta'][quality]).render();
}
export function feet(players) { for (let i = 0; i < 8; i++) { const p = players[i], on = p && p.active && !p.dead; FEET.array[i].set(on ? p.x : 0, on ? 0 : -99, on ? p.z : 0); } }
let env = null;
export function setQuality(q) {
  quality = q; document.getElementById('vig').style.display = q >= 1 ? 'none' : '';   // in MEDIA e ALTA la vignettatura la fa grade()
  OUTLINE.visible = q >= 1; grassQuality(); if (air) air.visible = q >= 1;
  if (q >= 1 && !env) { const g = new THREE.PMREMGenerator(renderer); env = g.fromScene(new RoomEnvironment(), .04).texture; g.dispose(); }
  scene.environment = q >= 1 ? env : null; scene.environmentIntensity = .22;
}
// spessore del contorno: sempre circa un pixel e mezzo, anche quando l'inquadratura si allarga
export function viewChanged() { if (!eye) uOut.value = Math.min(.1, Math.max(.028, (cam.top - cam.bottom) / innerHeight * 1.6)); }
export function firstPerson(c) { eye = c; if (c) uOut.value = .012; else viewChanged(); }
export function init(r, s, c) { renderer = r; scene = s; cam = c; }
