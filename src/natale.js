// Bilocale Deathmatch — le due mappe di Natale: BIANCO NATALE (Deathmatch, coi carrelli sui binari) e NEVE A GO GO (Sopravvivenza, con Babbo Natale).
// Porting di MappeNuove/mappa_natalizia_deathmatch.html e MappeNuove/Mappa_Natalizia_Sopravvivenza.html: le coordinate qui sotto sono quelle dei due file.
// G e' la finestra sul gioco che game.js passa a makeNatale.
import * as THREE from 'three/webgpu';

const seeded = s => () => (s = (s * 16807) % 2147483647) / 2147483647;
const PI = Math.PI;
const LUCI = ['#ff2f2f', '#ffc21f', '#1fc85a', '#2f8cff', '#ff5ad0'];

// Dal file di riferimento al gioco. ox, oz: dove cade il centro · P: scala delle distanze · S: scala degli oggetti.
// at(x,z,fn): quello che fn costruisce sta attorno a (x,z); frame: in piu' e' ruotato di a. vx: una scatola colorata, box(fn,mat): le scatole di fn in un solo InstancedMesh
function space(ox, oz, P, S) {
  let ax = 0, az = 0, inside = false, fr = null, list = null;
  const pos = (x, z) => { if (fr) { const dx = x - fr.x, dz = z - fr.z; x = fr.x + dx * fr.c + dz * fr.s; z = fr.z - dx * fr.s + dz * fr.c; } return [ox + ax * P + (x - ax) * S, oz + az * P + (z - az) * S]; };
  const at = (x, z, fn) => { if (inside) return fn(); inside = true; ax = x; az = z; fn(); ax = az = 0; inside = false; };
  const frame = (x, z, a, fn) => at(x, z, () => { fr = { x, z, a, c: Math.cos(a), s: Math.sin(a) }; fn(); fr = null; });
  const raw = (...b) => list.push(b);   // x,y,z,larghezza,altezza,profondita',colore,ry,rx,rz in caselle
  const vx = (x, y, z, w, h, d, c, ry = 0, rx = 0, rz = 0) => { const [gx, gz] = pos(x, z); raw(gx, y * S, gz, w * S, h * S, d * S, c, ry + (fr ? fr.a : 0), rx, rz); };
  const box = (grp, geo, mat, fn, tile) => { const old = list, L = list = []; fn(); list = old; const T = {}; let m; L.forEach(b => (T[tile ? Math.floor(b[0] / tile) + ',' + Math.floor(b[2] / tile) : 0] ||= []).push(b));   // tile: a riquadri, cosi' quelli fuori vista non si disegnano
    for (const l of Object.values(T)) { m = new THREE.InstancedMesh(geo, mat, l.length); const o = new THREE.Object3D(), k = new THREE.Color(); o.rotation.order = 'YXZ'; m.frustumCulled = !!tile; m.userData.own = 1;
      l.forEach(([x, y, z, w, h, d, c, ry = 0, rx = 0, rz = 0], i) => { o.position.set(x, y, z); o.scale.set(w, h, d); o.rotation.set(rx, ry, rz); o.updateMatrix(); m.setMatrixAt(i, o.matrix); m.setColorAt(i, k.set(c)); }); grp.add(m); } return m; };
  const far = (x, z) => [ox + x * P, oz + z * P];   // un punto della mappa, senza oggetto attorno
  // caselle coperte da un rettangolo per almeno `min` della loro superficie
  const cover = (g, cx, cz, w, d, a = 0, v = null, min = .45) => { const [gx, gz] = pos(cx, cz), W = w * S / 2, D = d * S / 2, R = Math.hypot(W, D), t = a + (fr ? fr.a : 0), c = Math.cos(t), s = Math.sin(t);
    for (let j = Math.max(0, Math.floor(gz - R)); j <= Math.min(g.length - 1, Math.floor(gz + R)); j++) for (let i = Math.max(0, Math.floor(gx - R)); i <= Math.min(g[0].length - 1, Math.floor(gx + R)); i++) { let n = 0;
      for (let q = 0; q < 25; q++) { const X = i + .1 + (q % 5) * .2 - gx, Z = j + .1 + (q / 5 | 0) * .2 - gz; if (Math.abs(X * c - Z * s) < W && Math.abs(X * s + Z * c) < D) n++; } if (n >= min * 25) g[j][i] = v; } };
  return { pos, at, frame, raw, vx, box, far, cover, S, P };
}
// il disegno a terra del riferimento (PM pixel per unita') sul pavimento della mappa (px pixel per casella)
const groundPen = (g, px, ox, oz, P, PM, fn) => { g.save(); g.translate(ox * px, oz * px); g.scale(px * P / PM, px * P / PM); fn(); g.restore(); };
const voxTex = () => { const c = document.createElement('canvas'); c.width = c.height = 32; const g = c.getContext('2d'); g.fillStyle = '#b4b8c2'; g.fillRect(0, 0, 32, 32); g.fillStyle = '#fff'; g.fillRect(2, 2, 28, 28); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t; };
const lerp = (a, b, k) => a + (b - a) * Math.max(0, Math.min(1, k));
const spline = (p, n = 10) => { const o = []; for (let i = 0; i < p.length - 1; i++) { const a = p[Math.max(i - 1, 0)], b = p[i], c = p[i + 1], d = p[Math.min(i + 2, p.length - 1)];
  for (let k = 0; k < n; k++) { const t = k / n, t2 = t * t, t3 = t2 * t; o.push([0, 1].map(j => .5 * (2 * b[j] + (-a[j] + c[j]) * t + (2 * a[j] - 5 * b[j] + 4 * c[j] - d[j]) * t2 + (-a[j] + 3 * b[j] - 3 * c[j] + d[j]) * t3))); } } o.push(p[p.length - 1]); return o; };

export function makeNatale(G) {
  const { bx, cy, ell, sp, cm, dyn, boxGeo, shadowize, mergeStatic, smokePuffs, crownFade, fadeCrowns, animFns, scene, GFX } = G;
  let edgeMat = null; const plain = () => cm(0xffffff, .9), edged = () => edgeMat ||= new THREE.MeshStandardMaterial({ map: voxTex(), roughness: .9 });
  const blinkers = [0, 1, 2].map(() => new THREE.MeshBasicMaterial({ toneMapped: false }));
  // lucine: tre gruppi che pulsano sfasati
  function lights(grp, sc, fn) { const L = [[], [], []]; let n = 0; const bulb = (x, y, z, s) => L[n % 3].push([x, y, z, s, s, s, LUCI[n++ % LUCI.length]]); fn(bulb);
    L.forEach((l, i) => sc.box(grp, boxGeo, blinkers[i], () => l.forEach(b => sc.raw(...b)))); animFns.push(t => blinkers.forEach((m, i) => m.color.setScalar(.8 + .2 * Math.sin(t * .003 + i * 2.1)))); }
  // neve tutt'intorno alla mappa, col buco dove c'e' la mappa: serve per vedere giu' nella miniera
  function snowAround(grp, W, H, col) { const s = new THREE.Shape([[-90, -70], [W + 90, -70], [W + 90, H + 70], [-90, H + 70]].map(([x, z]) => new THREE.Vector2(x, -z))); s.holes.push(new THREE.Path([[.2, .2], [W - .2, .2], [W - .2, H - .2], [.2, H - .2]].map(([x, z]) => new THREE.Vector2(x, -z))));
    const m = new THREE.Mesh(new THREE.ShapeGeometry(s), new THREE.MeshStandardMaterial({ color: col, roughness: 1 })); m.rotation.x = -PI / 2; m.position.y = -.03; m.userData.nc = true; m.userData.own = 1; grp.add(m); }
  // una parte che sbiadisce quando qualcuno ci finisce dietro o sotto
  function fading(grp, sc, geo, x, z, r, fn, o = {}) { const m = new THREE.MeshStandardMaterial({ roughness: .9 }), g = dyn(sc.box(grp, geo, m, fn)); fadeCrowns.push({ g, mats: [m], r, op: 1, p: new THREE.Vector3(x, 0, z), ...o }); }
  function flames(grp, x, y, z, s) { const F = [[0xff9a2e, .5, .8, .4], [0xffd84a, .3, .6, .3]].map(([c, w, h, y0]) => { const m = new THREE.Mesh(boxGeo, new THREE.MeshBasicMaterial({ color: c, toneMapped: false })); m.scale.set(w * s, h * s, w * s); m.position.set(x, y + y0 * s, z); grp.add(dyn(m)); return [m, h * s]; });
    animFns.push(t => F.forEach(([m, h], i) => m.scale.y = h * (1 + .3 * Math.sin(t * .009 + i * 1.7)))); }

  // ================= BIANCO NATALE (Deathmatch) =================
  const DW = 44, DH = 32, D = .75, DX = 22, DZ = 16, dx = x => DX + x * D, dz = z => DZ + z * D;
  const YM = 4.3, MH = (YM + .32) * D;   // YM: altezza della montagna nelle misure del file (li' e' 5,8: qui e' piu' bassa, per non coprire la mappa); MH: quota del piano in caselle
  // binari: l'anello e la rampa dalla montagna alla miniera
  const CP = [[-20, -1.8], [-15.3, -3.3], [-10.9, -6.1], [-6.9, -9.8], [-5, -13.4], [-1.3, -16.9], [5, -17.1], [11.3, -17.1], [16.6, -15.4], [20, -11.8], [21, -6], [20.7, -.5], [18.5, 2.4], [13, 3], [6, 1.4], [0, 0], [-7, -.4], [-14, .9], [-19.5, .9]];
  const LOOP = spline([CP[CP.length - 1], ...CP, CP[0], CP[1]]).slice(10, 10 + CP.length * 10 + 1);
  const RAMP = (() => { const f = (YM + .3) / 6.12, p = [[27, -.6, 6.3], [24, -.6, 6.3], [21, -.6, 5.2], [18, -.6, 3.6], [15.8, -.4, 1.8], [13.8, -.8, .65], [13, -2.3, .18], [13, -4, .12]].map(([x, z, y]) => [x, z, Math.max(.12, y * f)]), a = spline(p.map(q => [q[0], q[1]]), 8), y = spline(p.map(q => [q[2], q[2]]), 8); return a.map((q, i) => [q[0], q[1], Math.max(.12, y[i][0])]); })();
  const biancoData = () => { const g = Array.from({ length: DH }, () => Array(DW).fill('SN')), C = space(DX, DZ, D, D).cover, fill = (i0, j0, i1, j1, v = null) => { for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) g[j][i] = v; };
    const rect = (x0, z0, x1, z1, v) => C(g, (x0 + x1) / 2, (z0 + z1) / 2, x1 - x0, z1 - z0, 0, v);
    fill(0, 0, DW - 1, 0); rect(-29.4, -21, -21.2, -9); rect(-21.2, -21, -8, -18.6); rect(-29.4, -2, -21.5, 5.5); rect(-21.2, -18.7, -10.8, -10.3);   // staccionata, rilievi, casa di Babbo Natale
    for (const [x, z] of TREES) C(g, x, z, 1.7, 1.7); C(g, -6.6, 5.8, 5, 4); C(g, -16, 3.1, 3, 1.4); C(g, 7.8, 4.7, 3.6, 3); C(g, 15.3, 6.9, 2.6, 1.8);
    fill(3, 22, 8, 22); fill(3, 25, 8, 25); fill(25, 23, 28, 23); fill(28, 24, 28, 26);   // banconi del bar, sacchi di sabbia
    C(g, 1.9, 7.3, 2.6, 1.6, .4); C(g, 3.4, 16.2, 2.6, 1.6, .3); C(g, 9.7, 17.5, 2.4, 1.8); rect(-.8, 17.3, 1.7, 20.1); C(g, 13, -8.7, 4, 5.4);   // legna, fieno, ghiaccio, miniera
    for (const [x, z] of CARTS) C(g, x, z, 1.4, 1.6); for (const [x, z] of COAL) C(g, x, z, 2.2, 2.2, 0, 'X', .5); C(g, -16.9, -5.5, 1.8, 1.8, 0, 'X');
    for (const [x, z, y] of RAMP) if (y > .3 && y < 2) C(g, x, z, 1.9, 1.9, 0, 'X', .4);   // dove la rampa e' troppo bassa per passarci sotto
    fill(40, 5, 40, 26, 'X'); fill(35, 4, 40, 4, 'X'); g[14][33] = 'X'; g[9][41] = g[1][42] = g[5][41] = null;   // bordo del dirupo (non ci si cammina, ma ci si spara sopra), alberi e renna in cima
    return { grid: g, furn: BOXES.map(([i, j, k, h, c]) => [i, j, 1, 1, h, c, k]).filter(f => g[f[1]][f[0]] === 'SN'), decor: [], door: new Set(), ch: () => '#', xc: '#8d97a6', holes: true, paintX() {}, post: biancoPost, thumb: true }; };
  const TREES = [[-7, -20], [-25.8, -7.5], [-23.6, -7], [-27.2, 6.8], [-27.3, 16.3], [-10.8, 17.5], [-.2, -9.9]], TOPTREES = [[26.3, -8.5], [27.3, -19]];
  const CARTS = [[7.1, -9.6], [7.6, -11.3], [7.2, -6.4]], COAL = [[.3, -6.4], [4.4, -6.8], [2.8, -4.8], [16.4, -3.6], [17.6, -2]];
  const CR = 0x9a602a, BOXES = [[14, 7, 'crate', .75, CR], [15, 6, 'crate', .7, CR], [12, 14, 'crate', .75, CR], [13, 14, 'crate', 1.45, CR], [17, 26, 'crate', 1.45, CR], [18, 26, 'crate', .75, CR], [26, 7, 'crate', .75, CR], [30, 21, 'crate', .75, CR], [31, 21, 'crate', 1.45, CR], [31, 22, 'crate', .75, CR],
    [18, 11, 'barrel', .9, 0x7a5632], [19, 12, 'barrel', .9, 0x7a5632], [38, 6, 'barrel', .9, 0x7a5632], [1, 25, 'barrel', .9, 0x7a5632], [10, 10, 'gift', .6, 0xc0392b], [21, 13, 'gift', .6, 0xe8c23a], [38, 5, 'gift', .65, 0xc0392b]];
  // quota del terreno in un punto (caselle): montagna, le due scale e il dirupo
  const biancoY = (x, z) => { const top = z < 22 ? MH : lerp(MH, 0, (z - 22) / 4.8); if (x >= 41) return top; if (z < 4) return lerp(0, MH, (x - 35.2) / 4.8); if (z < 5 && x > 35) return lerp(0, MH, (x - 35.2) / 4.8) * (5 - z); return x > 40 ? top * (x - 40) : 0; };
  function biancoPost(g, px) { groundPen(g, px, DX, DZ, D, 10, () => { const rnd = seeded(11), X = v => v * 10, R = (x0, z0, x1, z1, c) => { g.fillStyle = c; g.fillRect(X(x0), X(z0), X(x1 - x0), X(z1 - z0)); };
    const dots = (cols, n, w = 2, h = 2) => { for (let i = 0; i < n; i++) { g.fillStyle = cols[(rnd() * cols.length) | 0]; g.fillRect(X(-30 + rnd() * 60), X(-22 + rnd() * 44), w, h); } };
    const line = (q, w, c) => { g.strokeStyle = c; g.lineWidth = X(w); g.lineCap = g.lineJoin = 'round'; g.beginPath(); q.forEach(([x, z], i) => i ? g.lineTo(X(x), X(z)) : g.moveTo(X(x), X(z))); g.stroke(); };
    R(-30, -22, 30, 22, '#d9e6f6'); dots(['#cbdbef', '#eaf2fb', '#c0d2ea'], 9000);
    [[[-18, -4], [-14, 0], [-13.5, 6], [-11, 11.5], [-6, 15], [0, 16], [7, 15.2], [14, 13.5], [20, 12.5], [24, 13]], [[3, .5], [4.5, 3.5], [7.5, 7], [10, 11.5], [11, 14]], [[12, 1.5], [17, 3], [21.5, 6], [22, 10]], [[-3, 2], [-9, .5], [-13, .8]]].forEach(p => { const q = spline(p); [[3.6, '#f4f9ff'], [2.9, '#a9bfdf'], [1.5, '#bfd1ea'], [.8, '#9fb6d8']].forEach(([w, c]) => line(q, w, c)); });
    const L = [], Q = []; LOOP.forEach((p, i) => { const n = LOOP[Math.min(i + 1, LOOP.length - 1)], m = LOOP[Math.max(i - 1, 0)], ux = n[0] - m[0], uz = n[1] - m[1], l = Math.hypot(ux, uz) || 1, a = -uz / l * .55, b = ux / l * .55; L.push([p[0] + a, p[1] + b]); Q.push([p[0] - a, p[1] - b]); });
    line(LOOP, 2, '#a3b6d2'); LOOP.forEach((p, i) => { if (!(i % 2)) line([L[i], Q[i]], .34, '#573418'); }); line(L, .18, '#41454e'); line(Q, .18, '#41454e');
    dots(['#d3cba3', '#c9bf9a'], 140, 2, 5); g.clearRect(X(11.5), X(-10.9), X(3), X(4.9)); }); }   // il buco della miniera
  function biancoScenery(grp) { const C = space(DX, DZ, D, D), { vx } = C, rnd = seeded(11), one = a => a[(rnd() * a.length) | 0], ROCK = ['#59606c', '#4b525e', '#6b7380', '#626a76'];
    snowAround(grp, DW, DH, 0xd9e6f6);
    const hill = (x0, z0, x1, z1, H, fn) => { for (let x = x0; x < x1 - .01; x += 1.6) for (let z = z0; z < z1 - .01; z += 1.6) { const h = (fn ? fn(x, z) : H) - (fn && rnd() < .3 ? .3 : 0), w = Math.min(1.6, x1 - x), d = Math.min(1.6, z1 - z); vx(x + w / 2, h / 2, z + d / 2, w, h, d, one(ROCK)); vx(x + w / 2, h + .15, z + d / 2, w + .04, .34, d + .04, rnd() < .2 ? '#e4ebf3' : '#f7fafd'); } };
    const tree = (x, z, y = 0) => { vx(x, y + .4, z, .5, .8, .5, '#5a3a1e'); [[2.6, .9], [2, 1.6], [1.4, 2.3], [.8, 3]].forEach(([w, h]) => { vx(x, y + h + .2, z, w, .8, w, '#14582f'); vx(x, y + h + .62, z, w * .82, .22, w * .82, '#f4f8fb'); }); vx(x, y + 4, z, .65, .22, .22, '#ffd22a'); vx(x, y + 4, z, .22, .65, .22, '#ffd22a'); };
    const deer = (x, y, z, f = 1) => { const c = '#8a5a34'; vx(x, y + 1.15, z, 1.5, .7, .5, c); for (const a of [-.55, .55]) for (const b of [-.15, .15]) vx(x + a, y + .4, z + b, .14, .8, .14, '#6b4426'); vx(x + .8 * f, y + 1.75, z, .4, .9, .35, c); vx(x + 1 * f, y + 2.3, z, .55, .4, .4, c); for (const b of [-.15, .15]) { vx(x + .95 * f, y + 2.8, z + b, .08, .6, .08, '#e6d2a6'); vx(x + .95 * f, y + 3.2, z + b * 2, .08, .4, .08, '#e6d2a6'); } };
    const pile = (x, z, ry) => { const c = Math.cos(ry), s = Math.sin(ry); [[3, .25], [2, .75], [1, 1.25]].forEach(([n, y], r) => { for (let i = 0; i < n; i++) { const o = (i - (n - 1) / 2) * .52; vx(x + o * s, y, z + o * c, 2.4, .5, .5, ['#7a5632', '#6b4a2a', '#8a6438'][(i + r) % 3], ry); } }); vx(x, 1.6, z, 2.2, .14, .6, '#f7fafd', ry); };
    const fence = (x0, x1, z) => { for (let x = x0; x <= x1 + .01; x += 1.6) vx(x, .7, z, .2, 1.4, .2, '#8a6438'); for (const y of [.5, 1]) vx((x0 + x1) / 2, y, z, x1 - x0, .12, .12, '#9a7444'); };
    const wreath = (x, y, z, side) => { for (let k = 0; k < 12; k++) { const a = k * PI / 6, u = Math.cos(a) * .75, v = Math.sin(a) * .75; vx(x + (side ? 0 : u), y + v, z + (side ? u : 0), .38, .38, .38, k % 2 ? '#17643a' : '#1f7a46'); } vx(x - (side ? .15 : 0), y - .75, z + (side ? 0 : .15), .55, .35, .55, '#d11f2a'); };
    C.box(grp, boxGeo, edged(), () => {
      // rilievi a colonne, montagna con le due scale e il cordolo sul dirupo (aperto dove passa la rampa)
      hill(-29.4, -21.4, -21.2, -9, 0, (x, z) => 2.8 + ((-9 - z) / 11) * 2.6 + rnd() * .7); hill(-21.2, -21.4, -8, -18.7, 0, () => 1.6 + rnd() * .8); hill(-29.4, -2, -21.5, 5.5, 0, () => 3 + rnd() * .6); hill(24, -21.4, 29.4, 8, YM);
      for (let i = 0; i < 8; i++) { const h = (YM + .32) * (1 - (i + 1) / 9), c = i % 2 ? '#c9d4e3' : '#f7fafd', r = one(ROCK); vx(27.35, h / 2, 8.4 + i * .8, 4.1, h, .8, c); vx(24.65, h / 2 + .2, 8.4 + i * .8, 1.3, h + .4, .8, r); vx(24.65, h + .5, 8.4 + i * .8, 1.34, .24, .84, '#f7fafd');
        vx(23.6 - i * .8, h / 2, -18, .8, h, 4, c); vx(23.6 - i * .8, h / 2 + .2, -15.35, .8, h + .4, 1.3, r); vx(23.6 - i * .8, h + .5, -15.35, .84, .24, 1.34, '#f7fafd'); }
      for (let z = -14.6; z < 8; z += .9) if (Math.abs(z + .6) > 1.5) vx(24.35, YM + .5, z, .7, .5, .92, rnd() < .5 ? '#e4ebf3' : '#f7fafd');
      TREES.forEach(([x, z]) => tree(x, z)); TOPTREES.forEach(([x, z]) => tree(x, z, YM + .3)); deer(-26, 5.2, -18.8); deer(-11.7, 2.3, -20.2, -1); deer(26, YM + .32, -13.5, -1);
      for (let x = -8; x < 24; x += 6.4) fence(x, Math.min(24, x + 6.4), -20.9);
      // neve ammucchiata lungo gli altri bordi e pini tutt'intorno
      for (const [n, f] of [[42, i => [-30.2, -21 + i]], [42, i => [30.2, -21 + i]], [60, i => [-30 + i, 22.2]]]) for (let i = 0; i < n; i++) { const [x, z] = f(i), h = .5 + rnd() * .8; vx(x, h / 2, z, 1.1 + rnd() * .5, h, 1.1 + rnd() * .5, one(['#f7fafd', '#e4ebf3', '#d9e2ee']), rnd() * .4); }
      for (let i = 0; i < 46; i++) { const a = rnd() * 6.283, x = Math.cos(a) * (35 + rnd() * 16), z = Math.sin(a) * (27 + rnd() * 12); if (Math.abs(x) > 32.5 || Math.abs(z) > 25) tree(x, z); }
      // CASA DI BABBO NATALE
      vx(-16, .4, -14.5, 10.4, .8, 8.4, '#7a8089'); vx(-16, 2.55, -14.5, 10, 3.5, 8, '#a8683a');
      for (const x of [-19.5, -17.8, -14.2, -12.5]) { vx(x, 2.7, -10.45, .9, 1.1, .12, '#ffd36a'); vx(x, 2.7, -10.5, 1.2, 1.4, .08, '#2f6a3c'); }
      vx(-16, 2, -10.45, 1.3, 2.2, .12, '#6b3a1e'); for (const x of [-17.4, -14.6]) for (let k = 0; k < 5; k++) vx(x, .4 + k * .7, -9.9, .35, .7, .35, k % 2 ? '#f4f4f4' : '#c0392b'); vx(-16, 3.9, -9.7, 4.2, .25, 1.8, '#b5262b'); vx(-16, 4.08, -9.7, 4, .12, 1.7, '#f7fafd');
      const gable = (cx, y0, z, W, Dp, n) => { const st = W / n / 2; for (let i = 0; i < n; i++) { const w = W - i * st * 2, y = y0 + i * .5; if (w > 1) vx(cx, y, z, w - .8, .5, Dp - .7, '#9c5a2c'); for (const k of [-1, 1]) { const x = cx + k * (w / 2 - st / 2); vx(x, y, z, st + .08, .5, Dp, i % 2 ? '#a81720' : '#c4222b'); vx(x, y + .12, z + Dp / 2, st + .12, .5, .35, '#ffffff'); } } vx(cx, y0 + n * .5 - .15, z, .9, .4, Dp + .4, '#ffffff'); vx(cx, y0 + 1, z + Dp / 2 - .3, 1.1, 1.1, .12, '#ffd36a'); };
      gable(-17.4, 4.6, -14.3, 7.8, 8.8, 8); gable(-12.8, 4.6, -14.8, 5.8, 7.4, 6); vx(-20, 7, -16.5, 1.2, 4.4, 1.2, '#8a3b2a'); vx(-20, 9.3, -16.5, 1.3, .3, 1.3, '#f7fafd');
      vx(-21, 1, -7.75, 1.8, 2.2, .1, '#6b4a2a'); vx(-21, 1, -7.7, 1.5, 1.9, .1, '#2b2b30'); for (let i = 0; i < 6; i++) { const a = i * 1.05; vx(-16.9 + Math.cos(a) * .9, .18, -5.5 + Math.sin(a) * .9, .4, .36, .4, '#8d8579'); }
      { const y = 3.7; vx(-25.2, y + .4, 1, 2.4, .6, 1.2, '#b5262b'); vx(-26.3, y + 1, 1, .4, 1, 1.2, '#b5262b'); vx(-25.2, y + .7, 1, 2, .2, .9, '#6b3a1e'); vx(-25.2, y + .1, .4, 2.8, .14, .14, '#d9a82a'); vx(-25.2, y + .1, 1.6, 2.8, .14, .14, '#d9a82a'); }   // slitta
      // CASETTA DI PANPEPATO
      { const x = -6.6, z = 5.8; vx(x, 1.5, z, 5, 3, 4, '#b5733c'); vx(x, 3.05, z, 5.2, .18, 4.2, '#f7fafd'); for (let i = 0; i < 3; i++) vx(x, 3.3 + i * .7, z, 5.6, .7, 4.6 - i * 1.5, '#f2e2c0');
        for (let i = 0; i < 14; i++) { const l = (rnd() * 3) | 0; vx(x + (rnd() - .5) * 5, 3.7 + l * .7, z + (rnd() - .5) * (4.6 - l * 1.5), .45, .45, .45, one(['#e0443a', '#2fa84f', '#f2c14e', '#e87aa8'])); }
        vx(x + .4, 1, z + 2.05, 1, 1.8, .12, '#6b3a1e'); vx(x - 1.7, 1.7, z + 2.05, .9, 1, .12, '#ffd36a'); vx(x + 2.1, 1.7, z + 2.05, .9, 1, .12, '#ffd36a'); for (const px of [-2.5, 2.5]) for (let k = 0; k < 4; k++) vx(x + px, .4 + k * .7, z + 2.1, .3, .7, .3, k % 2 ? '#f4f4f4' : '#d63a3a'); }
      for (const px of [-10.4, -2.8]) { for (let k = 0; k < 5; k++) vx(px, .25 + k * .45, 8.6, .3, .45, .3, k % 2 ? '#ffffff' : '#c81e28'); vx(px + .3, 2.45, 8.6, .7, .3, .3, '#c81e28'); }
      vx(-16, .5, 3.1, 3, 1, 1.4, '#8b9098'); vx(-16, 1.05, 3.1, 3.1, .14, 1.5, '#f7fafd');
      // MINIERA: carbone, buca, struttura in legno, binario che scende
      COAL.forEach(([x, z]) => { for (let i = 0; i < 6; i++) vx(x + (rnd() - .5) * 1.6, .4 + (i > 3 ? .7 : 0), z + (rnd() - .5) * 1.6, .8, .8, .8, '#1c1c20', rnd() * 3); });
      for (const x of [11.45, 14.55]) vx(x, -1.6, -8.5, .1, 3.15, 5, '#241a12'); for (const z of [-10.95, -6.05]) vx(13, z < -8 ? -1.6 : -2.2, z, 3.2, z < -8 ? 3.15 : 2, .1, '#18110c'); vx(13, -3.2, -8.5, 3.2, .2, 5, '#0c0a09');
      for (const x of [12.4, 13.6]) { vx(x, -1.25, -8.3, .14, .14, 5.2, '#9aa0aa', 0, -.507); vx(x, .1, -4, .14, .14, 4.2, '#41454e'); } for (let k = 0; k < 7; k++) vx(13, -.1 - k * .38, -6.1 - k * .68, 1.9, .1, .28, '#7a5028', 0, -.507); for (let k = 0; k < 5; k++) vx(13, .04, -5.6 + k * .85, 1.9, .08, .3, '#573418');
      for (const x of [11.2, 14.8]) { for (const z of [-11.2, -6.2]) vx(x, .9, z, .45, 1.8, .45, '#6b4220'); vx(x, 1.9, -8.7, .5, .35, 5.6, '#8a5a30'); vx(x, .2, -8.5, .35, .4, 5.2, '#7a4c26'); } for (const z of [-11.2, -6.2]) vx(13, 2.15, z, 4.4, .35, .5, '#9a6a38');
      vx(13, .45, -11.2, 3.6, .9, .3, '#7a4c26'); for (let k = 0; k < 3; k++) vx(13, 2.45, -11 + k * .8, 4.6, .22, .72, k % 2 ? '#8a5a30' : '#a06c38'); vx(13, 2.62, -10.8, 3.4, .14, .8, '#ffffff'); vx(14.5, 1.35, -6, .3, .4, .3, '#ffd36a');
      CARTS.forEach(([x, z]) => { vx(x, .5, z, 1.3, .7, .95, '#5b5f66', 1.2); vx(x, .9, z, 1, .3, .7, '#1c1c20', 1.2); });
      // rampa: traversine, rotaie e travi, coi cavalletti
      for (let i = 0; i < RAMP.length - 1; i++) { const [x0, z0, y0] = RAMP[i], [x1, z1, y1] = RAMP[i + 1], ux = x1 - x0, uz = z1 - z0, l = Math.hypot(ux, uz), ry = Math.atan2(ux, uz), rx = -Math.atan2(y1 - y0, l), len = Math.hypot(l, y1 - y0) + .08, x = (x0 + x1) / 2, y = (y0 + y1) / 2, z = (z0 + z1) / 2, c = Math.cos(ry), n = Math.sin(ry);
        vx(x, y, z, 1.9, .12, .26, '#573418', ry, rx); for (const k of [-.6, .6]) vx(x + c * k, y + .12, z - n * k, .14, .14, len, '#41454e', ry, rx); if (x < 24) for (const k of [-.85, .85]) vx(x + c * k, y - .14, z - n * k, .22, .26, len, '#7a4c26', ry, rx); }
      for (const [x, h] of [[23.3, YM - .3], [16.8, 1.7]]) { for (const z of [-1.5, .3]) vx(x, h / 2, z, .4, h, .4, '#6b4220'); vx(x, h - .15, -.6, .45, .3, 2.3, '#5a3a1e'); }
      // centro e fronte: massi, sacchi, legna, fieno, ghiaccio, mucchio di neve con la pala, chi prende il sole
      vx(15.3, .3, 6.9, 2.6, .6, 1.8, '#9097a0'); vx(15.3, .9, 6.9, 2.6, .6, 1.8, '#868b93'); vx(15.3, 1.25, 6.9, 2.7, .14, 1.9, '#f7fafd');
      for (let l = 0; l < 3; l++) { for (let i = 0; i < 5; i++) vx(4.8 + i * .9, .25 + l * .45, 10.1, .85, .42, .75, ['#cdbb8e', '#b8a577'][(i + l) % 2]); for (let i = 0; i < 4; i++) vx(8.7, .25 + l * .45, 11 + i * .95, .75, .42, .9, ['#cdbb8e', '#b8a577'][(i + l) % 2]); }
      pile(1.9, 7.3, .4); pile(3.4, 16.2, .3); for (let l = 0; l < 3; l++) for (let i = 0; i < 2; i++) vx(9.7 + (i - .5) * 1.2, .35 + l * .65, 17.5, 1.1, .6, 1.8 - l * .2, ['#e8c23a', '#d9a82a'][(i + l) % 2]);
      vx(0, .8, 18.1, 1.6, 1.6, 1.6, '#a9d9ee'); vx(1.2, .5, 18.9, 1, 1, 1, '#bfe4f3'); vx(-.2, .6, 19.6, 1.1, 1.1, 1.1, '#9ccfe6');
      vx(7.8, .9, 4.7, 3.6, 1.8, 3, '#f4f7fb'); vx(7.8, 2.1, 4.7, 2.4, 1.2, 2, '#f7fafd'); vx(7.8, 3, 4.7, 1.2, .8, 1, '#ffffff'); vx(9.5, 1.5, 4.5, .12, 3, .12, '#6b4a2a', 0, 0, .25); vx(9.9, .15, 4.5, .5, .2, .4, '#868b94');
      ['#c0392b', '#f4f4f4', '#2f8a3c', '#f4f4f4'].forEach((c, k) => vx(21.9, .08, 10.2 + k * .6, 3.2, .1, .6, c)); vx(21.9, .35, 11.9, .4, .4, 1.1, '#e9c9a0'); vx(21.9, .4, 11.2, .9, .5, .5, '#2f8a3c'); vx(21.9, .45, 10.7, 1, .5, .6, '#e9c9a0'); vx(21.9, .55, 10, .55, .55, .55, '#e9c9a0'); vx(21.9, .62, 9.7, .5, .14, .1, '#111'); vx(22.7, .9, 10.4, .2, .8, .2, '#e9c9a0'); vx(22.7, 1.45, 10.4, .3, .4, .3, '#f2a33a');
      // COCKTAIL BAR: pali, banconi, bottiglie, sgabelli (il tetto e' a parte: sbiadisce quando ci si entra)
      for (const x of [-25, -17]) for (const z of [8.8, 14.3]) vx(x, 2, z, .35, 4, .35, '#6b4a2a'); vx(-21, 1.2, 8.5, 8, 2.4, .3, '#4a3420'); vx(-21, 2.3, 8.7, 7.5, .15, .5, '#6b4a2a'); vx(-21, 1.3, 8.7, 7.5, .15, .5, '#6b4a2a');
      for (let i = 0; i < 10; i++) { vx(-24.5 + i * .75, 2.7, 8.7, .25, .7, .25, ['#2f8a3c', '#c0392b', '#e8c23a', '#4a7ac0'][i % 4]); vx(-24.5 + i * .75, 1.65, 8.7, .25, .6, .25, ['#e8c23a', '#4a7ac0', '#2f8a3c'][i % 3]); }
      vx(-21, .75, 12.7, 8.4, 1.5, .9, '#8a5a30'); vx(-21, 1.55, 12.7, 8.6, .14, 1.1, '#6b4a2a'); for (let i = 0; i < 6; i++) vx(-24.2 + i * 1.4, 1.85, 12.7, .3, .4, .3, ['#7fd6e8', '#f2c14e', '#e87aa8'][i % 3]); for (let i = 0; i < 5; i++) { const x = -24 + i * 1.3; vx(x, 1, 14.4, .5, .12, .5, '#6b4a2a'); vx(x, .5, 14.4, .16, 1, .16, '#6b4a2a'); }
      for (let i = 0; i < 60; i++) { const x = -20 + rnd() * 43, z = 3.5 + rnd() * 17; vx(x, .08, z, .12, .16, .12, '#aab8b0'); }
      wreath(-25.2, 1.9, 5.65, 0); wreath(23.85, 2.2, 2.5, 1); wreath(-16, 3.3, -9.35, 0); });
    const [bxx, bzz] = C.pos(-21, 11.4);
    fading(grp, C, boxGeo, bxx, bzz, 3.4, () => { for (let i = 0; i < 3; i++) { vx(-21, 4.2 + i * .4, 11.5, 9.6, .4, 7.4 - i * 2, '#8a5a30'); vx(-21 + (rnd() - .5) * 5, 4.45 + i * .4, 11.5 + (rnd() - .5) * 3, 2, .14, 1.4, '#f7fafd'); } for (let i = 0; i < 14; i++) vx(-24.5 + i * .7, 3.75, 14.9, .4, .3, .3, '#2f7a3c'); });
    const sign = new THREE.Mesh(new THREE.PlaneGeometry(5.4 * D, 1.2 * D), signMat('COCKTAIL BAR')); sign.position.set(bxx, 5 * D, dz(15.3)); sign.rotation.x = -.25; sign.userData.nc = 1; grp.add(sign);
    { const [x, z] = C.pos(-16.9, -5.5); flames(grp, x, .15, z, .8); const [cx, cz] = C.pos(-20, -16.5); smokePuffs(grp, cx, 7.2, cz, 0xffffff, 3, .7); }
    lights(grp, C, bulb => { const b = (x, y, z, s = .24) => bulb(dx(x), y * D, dz(z), s * D), string = (a, c, n, sag = .35) => { for (let i = 0; i <= n; i++) { const t = i / n; b(a[0] + (c[0] - a[0]) * t, a[1] + (c[1] - a[1]) * t - Math.abs(Math.sin(t * PI * 3)) * sag, a[2] + (c[2] - a[2]) * t); } };
      for (const [x, z, y = 0] of [...TREES, ...TOPTREES.map(t => [...t, YM + .3])]) for (const [w, h] of [[2.6, .9], [2, 1.6], [1.4, 2.3]]) for (let k = 0; k < 5; k++) { const a = k * 1.26 + h * 2, q = w / 2 + .08, m = v => Math.max(-q, Math.min(q, v * q * 1.4)); b(x + m(Math.cos(a)), y + h + .2, z + m(Math.sin(a)), .22); }
      string([-8, 1.5, -20.8], [24, 1.5, -20.8], 60); string([-28.8, 2.8, 5.65], [-21.6, 2.8, 5.65], 18); string([23.9, YM - .2, -14], [23.9, YM - .2, 7.8], 50); string([-21, 3, -19.8], [-21, 2.6, -9.2], 20); string([-20.8, 4.35, -10.2], [-11, 4.35, -10.2], 16, .1);
      string([11, 2.25, -5.9], [15, 2.25, -5.9], 10, .25); for (const x of [10.9, 15.1]) string([x, 2, -11.2], [x, 2, -6.2], 10, .15); for (const z of [-1.6, .4]) string([24, YM, z], [18, 2.3, z], 16, .2); string([-9.4, 3.15, 7.95], [-3.8, 3.15, 7.95], 14, .2); string([-25.2, 3.9, 15.3], [-16.8, 3.9, 15.3], 22); });
    crownFade(); }
  const signs = {}; function signMat(txt) { if (signs[txt]) return signs[txt]; const c = document.createElement('canvas'); c.width = 256; c.height = 56; const k = c.getContext('2d'); k.fillStyle = '#6b4a2a'; k.fillRect(0, 0, 256, 56); k.strokeStyle = '#3a2415'; k.lineWidth = 6; k.strokeRect(3, 3, 250, 50); k.font = "32px 'Lilita One',system-ui,sans-serif"; k.textAlign = 'center'; k.textBaseline = 'middle'; k.fillStyle = '#f4e6c8'; k.fillText(txt, 128, 30);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return signs[txt] = new THREE.MeshStandardMaterial({ map: t, roughness: .9 }); }

  // ---- carrelli: 1 e 2 girano sull'anello, 3 scende dalla montagna alla miniera. Si sale andandoci contro, si scende con lo scatto ----
  const path = q => { const L = [0]; for (let i = 1; i < q.length; i++) L.push(L[i - 1] + Math.hypot(q[i][0] - q[i - 1][0], q[i][1] - q[i - 1][1], q[i][2] - q[i - 1][2])); return { q, L, len: L[L.length - 1] }; };
  const RING = path(LOOP.map(([x, z]) => [dx(x), .04, dz(z)])), DOWN = path([...RAMP.map(([x, z, y]) => [dx(x), (y + .2) * D, dz(z)]), [dx(13), -.4, dz(-7)], [dx(13), -2.1, dz(-10.4)]]);
  const along = (T, s, o = {}) => { let i = 1; while (i < T.L.length - 1 && T.L[i] < s) i++; const a = T.q[i - 1], b = T.q[i], u = (s - T.L[i - 1]) / (T.L[i] - T.L[i - 1] || 1), ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2]; return Object.assign(o, { x: a[0] + ux * u, y: a[1] + uy * u, z: a[2] + uz * u, a: Math.atan2(ux, uz), p: -Math.atan2(uy, Math.hypot(ux, uz)) }); };
  const START = 1, STOP = DOWN.L[RAMP.length - 1] - .6, V = { empty: 4.2, ridden: 8.6 };   // START: dove aspetta il carrello in cima; STOP: davanti alla miniera, dove chi e' sopra scende
  const K = { d: [0, 0], v: [0, 0], k: START, vk: 0, wait: 0, m: [], at: [{}, {}, {}] };   // d: strada fatta sull'anello · k: strada fatta sulla rampa · wait: secondi prima che torni in cima
  const cartMesh = () => { const g = new THREE.Group(), add = (w, h, d, c, x, y, z) => bx(g, c, w * D, h * D, d * D, x * D, y * D, z * D, .7); add(1.5, .16, 2, 0x4a4f58, 0, .35, 0); for (const k of [-.7, .7]) { add(.14, .8, 2, 0x8a2f28, k, .8, 0); for (const z of [-.65, .65]) add(.18, .44, .44, 0x222428, k, .22, z); add(.2, .12, 2.1, 0xd9a82a, k, 1.24, 0); } for (const z of [-.93, .93]) add(1.5, .8, .14, 0xa53a30, 0, .8, z); shadowize(g); mergeStatic(g, true); g.rotation.order = 'YXZ'; g.userData.gy = 0; return g; };   // gy: quota aggiunta al momento del disegno (vedi renderScene)
  function cartsClear() { for (const m of K.m) scene.remove(m); for (const p of G.players) leave(p); }
  function cartsReset() { Object.assign(K, { d: [0, RING.len / 2], v: [V.empty, V.empty], k: START, vk: 0, wait: 0 }); for (const p of G.players) leave(p); cartsMove(0); }
  function leave(p) { if (p.cart) { p.cart = 0; p.cartT = .8; } p.mesh.userData.gy = p.bar.userData.gy = undefined; }
  // chi e' sul carrello salta giu' nella direzione della levetta (o dove guarda)
  function hop(p, ix, iz) { const a = Math.hypot(ix, iz) > .25 ? Math.atan2(ix, iz) : p.angle; leave(p); [p.x, p.z] = G.bossFree(p.x + Math.sin(a) * 1.3, p.z + Math.cos(a) * 1.3, p.rad); p.angle = a; G.ringAdd(p.x, p.z, .9, 0x80d8ff); G.SFX.play('whoosh'); }
  function cartsMove(dt) { const on = i => G.players.some(p => p.active && p.cart === i);
    for (let i = 0; i < 2; i++) K.v[i] += ((on(i + 1) ? V.ridden : V.empty) - K.v[i]) * Math.min(1, dt * 3);
    for (let i = 0; i < 2; i++) if ((K.d[1 - i] - K.d[i] + RING.len) % RING.len < 2.4) K.v[1 - i] = Math.max(K.v[1 - i], K.v[i]);   // chi raggiunge l'altro lo spinge avanti
    for (let i = 0; i < 2; i++) K.d[i] = (K.d[i] + K.v[i] * dt) % RING.len;
    if (K.wait > 0) { K.wait -= dt; if (K.wait <= 0) Object.assign(K, { k: START, vk: 0, wait: 0 }); } else if (K.vk > 0) { K.vk = Math.min(10.5, K.vk + dt * 5); K.k += K.vk * dt; if (K.k >= DOWN.len) { K.k = DOWN.len; K.vk = 0; K.wait = 2.5; } }
    if (!K.m.length) K.m = [0, 1, 2].map(cartMesh);
    K.m.forEach((m, i) => { if (!m.parent) scene.add(m); const c = i < 2 ? along(RING, K.d[i], K.at[i]) : along(DOWN, K.k, K.at[2]); m.position.set(c.x, c.y, c.z); m.rotation.set(c.p, c.a, 0); m.visible = !(i === 2 && K.wait > 0); });
    for (const p of G.players) if (p.active && p.cart) { const c = K.at[p.cart - 1]; p.x = c.x; p.z = c.z; p.vx = p.vz = 0; p.mesh.userData.gy = p.bar.userData.gy = c.y + .32; p.sync(); } }
  function cartsUpdate(dt) { cartsMove(dt);
    for (const p of G.players) { if (!p.active) continue; if (p.cartT > 0) p.cartT -= dt;
      if (p.cart) { if (p.dead) leave(p); else if (p.spGhost || p.spRoot || p.spAuto || (p.cart === 3 && K.k >= STOP)) hop(p, p.cart === 3 ? -1 : 0, p.cart === 3 ? 1 : 0); continue; }
      if (p.dead || p.spGhost || p.spLift > 0) continue;
      for (let i = 0; i < 3; i++) { const c = K.at[i], ux = c.x - p.x, uz = c.z - p.z, d = Math.hypot(ux, uz); if (d > 1.05 || Math.abs(biancoY(p.x, p.z) - c.y) > .9 || (i === 2 && K.wait > 0)) continue;
        const free = !(p.cartT > 0) && !G.players.some(q => q.active && q.cart === i + 1) && (i < 2 || !K.vk);
        if (free && p.vx * ux + p.vz * uz > .6 * d) { p.cart = i + 1; p.dashT = 0; if (i === 2) K.vk = 1.5; G.SFX.play('pickup'); G.popText(c.x, c.y + 2.6, c.z, 'SCATTO: SCENDI', '#ffd54f', .7); break; }
        if (d < .85) { const s = Math.sign(ux * Math.cos(c.a) - uz * Math.sin(c.a)) || 1; [p.x, p.z] = G.slideMove(p.x, p.z, -s * Math.cos(c.a) * dt * 6, s * Math.sin(c.a) * dt * 6, p.rad); p.sync(); } } } }   // il carrello sposta di lato chi sta sui binari
  const carts = { reset: cartsReset, clear: cartsClear, update: cartsUpdate, frame: cartsMove, hop, seat: (p, n) => { if (n) p.cart = n; else leave(p); }, snap: () => [...K.d, K.k, K.vk, K.wait].map(v => Math.round(v * 100) / 100),
    apply([a, b, k, vk, wait]) { [a, b].forEach((d, i) => { const e = ((d - K.d[i]) % RING.len + RING.len * 1.5) % RING.len - RING.len / 2; K.d[i] = (K.d[i] + (Math.abs(e) > 2 ? e : e * .25) + RING.len) % RING.len; }); K.k = Math.abs(k - K.k) > 2 ? k : K.k + (k - K.k) * .25; K.vk = vk; K.wait = wait; }, state: K };

  const bianconatale = { name: 'BIANCO NATALE', big: 1, size: [DW, DH], hook: 'carrelli', gy: biancoY,
    desc: "Un villaggio sotto la neve coi binari della miniera. Vai contro un carrello per salirci e usa lo scatto per scendere: due girano ad anello, il terzo parte dalla montagna. In cima si arriva dalle due scale.",
    data: biancoData, scenery: biancoScenery, spawns: [[3.5, 12.5], [36.5, 27.5], [24.5, 5.5], [14.5, 11.5], [42.5, 18.5], [21.5, 24.5], [35.5, 9.5], [11.5, 20.5]], teams: [[0, 2], [1, 3]],
    wall: () => null, light: { bg: 0xaebdca, sky: 0xd4e4ff, gnd: 0x7f93b8, hi: .7, sun: 0xfff4e6, si: .95, pos: [20, 26, 9], fi: .3, rough: .95 }, thumbWall: '#6b7380' };

  // ================= NEVE A GO GO (Sopravvivenza) =================
  const NW = 58, NH = 45, NP = .6, NS = .5, N = space(NW / 2, NH / 2, NP, NS);
  const HA = -.6, HOUSES = [[-13, -19, 8, 6.5, { gm: 1 }], [13, -19, 8, 6.5, {}], [-27, 6, 11, 7, { big: 1 }], [-11, 22, 8, 6.5, { gm: 1 }], [13, 22, 8, 6.5, {}]];   // casette di panpepato
  const SXc = -30.5, SZc = -24.5, SW = 16.5, SD = 11, SA = .785, CFx = 27, CFz = 1, CW = 9.2, CD = 9.2, CH = 8.2, CFA = -.7, TX = 0, TZ = 2, ARCS = [[-39, 30], [39, 31]];   // casa di Babbo Natale, coffee shop, piazza, archi
  const MINE = fn => N.at(47.6, -36.6, fn), near = (x, z, fn) => x > 28 && z < -6 ? MINE(fn) : N.at(x, z, fn);   // la miniera sta attaccata all'angolo in alto a destra
  const snap = L => L.map(([x, z]) => { const [a, b] = N.far(x, z); return [(Math.floor(a) + .5 - NW / 2) / NP, (Math.floor(b) + .5 - NH / 2) / NP]; });   // al centro della casella che occupano
  const PINI = snap([[-44, -31], [-41, -33], [-14, -31], [-6, -33], [1, -31], [8, -33], [15, -31], [26, -26], [-44, -17], [-44, -6], [-42, 12], [-44, 30], [-24, 31], [-17, 32], [-6, 31], [17, 30], [24, 32], [31, 31], [28, 27], [44, -3], [44, 6], [44, 14], [41, 22], [44, 30], [-19, -2], [-18, 2.5], [-31, 17], [-34, 14], [3, -27], [-3, -28]]);
  const GOMME = snap([[-19, -24], [-11, -27], [2, -28], [5, -27.5], [15, -27], [23, -25], [-7, -14], [6, -12], [-17, -5], [-30, -1], [-19, 12], [-34, 19], [-40, 17], [-22, 25], [-16, 28], [8, 26], [22, 27], [25, 22], [33, 15], [37, 8], [19, -8], [17, -3], [10, 10], [-9, 10], [26, 10], [3, 30]]);
  const neveData = () => { const g = Array.from({ length: NH }, () => Array(NW).fill('SN')), fill = (i0, j0, i1, j1, v = null) => { for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) g[j][i] = v; }, rect = (x0, z0, x1, z1, v) => N.cover(g, (x0 + x1) / 2, (z0 + z1) / 2, x1 - x0, z1 - z0, 0, v);
    fill(0, 0, NW - 1, 2); fill(0, 0, 1, NH - 1); fill(NW - 2, 0, NW - 1, NH - 1); fill(0, NH - 1, NW - 1, NH - 1);
    HOUSES.forEach(([x, z, w, d, o]) => N.frame(x, z, HA, () => { N.cover(g, x, z, w + .6, d + .6); if (o.big) N.cover(g, x - w * .12, z + d / 2 + 1.1, 4.6, 2.2); }));
    N.frame(SXc, SZc, SA, () => N.cover(g, SXc, SZc, SW + .6, SD + .6)); N.frame(CFx, CFz, CFA, () => N.cover(g, CFx, CFz, CW + .4, CD + .4)); N.at(-38.5, -11, () => N.cover(g, -38.5, -11, 5, 2.2));
    MINE(() => { rect(28.6, -36.6, 36.5, -21); rect(41.5, -36.6, 47.6, -21); rect(36.5, -36.6, 41.5, -26); rect(18, -36.6, 28.6, -32); rect(30.2, -21.2, 33, -12.5); rect(33.1, -10.1, 34.9, -6.7); rect(35.2, -19.8, 38, -18.1); for (const [x, z, w, d] of [[35.6, -16.6, 3.4, 2.6], [36.6, -11.4, 2.6, 2.6], [41.8, -15, 2.6, 1.8], [44.2, -9.2, 3.4, 2.6]]) N.cover(g, x, z, w, d, 0, 'X');
      N.frame(39, -21, -.5, () => [-15.4, -12.2].forEach(z => N.cover(g, 39, z, 1.9, 2.2))); });
    for (const [x, z] of ARCS) N.at(x, z, () => { for (const s of [-1, 1]) N.cover(g, x + s * 2.4, z, 1.6, 1.6, 0, null, .3); });
    for (const [x, z] of [...PINI, ...GOMME]) { const [a, b] = N.far(x, z); g[Math.floor(b)][Math.floor(a)] = null; }
    return { grid: g, furn: [], decor: [], door: new Set(), ch: () => '#', xc: '#3a3d45', paintX() {}, post: nevePost, thumb: true, liscio: 1 }; };
  function nevePost(g_, px) { groundPen(g_, px, NW / 2, NH / 2, NP, 8, () => { const g = g_, PM = 8, rnd = seeded(31), X = x => x * PM, Z = X, lw = (cx, cz, a, ox, oz) => [cx + ox * Math.cos(a) + oz * Math.sin(a), cz - ox * Math.sin(a) + oz * Math.cos(a)];
    const R = (x0, z0, x1, z1, c) => { g.fillStyle = c; g.fillRect(X(x0), Z(z0), (x1 - x0) * PM, (z1 - z0) * PM); }, nz = (x0, z0, x1, z1, cols, n) => { for (let i = 0; i < n; i++) { g.fillStyle = cols[(rnd() * cols.length) | 0]; g.fillRect(X(x0 + rnd() * (x1 - x0)), Z(z0 + rnd() * (z1 - z0)), 2, 2); } };
    const disc = (x, z, r, c) => { g.fillStyle = c; g.beginPath(); g.arc(X(x), Z(z), r * PM, 0, 7); g.fill(); }, padRot = (cx, cz, w, d, a, c, ox = 0, oz = 0) => { const q = lw(cx, cz, a, ox, oz); g.save(); g.translate(X(q[0]), Z(q[1])); g.rotate(-a); g.fillStyle = c; g.fillRect(-w / 2 * PM, -d / 2 * PM, w * PM, d * PM); g.restore(); };
    // neve
    R(-49,-38,49,38,'#d6e3f3');nz(-48,-37,48,37,['#cadaee','#e6effa','#c2d3ea','#eef5fc'],9000);
    for(let i=0;i<50;i++)disc(-46+rnd()*92,-35+rnd()*70,1.5+rnd()*3,'rgba(190,210,230,.18)');
    // zona della miniera: neve con un po' di detriti grigi
    R(28,-25,47.5,-13,'#dce6f2');nz(28,-25,47.5,-13,['#fafcfe','#e6edf3','#dde5ec'],1200);nz(32,-25,46,-16,['#b9bfc6','#9aa0a7'],220);
    // cortile di Babbo Natale (neve piu' liscia, erba secca)
    R(-22,-32.5,-5,-18.5,'#e2ebf6');nz(-22,-32.5,-5,-18.5,['#c9c7a6','#d9d6b8'],160);
    // sentieri: anello di neve battuta + collegamenti agli archi, alla miniera e a Babbo Natale
    const trk=(pts,w)=>{g.lineCap='round';g.lineJoin='round';[['#a9bfdc',w],['#eaf2fc',w-1]].forEach(([c,ww])=>{g.strokeStyle=c;g.lineWidth=ww*PM;g.beginPath();pts.forEach(([x,z],i)=>i?g.lineTo(X(x),Z(z)):g.moveTo(X(x),Z(z)));g.stroke()})};
    {g.strokeStyle='#a9bfdc';g.lineWidth=6.4*PM;g.beginPath();g.ellipse(X(0),Z(2),31*PM,22*PM,0,0,7);g.stroke();g.strokeStyle='#eaf2fc';g.lineWidth=5*PM;g.stroke();
    g.strokeStyle='#e3ebf2';g.lineWidth=2;for(let k=-1;k<=1;k+=2){g.beginPath();g.ellipse(X(0),Z(2),(31+k*1.2)*PM,(22+k*1.2)*PM,0,0,7);g.stroke()}
    g.strokeStyle='rgba(200,214,228,.7)';g.lineWidth=1.5;for(const k of[-2,2]){g.beginPath();g.ellipse(X(0),Z(2),(31+k)*PM,(22+k*.8)*PM,0,0,7);g.stroke()}}
    trk([[-28,17],[-39,29]],5);trk([[28,17],[39,30]],5);trk([[29,-14],[40,-21],[41.2,-25]],5);trk([[-26,-17],[-27,-22]],4);
    // piazza centrale
    disc(TX,TZ,11.3,'#b9cbe2');disc(TX,TZ,10.5,'#dfeaf8');disc(TX,TZ,8.2,'#ebf3fc');
    g.setLineDash([6,8]);g.lineWidth=3;g.strokeStyle='rgba(120,150,180,.55)';g.beginPath();g.arc(X(TX),Z(TZ),9.4*PM,0,7);g.stroke();g.setLineDash([]);
    {g.save();g.translate(X(TX-.8),Z(TZ+1.6));g.scale(1,.55);g.fillStyle='rgba(120,150,185,.30)';g.beginPath();g.arc(0,0,6.2*PM,0,7);g.fill();g.restore()}   // ombra morbida sotto il pupazzo
    // basi pulite sotto le casette (ruotate come le case)
    HOUSES.forEach(([cx,cz,w,d])=>{padRot(cx,cz,w+5.4,d+5.6,HA,'#c4d4e8',.4,.8);padRot(cx,cz,w+4.6,d+4.8,HA,'#fbfdff',.4,.8)});
    padRot(CFx,CFz,CW+5.4,CD+9,CFA,'#c4d4e8',.6,1.8);padRot(CFx,CFz,CW+4.6,CD+8.2,CFA,'#fbfdff',.6,1.8);
    padRot(SXc,SZc,SW+5.2,SD+6.5,SA,'#c4d4e8',0,1);padRot(SXc,SZc,SW+4.2,SD+5.5,SA,'#e6eff9',0,1);
    // archi: alone caldo
    ARCS.forEach(([x,z])=>{disc(x,z+1.5,4.4,'rgba(255,230,160,.45)');disc(x,z+1.5,2.6,'rgba(255,244,205,.7)')});
    // ---------- strade: anello attorno al pupazzo + collegamento tra le case ----------
    {const door=(cx,cz,a,ox,oz)=>{const q=lw(0,0,a,ox,oz);return[cx+q[0]*NS/NP,cz+q[1]*NS/NP]};
    const H=HOUSES.map(([cx,cz,w])=>door(cx,cz,HA,w/2+3,1.5)),S=door(SXc,SZc,SA,2,SD/2+4),C=door(CFx,CFz,CFA,0,CD/2+5);
    const ring=[];for(let i=0;i<=48;i++){const a=i/48*Math.PI*2;ring.push([TX+13.8*Math.cos(a),TZ+13.8*Math.sin(a)])}
    const spokes=[S,H[0],H[1],C,H[4],H[3],H[2]].map(p=>{const a=Math.atan2(p[1]-TZ,p[0]-TX);return[[TX+13.8*Math.cos(a),TZ+13.8*Math.sin(a)],p]});
    const all=[ring,...spokes];
    for(const[c,w]of[['#7f93ab',4],['#b9a58c',3.1],['#cbbba4',1.8]]){g.strokeStyle=c;g.lineWidth=w*PM;g.lineCap=g.lineJoin='round';
    for(const P of all){g.beginPath();P.forEach(([x,z],i)=>i?g.lineTo(X(x),Z(z)):g.moveTo(X(x),Z(z)));g.stroke()}}
    for(const P of all)for(let i=1;i<P.length;i++){const[a,b]=[P[i-1],P[i]],n=Math.ceil(Math.hypot(b[0]-a[0],b[1]-a[1])*2.5);
    for(let k=0;k<n;k++){const u=k/n;g.fillStyle=rnd()<.5?'#9c8a74':'#e8ded0';g.fillRect(X(a[0]+(b[0]-a[0])*u+(rnd()-.5)*2.4),Z(a[1]+(b[1]-a[1])*u+(rnd()-.5)*2.4),3,3)}}}
  }); }
  function neveScenery(grp, data) { const { vx, frame, at, raw, far } = N, rnd = seeded(31), pick = a => a[(rnd() * a.length) | 0], IC = '#fbfbf8', CND = ['#e8403f', '#4cc64a', '#f2c42a', '#ff7ab0', '#3f8ae0'], RC = ['#7a7f86', '#6a6f76', '#8a8f96', '#9a9fa6'], RK = ['#4f545c', '#5a5f67', '#666b73', '#444850', '#70757c'];
    snowAround(grp, NW, NH, 0xd6e3f3);
    // roccia del bordo (misure in spazio della mappa) e massi sparsi
    const rockBox = (x0, z0, x1, z1, h, c) => { const [a, b] = far(x0, z0), [e, f] = far(x1, z1); raw((a + e) / 2, h * NS / 2, (b + f) / 2, e - a, h * NS, f - b, c); raw((a + e) / 2, (h + .14) * NS, (b + f) / 2, e - a, .3 * NS, (f - b) * .97, '#f4f8fb'); };
    const lumps = (x0, z0, x1, z1, n, hmin, hmax) => { for (let i = 0; i < n; i++) { const w = 1.4 + rnd() * 1.4, d = 1.4 + rnd() * 1.2, x = x0 + rnd() * (x1 - x0), z = z0 + rnd() * (z1 - z0), h = hmin + rnd() * (hmax - hmin); at(x, z, () => { vx(x, h / 2, z, w, h, d, pick(RC), rnd() * 3); vx(x, h + .1, z, w * .9, .25, d * .9, '#f4f8fb', rnd() * 3); }); } };
    function cliff(x0,z0,x1,z1,h){const w=x1-x0,d=z1-z0;vx((x0+x1)/2,h/2,(z0+z1)/2,w,h,d,pick(RK));
    for(let x=x0;x<x1-.6;x+=1.25){const cw=1.1+rnd()*.5,ch=h*(.5+rnd()*.5),po=.35+rnd()*.7;vx(x+cw/2,ch/2,z1+po/2-.2,cw,ch,po,pick(RK))}   // colonne frontali irregolari
    vx((x0+x1)/2,h+.14,(z0+z1)/2,w*.97,.3,d*.97,'#f4f8fb');
    for(let i=0,n=Math.ceil(w*d/14);i<n;i++)vx(x0+.8+rnd()*(w-1.6),h+.4,z0+.8+rnd()*(d-1.6),1+rnd()*1.4,.5+rnd()*.3,1+rnd()*1.3,'#f4f8fb');   // neve a chiazze
    }
    function boulder(x,y,z,s){for(let i=0;i<3;i++){const w=s-i*.75;vx(x,y+i*.95+.45,z,w,.9,w*.9,pick(RK),i*.3);vx(x,y+i*.95+.97,z,w*.9,.18,w*.8,'#f4f8fb',i*.3)}}
    function fence(x0,z0,x1,z1){const ax=Math.abs(x1-x0)>Math.abs(z1-z0),len=ax?Math.abs(x1-x0):Math.abs(z1-z0),n=Math.max(1,Math.round(len/1.8)),st=len/n;
    for(let i=0;i<=n;i++){const x=ax?Math.min(x0,x1)+i*st:x0,z=ax?z0:Math.min(z0,z1)+i*st;vx(x,.6,z,.28,1.2,.28,'#6b4a2a');vx(x,1.25,z,.34,.14,.34,'#f4f8fb')}
    const cx=(x0+x1)/2,cz=(z0+z1)/2;for(const y of[.5,.95]){if(ax)vx(cx,y,cz,len,.14,.1,'#7a5632');else vx(cx,y,cz,.1,.14,len,'#7a5632')}}
    function shrub(x,z){vx(x,.4,z,.95,.8,.95,'#2f7a3c');vx(x+.4,.35,z-.25,.65,.65,.65,'#3b8a48');vx(x-.3,.62,z+.2,.6,.6,.6,'#3b8a48');for(let i=0;i<4;i++)vx(x+(rnd()-.5)*1.1,.75+rnd()*.4,z+(rnd()-.5)*1.1,.18,.18,.18,'#fbfdff')}
    function stone(x,z,w,d,r){vx(x,.1,z,w,.2,d,pick(['#8a8d92','#9a9ea4','#7d8187']),r)}
    function ginMan(x,z){const c='#c4833c';vx(x,.85,z,.75,.9,.35,c);vx(x,1.55,z,.6,.55,.35,c);for(const s of[-1,1]){vx(x+s*.55,1.0,z,.5,.22,.3,c);vx(x+s*.22,.28,z,.26,.55,.3,c)}vx(x,1.0,z+.2,.14,.14,.1,IC);vx(x,.7,z+.2,.14,.14,.1,IC);vx(x-.12,1.6,z+.2,.1,.1,.1,'#2a1a14');vx(x+.12,1.6,z+.2,.1,.1,.1,'#2a1a14')}
    function citrus(x,z,col,ry){const rind={'#f2e24a':'#cdb92a','#f08a1c':'#c9620e','#8ad44a':'#4f9a26'}[col],pith='#fff6dc',st=.34,c=Math.cos(ry),sn=Math.sin(ry);
    for(let gx=-1.7;gx<=1.71;gx+=st)for(let gz=0;gz<=1.71;gz+=st){const r=Math.hypot(gx,gz);if(r>1.72)continue;const an=Math.atan2(gz,gx),line=Math.abs(((an*5/Math.PI)%1)-.5)>.44;
    vx(x+gx*c+gz*sn,.2,z-gx*sn+gz*c,st+.02,.4,st+.02,(r>1.38||gz<.01)?rind:(r>1.2||line||r<.3)?pith:col,ry)}}
    // pupazzi di neve piccoli: cappello a cilindro, sciarpa, braccia di legno
    function snowman(x,z,k=1.4,y0=0){const v=(dx,y,dz,w,h,d,c,rx=0,rz=0)=>vx(x+dx*k,y*k+y0,z+dz*k,w*k,h*k,d*k,c,0,rx,rz);
    v(0,.55,0,1.6,1.1,1.6,'#fff');v(0,1.5,0,1.2,.9,1.2,'#fff');v(0,2.3,0,.9,.8,.9,'#fff');v(0,2.85,0,1.3,.12,1.3,'#111');v(0,3.25,0,.8,.7,.8,'#111');v(0,2.3,.6,.15,.15,.4,'#f08a1c');v(0,1.95,0,1.3,.25,1.3,'#d6282e');v(.5,1.6,.55,.25,.7,.12,'#d6282e');v(-.95,1.6,0,.9,.1,.1,'#5a3a1a',0,.4);v(.95,1.6,0,.9,.1,.1,'#5a3a1a',0,-.4);v(-.2,2.45,.46,.12,.12,.1,'#111');v(.2,2.45,.46,.12,.12,.1,'#111')}
    function roofZ(cx,cz,len,halfw,hw,rise,cols,sw){const ang=Math.atan2(rise,halfw),L=Math.hypot(halfw,rise)+.3,nk=Math.ceil(len/sw),w=len/nk;for(const s of[-1,1])for(let k=0;k<nk;k++)vx(cx+s*halfw/2,hw+rise/2+.05,cz-len/2+(k+.5)*w,L,.35,w,cols[k%cols.length],0,0,-s*ang)}
    function roofTiles(cx,cz,len,halfd,hw,rise,rows,cw,colFn){const ang=Math.atan2(rise,halfd),L=Math.hypot(halfd,rise),nk=Math.ceil(len/cw),w=len/nk,rl=L/rows;
    for(const s of[-1,1])for(let r=0;r<rows;r++){const f=(r+.5)/rows;for(let k=0;k<nk;k++){const col=colFn(r/rows,k/nk,s,r,k),wh=col===IC;vx(cx-len/2+(k+.5)*w,hw+rise*(1-f)+(wh?.13:.05),cz+s*halfd*f,w+.02,wh?.5:.35,rl+.14,col,0,s*ang)}}}
    function icingX(cx,cz,len,halfd,hw,rise){const ang=Math.atan2(rise,halfd);vx(cx,hw+rise+.28,cz,len+.2,.3,.8,IC);for(const s of[-1,1]){const f=.93;vx(cx,hw+rise*(1-f)+.22,cz+s*halfd*f,len+.3,.3,.75,IC,0,s*ang)}}
    function cane(x,z){for(let i=0;i<7;i++)vx(x,.31+i*.62,z,.5,.62,.5,i%2?'#f6f6f2':'#d6282e');vx(x+.4,4.55,z,1.0,.5,.5,'#d6282e');vx(x+.8,4.1,z,.5,.62,.5,'#f6f6f2')}
    function ginger(cx,cz,w,d,o){frame(cx,cz,HA,()=>{
    const hw=3.2,rise=2.7,len=w+1.1,halfd=d/2+.55,zf=cz+d/2,xe=cx+w/2,GB='#b87a35',GD='#8a5a28',ang=Math.atan2(rise,halfd),L=Math.hypot(halfd,rise);
    vx(cx,hw/2,cz,w,hw,d,GB);vx(cx,.3,cz,w+.3,.6,d+.3,GD);vx(cx,1.0,zf+.01,w,.12,.05,'#c88a42');
    // gronda con gocce di glassa
    for(let x=cx-len/2+.3;x<cx+len/2-.2;x+=.55){const dr=.3+rnd()*.55;vx(x,hw-dr/2+.12,zf+.5,.38,dr,.3,IC)}
    for(let z=cz-halfd+.4;z<cz+halfd-.2;z+=.55){const dr=.25+rnd()*.4;vx(xe+.5,hw-dr/2+.12,z,.3,dr,.38,IC)}
    // tetto: righe di biscotto con filari di glassa e caramelle
    roofTiles(cx,cz,len,halfd,hw,rise,3,len,(fr,fk,s,r)=>r%2?'#b87a35':'#c4833c');
    for(const s of[-1,1]){for(const f of[.34,.67])vx(cx,hw+rise*(1-f)+.3,cz+s*halfd*f,len-.2,.2,.3,IC,0,s*ang);
    for(const [f,off] of[[.17,0],[.5,.5],[.83,0]])for(let x=cx-len/2+.7+off;x<cx+len/2-.5;x+=1.0)vx(x,hw+rise*(1-f)+.34,cz+s*halfd*f,.38,.38,.38,pick(CND),rnd())}
    icingX(cx,cz,len,halfd,hw,rise);
    for(const s of[-1,1])vx(cx+s*len/2,hw+rise/2+.14,cz-halfd/2*0,.5,.3,L*2*.5,IC,0,0,0);   // listello del timpano (placeholder sottile, coperto dal tetto)
    for(let x=cx-len/2+.5,i=0;x<cx+len/2;x+=.9,i++)vx(x,hw+rise+.6,cz,.44,.44,.44,CND[i%5]);
    // camino con cappello di neve
    vx(cx+w*.24,hw+rise+.4,cz-.7,1.1,2.4,1.1,'#8a4a38');vx(cx+w*.24,hw+rise+1.65,cz-.7,1.55,.4,1.55,IC);vx(cx+w*.24,hw+rise+1.88,cz-.7,.7,.1,.7,'#2a1a14');
    // timpani (pareti a gradini)
    for(const s of[-1,1])for(let i=0;i<3;i++)vx(cx+s*(w/2-.2),hw+.45+i*.9,cz,.4,.9,d-.3-i*d*.3,GB);
    for(const s of[-1,1])vx(cx+s*(len/2-.02),hw+rise/2,cz,.3,.34,d+.6,IC,0,0,0);
    // porta sul timpano a sud-est con cornice bianca
    vx(xe+.04,1.2,cz,.14,2.4,1.3,'#6b3f1e');vx(xe+.12,1.2,cz-.25,.06,2.3,.08,'#4d2c14');vx(xe+.12,1.2,cz+.25,.06,2.3,.08,'#4d2c14');
    for(const s of[-1,1])vx(xe+.12,1.3,cz+s*.85,.16,2.6,.3,IC);vx(xe+.12,2.7,cz,.18,.36,2.0,IC);vx(xe+.14,3.0,cz,.16,.3,1.1,IC);
    vx(xe+.18,1.1,cz-.35,.1,.22,.22,'#e8403f');vx(xe+.18,1.1,cz+.35,.1,.22,.22,'#e8403f');
    for(const s of[-1,1]){const zz=cz+s*2.1;vx(xe+.05,1.9,zz,.12,1.5,1.25,IC);vx(xe+.1,1.9,zz,.12,1.1,.88,'#ffd870');vx(xe+.14,1.9,zz,.1,1.1,.1,IC);vx(xe+.14,1.9,zz,.1,.1,.88,IC);vx(xe+.22,1.1,zz,.4,.15,1.4,IC)}
    // corona sul timpano
    for(let k=0;k<8;k++){const a=k*Math.PI/4;vx(xe+.14,hw+.95+Math.sin(a)*.62,cz+Math.cos(a)*.62,.14,.3,.3,k%2?'#ff7ab0':IC)}vx(xe+.14,hw+.3,cz,.14,.34,.5,'#d6282e');
    // finestre sulla facciata a sud-ovest
    for(const s of[-1,1]){const x=cx+s*w*.27;vx(x,1.9,zf+.05,1.75,1.55,.12,IC);vx(x,1.9,zf+.1,1.3,1.1,.12,'#ffd870');vx(x,1.9,zf+.14,.1,1.1,.1,IC);vx(x,1.9,zf+.14,1.3,.1,.1,IC);vx(x,1.05,zf+.28,1.95,.15,.45,IC)}
    // colonne di bastoncini di zucchero agli angoli
    for(const sx of[-1,1])for(let i=0;i<5;i++){vx(cx+sx*(w/2),.35+i*.65,zf,.42,.65,.42,i%2?IC:'#d6282e');vx(xe,.35+i*.65,cz-d/2,.4,.65,.4,i%2?IC:'#d6282e')}
    // lucine
    for(let x=cx-w/2+.3,i=0;x<cx+w/2;x+=.8,i++)vx(x,hw-.62+Math.sin(i*1.1)*.1,zf+.12,.2,.2,.1,i%2?'#ffd870':'#ffb347');
    for(let z=cz-d/2+.5,i=0;z<cz+d/2;z+=.8,i++)vx(xe+.12,hw-.62+Math.sin(i*1.1)*.1,z,.1,.2,.2,i%2?'#ffd870':'#ffb347');
    // passi di pietra, cespugli
    stone(xe+2.1,cz+.3,1.5,1.0,.1);stone(xe+3.5,cz-.5,1.3,.9,-.15);stone(xe+4.8,cz+.4,1.2,1.0,.2);vx(xe+.7,.12,cz,1.4,.24,1.8,'#8a8d92');
    shrub(xe+.8,cz+d/2+.9);shrub(cx-w/2-.5,zf+.6);
    if(o.gm)ginMan(xe+1.5,cz+d/2-.2);
    if(o.big){const gx=cx-w*.12,gz=zf+1.1;
    vx(gx,hw/2,gz,4.6,hw,2.2,GB);vx(gx,.3,gz,4.9,.6,2.5,GD);roofZ(gx,gz+.2,3.6,2.5,hw,2.3,['#c4833c'],3.6);
    for(let i=0;i<3;i++)vx(gx,hw+.45+i*.8,gz+1.05,4.4-i*1.45,.8,.4,GB);
    for(const s of[-1,1])vx(gx+s*1.25,hw+1.2,gz+1.3,.3,.3,2.4,IC,0,0,s*.0);
    vx(gx,1.25,gz+1.12,1.4,2.5,.12,'#6b3f1e');for(const s of[-1,1])for(let i=0;i<4;i++)vx(gx+s*1.1,.35+i*.65,gz+1.2,.36,.65,.36,i%2?IC:'#d6282e');
    for(let k=0;k<5;k++)vx(gx+(k-2)*.46,2.85+(2-Math.abs(k-2))*.26,gz+1.2,.42,.42,.42,k%2?IC:'#d6282e');
    for(const s of[-1,1]){vx(gx+s*1.9,1.9,gz+1.15,1.0,1.4,.1,IC);vx(gx+s*1.9,1.9,gz+1.2,.75,1.05,.1,'#ffd870')}
    for(let k=0;k<8;k++){const a=k*Math.PI/4;vx(gx+Math.cos(a)*.6,hw+.9+Math.sin(a)*.6,gz+1.3,.3,.3,.14,k%2?'#ff7ab0':IC)}
    for(let k=0;k<9;k++)vx(cx-w/2+.9+k*.95,hw-.55-Math.sin(k*.7)*.12,zf+.22,.4,.4,.1,CND[k%5],0,0,.8);   // bandierine di caramelle
    vx(cx+w*.2,hw+rise+.4,cz-.9,1.1,2.4,1.1,'#8a4a38');vx(cx+w*.2,hw+rise+1.65,cz-.9,1.55,.4,1.55,IC);
    }
    })}
    function arch(x,z){for(const s of[-1,1]){vx(x+s*2.4,2.6,z,1.5,5.2,1.5,'#9a9ea4');vx(x+s*2.4,5.35,z,1.7,.3,1.7,'#f4f8fb');vx(x+s*2.4,1.2,z+.78,1.2,.18,.1,'#868a90')}vx(x,5.6,z,6.4,1.2,1.5,'#a8acb2');vx(x,6.5,z,4.2,.8,1.3,'#9a9ea4');vx(x,7.1,z,2,.7,1.1,'#a8acb2');vx(x,7.55,z,1.8,.2,1,'#f4f8fb');
    vx(x-3.3,.3,z+1.4,1,.6,.9,'#8a8e94',.4);vx(x+3.6,.25,z-1,.8,.5,.8,'#8a8e94',.2);}
    function pine(x,z){vx(x,.6,z,.55,1.2,.55,'#6b4a2a');const gcl=pick(['#2a6234','#225430','#2f6e3b']);
    for(let t=0;t<6;t++){const s=2.75-t*.42,y=.9+t*.78;vx(x,y+.3,z,s,.6,s,gcl,.4);vx(x,y+.62,z,s-.5,.28,s-.5,'#f4f8fb',.4);if(t<5)vx(x,y+.05,z,s+.12,.14,s+.12,'#f4f8fb',.4)}
    vx(x,5.65,z,.6,.8,.6,'#f4f8fb',.4)}
    function gum(x,z,c){vx(x,.7,z,1.95,1.4,1.95,c);vx(x,1.6,z,1.45,.65,1.45,c);vx(x-.25,1.1,z+.99,.22,.22,.1,'#fff');vx(x+.4,.6,z+.99,.22,.22,.1,'#fff');vx(x+.99,1.1,z,.1,.22,.22,'#fff');vx(x-.99,.7,z-.2,.1,.22,.22,'#fff')}
    function deer(x,y,z,ry,k=1.4){const b='#7a5030',l='#5e3c22',a='#d8c8a0',c=Math.cos(ry),sn=Math.sin(ry),L=(p,q)=>[x+(p*c+q*sn)*k,z+(-p*sn+q*c)*k],d=(P,yo,w,h,dd,col,rx=0,rz=0)=>vx(P[0],y+yo*k,P[1],w*k,h*k,dd*k,col,ry,rx,rz);let p;
    d([x,z],1.15,1.8,.9,.8,b);for(const u of[-.7,.7])for(const v of[-.25,.25])d(L(u,v),.4,.2,.8,.2,l);
    d(L(1,0),1.8,.4,.9,.45,b);d(L(1.25,0),2.3,.7,.45,.42,b);d(L(1.6,0),2.25,.15,.2,.2,'#d6282e');
    for(const v of[-1,1]){d(L(1.1,v*.2),2.85,.12,.7,.12,a);d(L(1.25,v*.35),3.15,.12,.4,.12,a,0,v*.5)}
    d(L(-1,0),1.4,.3,.3,.3,'#f2f2f2')}
    const FENCES = [[-22, 33.5, -5, 33.5], [6.5, 33.5, 26, 33.5], [34, 23, 34, 30], [34, 30, 40, 30], [-36, 33, -27, 33]];
    N.box(grp, boxGeo, plain(), () => {
      rockBox(-47.6, -36.6, 28.6, -33.6, 3.4, '#6f747b'); lumps(-47, -33.6, 28, -32.4, 36, 1.2, 3.4); rockBox(-47.6, -33.6, -45.9, 36.6, 2.2, '#6f747b'); lumps(-46, -33, -45, 36, 32, .8, 2.5);
      rockBox(45.9, -13.2, 47.6, 36.6, 2.2, '#6f747b'); lumps(45, -13.2, 46, 36, 20, .8, 2.3); rockBox(-47.6, 35.2, 47.6, 37, 1, '#7d8288'); lumps(-46, 35.6, 46, 36.6, 44, .5, 1.5);
      // MINIERA
      MINE(() => { cliff(28.6, -36.6, 36.5, -21, 5.4); cliff(41.5, -36.6, 47.6, -21, 5.4); vx(39, 2.7, -31.4, 5, 5.4, 10.8, '#5d626a'); cliff(32, -36.6, 47.6, -29, 9.4); cliff(40, -36.6, 47.6, -32, 13); cliff(29, -36.6, 33, -31, 7.4); cliff(18, -36.6, 28.6, -32, 4.2);
        boulder(43.6, 13.1, -35.2, 3.4); boulder(46.2, 9.5, -30.6, 2.8); boulder(31.4, 7.5, -33.5, 2.6); boulder(23, 4.3, -34.4, 2.4); boulder(45.8, 5.5, -27, 2.6); boulder(34.5, 5.5, -26, 2.2);
        // sporgenza di roccia sopra l'ingresso
        vx(39,6.1,-25.1,6.8,1.5,8.4,'#4f545c');vx(39,6.95,-25.1,6.9,.3,8.5,'#f4f8fb');
        // portale in legno con travi oblique, neve e lanterne
        for(const s of[-1,1]){vx(39+s*2.6,2.55,-21.1,.7,5.1,.7,'#5b3d22');vx(39+s*2.6,2.55,-20.72,.22,5,.1,'#7a5430');vx(39+s*2.0,4.3,-21.1,.46,1.9,.46,'#6e4a2a',0,0,s*.75)}
        vx(39,5.15,-21.1,6.2,.7,.8,'#5b3d22');vx(39,5.58,-21.1,6.4,.24,.95,'#f4f8fb');
        for(const s of[-1,1])vx(39+s*2.1,2.3,-23.4,.55,4.6,.55,'#4c3320');vx(39,4.7,-23.4,4.8,.55,.6,'#4c3320');
        vx(39,2.6,-25.7,4.9,5.2,.4,'#0c0c10');vx(39,.05,-23.4,4.9,.1,4.6,'#2a2a2e');vx(39,2.5,-24.2,4.6,4.8,.15,'#14141a');
        for(const s of[-1,1]){vx(39+s*3.2,3.9,-20.55,.45,.62,.45,'#ffcf7a');vx(39+s*3.2,4.35,-20.55,.55,.14,.55,'#2a2a2e');vx(39+s*3.2,3.65,-20.55,.5,.1,.5,'#2a2a2e');}

        // rampa/trestle in legno a sinistra dell'ingresso
        {const x=31.6,z0=-12.5,z1=-21.2,y0=.3,y1=5.55,L=Math.hypot(z0-z1,y1-y0),a=Math.atan2(y1-y0,z0-z1),zm=(z0+z1)/2,ym=(y0+y1)/2;
        vx(x,ym,zm,2.5,.28,L,'#7b5a35',0,a);for(const s of[-1,1])vx(x+s*1.25,ym+.22,zm,.32,.4,L,'#5b3d22',0,a);
        for(let l=-L/2+.3;l<L/2;l+=.8)vx(x,ym-l*Math.sin(a)+.2,zm+l*Math.cos(a),2.8,.16,.42,'#5a3a22',0,a);
        for(const s of[-1,1])vx(x+s*.6,ym+.45,zm,.14,.16,L,'#8a8e94',0,a);
        for(const zz of[-14.6,-16.9,-19.1]){const yy=y0+(z0-zz)/(z0-z1)*(y1-y0);for(const s of[-1,1])vx(x+s*1.2,yy/2,zz,.5,yy,.5,'#5b3d22');vx(x,yy*.55,zz,2.9,.26,.32,'#6e4a2a');for(const s of[-1,1])vx(x+s*.6,yy*.5,zz,.28,yy*.9,.22,'#6e4a2a',0,0,s*.5)}}
        // binari: dentro la galleria dritti, fuori in diagonale verso sud-ovest, con due carrelli di carbone
        for(let z=-25;z<-21;z+=.8)vx(39,.08,z,2.4,.14,.38,'#5a3a22');for(const dx of[-.8,.8])vx(39+dx,.22,-23,.16,.18,4.2,'#8a8e94');
        frame(39,-21,-.5,()=>{for(let z=-21;z<-8;z+=.8)vx(39,.08,z,2.4,.14,.38,'#5a3a22');for(const dx of[-.8,.8])vx(39+dx,.22,-14.5,.16,.18,13,'#8a8e94');
        [-15.4,-12.2].forEach(z=>{vx(39,.82,z,1.9,.85,2.1,'#7d8187');vx(39,1.3,z,1.6,.4,1.8,'#14141a');vx(39,.55,z,1.95,.2,2.15,'#8a6438');for(const s of[-1,1]){vx(39+s*.95,.32,z-.7,.3,.3,.3,'#2a2a2e');vx(39+s*.95,.32,z+.7,.3,.3,.3,'#2a2a2e')}for(let i=0;i<5;i++)vx(39+(rnd()-.5)*1.1,1.6+rnd()*.15,z+(rnd()-.5)*1.2,.5,.4,.5,'#1e1e26',rnd()*3)})});
        function coalPile(x,z,nx,nz){for(let L=0;L<3&&nx-L>0&&nz-L>0;L++)for(let i=0;i<nx-L;i++)for(let j=0;j<nz-L;j++){const w=.8+rnd()*.25;vx(x+(i-(nx-L-1)/2)*.85+(rnd()-.5)*.14,w*.5+L*.78,z+(j-(nz-L-1)/2)*.85+(rnd()-.5)*.14,w,w,w,pick(['#14141a','#1e1e26','#272730']),rnd()*3)}}
        coalPile(35.6,-16.6,4,3);coalPile(36.6,-11.4,3,3);coalPile(41.8,-15,3,2);coalPile(44.2,-9.2,4,3);coalPile(31.4,-9.8,2,2);
        [[34.6,-20],[37.6,-19.2],[43.2,-12.6],[46,-13.2],[30,-11.2],[40,-7.4],[34.2,-6.8]].forEach(([x,z])=>{const w=.5+rnd()*.3;vx(x,w/2,z,w,w,w,'#14141a',rnd()*3)});
        [[35.8,-19.1,.2],[37.3,-18.7,-.25]].forEach(([x,z,r],i)=>{vx(x,.6,z,1.2,1.2,1.2,'#8a6438',r);vx(x,1.28,z,1.0,.18,1.0,'#a0794a',r);vx(x,.6,z+.62,1.0,.14,.1,'#5a3a22',r);i&&vx(x+.1,1.8,z,.95,.95,.95,'#7a5632',r+.5)});
        vx(34,1.15,-8.4,1.8,2.3,3.4,'#e9eef3');vx(34,2.35,-8.4,1.9,.18,3.5,'#fbfdff');   // blocco di neve
      });
      FENCES.forEach(([a, b, c, d]) => at((a + c) / 2, (b + d) / 2, () => { const u = NP / NS, X = (a + c) / 2, Z = (b + d) / 2; fence(X + (a - X) * u, Z + (b - Z) * u, X + (c - X) * u, Z + (d - Z) * u); }));
      HOUSES.forEach(h => ginger(...h));
      frame(SXc,SZc,SA,()=>{const cx=SXc,cz=SZc,w=SW,d=SD,h1=3.6,h2=3,H=h1+h2,rise=5,len=w+1.6,halfd=d/2+.8,zf=cz+d/2,xe=cx+w/2,beam='#6a4426',wall='#b9823f',ang=Math.atan2(rise,halfd);
      vx(cx,H/2,cz,w,H,d,wall);vx(cx,.55,cz,w+.4,1.1,d+.4,'#6f7479');for(let i=0;i<14;i++)vx(cx-w/2+.6+i*1.1,.55,zf+.22,.95,.95,.1,i%2?'#7b8086':'#62676d');
      vx(cx,h1,cz,w+.2,.35,d+.2,beam);vx(cx,H+.05,cz,w+.3,.3,d+.3,IC);
      for(let i=0;i<=5;i++)vx(cx-w/2+.4+i*(w-.8)/5,H/2+.4,zf+.04,.3,H-1.4,.1,beam);
      const win=(x,y)=>{vx(x,y,zf+.07,1.7,1.8,.1,'#f3e6c4');vx(x,y,zf+.12,1.2,1.3,.1,'#ffd060');vx(x,y,zf+.17,.1,1.3,.1,'#f3e6c4');for(const s of[-1,1])vx(x+s*1.15,y,zf+.1,.55,1.8,.1,'#2f6a3a')};
      [-5.9,-2.3,5.9].forEach(x=>win(cx+x,2.5));[-5.7,-2.1,1.7,5.4].forEach(x=>win(cx+x,h1+1.7));
      // porta con ghirlanda
      vx(cx+3.2,1.6,zf+.1,1.5,2.7,.12,'#5a2e1a');vx(cx+3.2,2.7,zf+.2,.9,.9,.1,'#2a7a3a');vx(cx+3.2,2.2,zf+.22,.4,.3,.1,'#d6282e');
      // portico con tettoia innevata, colonne a strisce, gradini
      vx(cx+3.2,3.35,zf+1.6,4.8,.3,3.4,IC,0,.12);vx(cx+3.2,3.7,zf+1.6,4.2,.3,3,IC,0,.12);for(let i=0;i<3;i++)vx(cx+3.2,.15+i*.22,zf+1.4+i*.7,4.2,.25,2.4-i*.5,'#8a8d92');
      for(const x of[cx+1,cx+5.4])for(let i=0;i<5;i++)vx(x,.35+i*.6,zf+3,.3,.6,.3,i%2?'#f6f6f2':'#d6282e');
      // finestra sul timpano a sud-est
      vx(xe+.07,H*.45,cz,.1,1.8,1.6,'#f3e6c4');vx(xe+.12,H*.45,cz,.1,1.3,1.1,'#ffd060');for(const s of[-1,1])vx(xe+.1,H*.45,cz+s*1.2,.1,1.8,.5,'#2f6a3a');
      for(const s of[-1,1])for(let i=0;i<3;i++)vx(cx+s*(w/2-.2),H+.5+i*1.1,cz,.4,1.1,d-.3-i*d*.28,wall);
      // tetto rosso con neve a chiazze (filari come tegole)
      roofTiles(cx,cz,len,halfd,H,rise,8,1.2,(fr,fk,s,r,k)=>(fr<.13||fr>.86||Math.sin(k*.95+s*2.1)*Math.cos(r*1.25+k*.3)>.42)?IC:(r%2?'#c9272d':'#b82026'));
      icingX(cx,cz,len,halfd,H,rise);for(const s of[-1,1])vx(cx+s*(len/2-.02),H+rise/2,cz,.5,.34,d+1.4,IC);
      // abbaini con tetto innevato e finestre
      [-5,.6].forEach(x=>{const f=.55,zc=cz+halfd*f,sy=H+rise*(1-f);vx(cx+x,sy+.9,zc,2.2,2.2,1.6,wall);vx(cx+x,sy+1,zc+.82,1.3,1.3,.1,'#ffd060');for(const s of[-1,1])vx(cx+x+s*.9,sy+1,zc+.8,.4,1.3,.1,'#2f6a3a');roofZ(cx+x,zc,2.0,1.5,sy+1.9,1.1,[IC],2);vx(cx+x,sy+3.1,zc,.4,.3,2.2,IC)});
      // camino in mattoni con cappello grigio
      vx(cx-5.7,H+rise+.9,cz-1,1.7,4.2,1.7,'#a8452c');for(let i=0;i<5;i++)vx(cx-5.7,H+rise-.6+i*.8,cz-1+.86,1.5,.12,.06,'#7a2a1a');vx(cx-5.7,H+rise+3.1,cz-1,2.1,.45,2.1,'#7a7e84');vx(cx-5.7,H+rise+3.36,cz-1,1.2,.1,1.2,'#1a1a1e');
      // lucine lungo le gronde e il timpano
      for(let x=cx-w/2,i=0;x<=cx+w/2;x+=.9,i++){vx(x,H-.2,zf+.28,.24,.24,.24,i%2?'#ffd870':'#ffb347');vx(x,h1-.25,zf+.28,.24,.24,.24,i%2?'#ffb347':'#ffd870')}
      for(let z=cz-d/2,i=0;z<=zf;z+=.9,i++){vx(xe+.2,H-.2,z,.24,.24,.24,i%2?'#ffd870':'#ffb347');vx(xe+.2,h1-.25,z,.24,.24,.24,i%2?'#ffb347':'#ffd870')}
      for(let k=0;k<9;k++){const a=k/8,x=cx+3.2-2.2+a*4.4;vx(x,H-.5-Math.sin(a*Math.PI)*.4,zf+.3,.2,.2,.2,'#ffd870')}
      // bastoncini, regali, vasi, casse, sentiero di pietre
      cane(cx-w/2-.8,zf+1.4);cane(cx+w/2+.8,zf+1.4);
      for(const [dx,c] of[[-1.2,'#d6282e'],[.2,'#2a7a3a'],[-3.2,'#d6282e']]){vx(cx+dx,.5,zf+.95,.8,.8,.8,c);vx(cx+dx,.5,zf+.95,.16,.82,.82,'#f2c42a')}
      vx(cx-2.4,.9,zf+.8,.7,.7,.7,'#2a7a3a');vx(cx-2.4,.45,zf+.8,.75,.5,.75,'#a8452c');vx(cx+7.6,.45,zf-1,1.6,.9,1.3,'#8a6438',.3);vx(cx+8.0,1.3,zf-.8,1.3,.8,1.2,'#7a5632',-.2);vx(cx+7.2,1.0,zf+.7,1.2,.8,1.2,'#8a6438',.15);
      for(let i=0;i<7;i++)stone(cx+3.4+i*.9,zf+4.4+i*.35+(i%2)*.4,1.0,.9,i*.4);
 
      });
      // slitta
      at(-38.5,-11,()=>{const x=-38.5,z=-11;vx(x,1,z,4,.9,2,'#c8282e');vx(x+2,1.7,z,.8,1.6,2,'#c8282e');vx(x-1.8,1.9,z,.6,1.4,2,'#c8282e');vx(x-.2,1.6,z,1.8,.5,1.7,'#5a3a2a');for(const s of[-1,1]){vx(x,.25,z+s*1.1,5,.25,.2,'#e8b82a');vx(x+2.6,.7,z+s*1.1,.25,.9,.2,'#e8b82a')}vx(x-1.4,2.6,z,.9,.8,.9,'#2a7a3a');vx(x-1.4,3.1,z,.9,.25,.2,'#d6282e')});
      // COFFEE SHOP: le parti a scatole (muri dipinti, insegne e foglie sono a parte)
      frame(CFx, CFz, CFA, () => { const cx = CFx, cz = CFz, z1 = cz + CD / 2, x1 = cx + CW / 2;
        // bordo neon sul tetto
        for(const [x,z,w,d,c] of[[cx,z1,CW+.4,.3,'#43e8dc'],[cx,cz-CD/2,CW+.4,.3,'#43e8dc'],[cx-CW/2,cz,.3,CD,'#43e8dc'],[cx+CW/2,cz,.3,CD,'#43e8dc']])vx(x,CH+.15,z,w,.3,d,c);
        for(const [x,z,w,d] of[[cx,z1,CW+.8,.2],[cx,cz-CD/2,CW+.8,.2],[cx-CW/2,cz,.2,CD+.8],[cx+CW/2,cz,.2,CD+.8]]){vx(x,CH+.45,z,w,.2,d,'#ff5fd0');vx(x,CH-.05,z,w+.1,.2,d+.1,'#ff9a2a')}
        // condizionatori sul tetto
        vx(cx-1.6,CH+.7,cz-.8,2.4,.9,2.4,'#a6adb2');vx(cx-1.6,CH+1.2,cz-.8,1.5,.1,1.5,'#2a2e34');vx(cx-1.6,CH+1.27,cz-.8,.5,.08,.5,'#6a7076');vx(cx+1.8,CH+.6,cz+.6,2.2,.7,1.8,'#b6bcc1');vx(cx+.2,CH+.45,cz+2.2,1.6,.5,1.2,'#9aa1a6');
        // tenda a righe rosa/verde sopra porta e vetrine
        {const na=10,aw=CW/na;for(let i=0;i<na;i++)vx(cx-CW/2+aw*(i+.5),3.5,z1+1.0,aw,.16,2.1,i%2?'#ff5aa8':'#b6ff4a',0,.4)}
        // dettagli: gradino, tavolino con sedie, panchina, bici, lavagna, bidone, strisce colorate allo spigolo
        vx(cx+.2,.15,z1+.7,1.8,.3,1.4,'#6a4a9a');
        vx(cx-3.8,.75,z1+2.6,1.3,.12,1.3,'#7a5632');vx(cx-3.8,.38,z1+2.6,.15,.76,.15,'#4d4d52');for(const s of[-1,1]){vx(cx-3.8+s*1.15,.45,z1+2.6,.7,.1,.7,'#7a5632');vx(cx-3.8+s*1.45,.9,z1+2.6,.1,.6,.7,'#7a5632')}
        vx(x1+1.2,.45,cz+1.6,.7,.14,2.6,'#7a5632');vx(x1+1.55,.95,cz+1.6,.12,.7,2.6,'#7a5632');for(const dz of[-1,1])vx(x1+1.2,.22,cz+1.6+dz,.14,.44,.5,'#4d4d52');
        {const bx=x1+1.0,bz=z1-1.2;for(const dz of[-.85,.85])for(let k=0;k<10;k++){const a=k*Math.PI/5;vx(bx,.8+Math.sin(a)*.78,bz+dz+Math.cos(a)*.78,.1,.16,.16,'#222')}vx(bx,1.15,bz,.1,.14,1.9,'#e8802a');vx(bx,1.55,bz-.6,.1,.8,.1,'#e8802a');vx(bx,1.95,bz-.7,.1,.1,.5,'#222')}
        vx(cx+2.2,.8,z1+1.5,.9,1.6,.1,'#2a1e14',0,0,.0);vx(cx+2.2,.85,z1+1.56,.7,1.2,.06,'#262a2e');vx(cx+2.9,.8,z1+1.5,.9,1.6,.1,'#2a1e14');vx(cx+2.9,.85,z1+1.56,.7,1.2,.06,'#262a2e');
        for(let i=0;i<4;i++){vx(x1+.06,.5+i*.6,cz+CD/2-.3,.1,.5,.5,[ '#ffd23a','#ff4fd0','#3fe08a','#4a90f0'][i])}
        for(const s of[-1,1])vx(cx+s*(CW/2-.4),1.6,z1+1.9,.12,3.2,.12,'#6b4a2a');
      });
      const put = (L, f) => L.forEach(([x, z, ...r], i) => near(x, z, () => f(x, z, ...r, i)));
      put([[-7.4, -.2, 1], [7.4, -.2, 1], [-7.4, 8.2, 1], [7.4, 8.2, 1]], (x, z) => { vx(x, .5, z, .7, .14, 2, '#7a5632'); vx(x - .35, .9, z, .12, .6, 2, '#7a5632'); for (const s of [-.7, .7]) vx(x, .22, z + s, .14, .44, .14, '#4d4d52'); });   // panchine
      put([[-9.5, 4.8], [9.5, 4.8]], (x, z) => { vx(x, .8, z, 1.4, 1.6, 1.4, '#2a6a38'); vx(x, 1.7, z, 1, .3, 1, '#f6fafc'); for (let i = 0; i < 5; i++) vx(x + (rnd() - .5) * 1.3, .4 + rnd() * 1.4, z + .72, .2, .2, .1, CND[i]); });
      put([[-5.2, 10.4], [5.6, 10.2], [-3.6, -5.6], [3.8, -5.4], [-36.6, -14], [-39, -7]], (x, z) => shrub(x, z)); put(ARCS, (x, z) => arch(x, z)); put(PINI, (x, z) => pine(x, z)); put(GOMME, (x, z, i) => gum(x, z, ['#e03a4a', '#5ccf3a', '#f08a1c', '#f2d02a', '#ee5a9a'][i % 5]));
      put([[-17, -14], [-9, -14], [8, -14], [18, -14], [-31, -1], [-19, 3], [-15, 24], [-7, 25], [8, 24], [18, 24], [20, 8], [31, -8], [-33, -18], [34, 18]], (x, z) => cane(x, z));
      put([[-17.4, -15.2, '#f2e24a', .5], [-20.4, 9.6, '#f08a1c', -.6], [-17.2, 26.4, '#8ad44a', .3], [-13.8, 27.6, '#f08a1c', -.4], [-37.4, 22.6, '#f08a1c', .2], [-9.4, 33.4, '#f08a1c', .1], [19.6, 26.6, '#f08a1c', -.3], [23.4, 24.4, '#f2e24a', .6], [-24, 19, '#f08a1c', .8], [8, 21, '#f2e24a', -.8]], (x, z, c, r) => citrus(x, z, c, r));
      put([[1, -35, 3.65], [-20, -35, 3.65], [-46.7, 5, 2.45], [-46.7, 20, 2.45], [46.7, 14, 2.45]], (x, z, y) => snowman(x, z, 1.4, y));
      put([[5.4, -35, 3.65, 1.2], [12.7, -34.8, 3.65, .4], [19, -35.2, 4.5, -.5], [-8, -35, 3.65, .8], [41.5, -34.5, 13.3, -.6], [44.5, -31.6, 9.6, .9], [43, -24, 5.6, 1.5], [45.6, -33.4, 13.3, -1.2], [-46, -4, 2.3, 0], [-46, 10, 2.3, .3], [46.6, -3, 2.3, 3.3], [46.6, 19, 2.3, 2.8]], (x, z, y, r) => deer(x, y, z, r));
      for (let k = 0; k < 60; k++) { const i = 2 + rnd() * (NW - 4), j = 3 + rnd() * (NH - 4); if (data.grid[j | 0][i | 0] && Math.hypot(i - 29, j - 23.7) > 9) for (let q = 0; q < 3; q++) raw(i + rnd() * .3, .14, j + rnd() * .3, .05, .28, .05, '#b8b080', rnd() * 3, 0, (rnd() - .5) * .4); }
      for (let i = 0; i < 44; i++) { const a = rnd() * 6.283, x = Math.cos(a) * (60 + rnd() * 26), z = Math.sin(a) * (47 + rnd() * 22); if (Math.abs(x) > 53 || Math.abs(z) > 42) at(x, z, () => { for (const [w, y] of [[2.9, 1], [2.1, 2.2], [1.2, 3.4]]) { vx(x, y + .5, z, w, 1, w, '#2a6234', .4); vx(x, y + 1.1, z, w - .5, .28, w - .5, '#f4f8fb', .4); } }); }
    }, 15);
    // muri dipinti del coffee shop, insegne, foglie
    { const tx = (w, h, fn) => { const c = document.createElement('canvas'); c.width = w; c.height = h; fn(c.getContext('2d'), w, h); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t; }, o = new THREE.Group(), [gx, gz] = far(CFx, CFz); o.position.set(gx, 0, gz); o.rotation.y = CFA; o.scale.setScalar(NS); grp.add(o);
      const wall = kind => new THREE.MeshStandardMaterial({ roughness: .9, map: tx(128, 128, k => {
        k.fillStyle='#6e3aa6';k.fillRect(0,0,128,128);for(let i=0;i<260;i++){k.fillStyle=rnd()<.5?'#7a46b4':'#5e3096';k.fillRect(rnd()*128,rnd()*128,3,3)}
        k.fillStyle='#ff8a2a';k.fillRect(0,0,128,6);k.fillStyle='#ff4fd0';k.fillRect(0,6,128,5);k.fillStyle='#ffd23a';k.fillRect(0,64,128,4);k.fillStyle='#3fe08a';k.fillRect(0,68,128,3);
        const win=(x,y,w,h,col,fr)=>{k.fillStyle=fr;k.fillRect(x-3,y-3,w+6,h+6);k.fillStyle=col;k.fillRect(x,y,w,h);k.fillStyle='rgba(255,200,250,.55)';k.fillRect(x+3,y+3,w-6,6);k.fillStyle='rgba(60,20,80,.5)';k.fillRect(x+w*.3,y+h*.45,w*.22,h*.55);k.fillStyle='rgba(255,255,255,.7)';k.fillRect(x-2,y+h+2,w+4,3)};
        if(kind==='front'){win(8,78,38,44,'#e064d8','#8a52d0');k.fillStyle='#3fe08a';k.fillRect(55,76,26,52);k.fillStyle='#f070e0';k.fillRect(58,79,20,49);k.fillStyle='#ffd0f8';k.fillRect(62,86,12,12);win(90,80,32,42,'#e8a860','#3fe08a')}
        else{win(14,40,32,70,'#f0b070','#3fe08a');win(80,40,32,70,'#e8a0a0','#a070e0');k.fillStyle='#ffd23a';k.fillRect(112,70,16,10);k.fillStyle='#ff4fd0';k.fillRect(112,80,16,10);k.fillStyle='#3fe08a';k.fillRect(112,90,16,10);k.fillStyle='#4a90f0';k.fillRect(112,100,16,10)}
      }) }), side = wall('side'), front = wall('front'), roof = cm(0x5d6168), dark = cm(0x2a1a30), put = (m, x, y, z, ry = 0) => { m.position.set(x, y, z); m.rotation.y = ry; o.add(m); };
      const sign = txt => new THREE.MeshBasicMaterial({ map: tx(256, 64, (c, w, h) => { c.fillStyle = '#3a0a14'; c.fillRect(0, 0, w, h); c.strokeStyle = '#3dff5a'; c.lineWidth = 6; c.strokeRect(4, 4, w - 8, h - 8); c.font = "34px 'Lilita One',system-ui,sans-serif"; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillStyle = '#ffb02a'; c.fillText(txt, w / 2, h / 2 + 2); }) });
      put(new THREE.Mesh(new THREE.BoxGeometry(CW, CH, CD), [side, side, roof, roof, front, side]), 0, CH / 2, 0); put(new THREE.Mesh(new THREE.BoxGeometry(5.6, 1.8, .3), [dark, dark, dark, dark, sign('COFFEE SHOP'), dark]), -.4, 5.9, CD / 2 + .22); put(new THREE.Mesh(new THREE.BoxGeometry(5.6, 1.8, .3), [dark, dark, dark, dark, sign('AMSTERDAM'), dark]), CW / 2 + .22, 5.9, -.4, PI / 2);
      const leaf = new THREE.MeshBasicMaterial({ alphaTest: .3, side: THREE.DoubleSide, map: tx(64, 64, k => { k.translate(32, 54); k.fillStyle = '#46e04a'; k.strokeStyle = '#c8ff90'; k.lineWidth = 2; [[-90, 32], [-55, 27], [-125, 27], [-22, 21], [-158, 21], [12, 13], [168, 13]].forEach(([a, l]) => { k.save(); k.rotate(a * PI / 180); k.beginPath(); k.ellipse(l / 2, 0, l / 2, l * .15, 0, 0, 7); k.fill(); k.stroke(); k.restore(); }); k.fillRect(-1, 0, 3, 9); }) });
      for (const [x, y, z, s] of [[CW / 2 - .6, 10.7, CD / 2 - .6, 4.8], [-CW / 2 - .6, 7.5, CD / 2 + .3, 3.4], [CW / 2 + .8, 7.4, -CD / 2 + 1.6, 3.4]]) put(new THREE.Mesh(new THREE.PlaneGeometry(s, s), leaf), x, y, z, -CFA); }
    // il pupazzo gigante in piazza: solo scenografia, ci si passa attraverso e sbiadisce quando qualcuno ci finisce dietro
    const [px, pz] = far(TX, TZ);
    fading(grp, N, boxGeo, px, pz - 1.6, 4, () => {
      frame(TX,TZ,0,()=>{const sx=TX,sz=TZ,N0='#12152a',N1='#1c2040',N2='#272c54',BK='#0b0b10',GL='#e8b82a',SY=1.12,
      sv=(x,y,z,w,h,d,c,ry=0,rx=0,rz=0)=>vx(x,y*SY,z,w,h*SY,d,c,ry,rx,rz);   // SY: pupazzo piu' slanciato come nella foto
      // scarpe da ginnastica (nere con suola e punta bianche) che sporgono davanti, e gambe
      for(const s of[-1,1]){sv(sx+s*1.75,1.5,sz,2.1,1.5,2.4,BK);sv(sx+s*1.75,.2,sz+1.5,2.7,.4,4.8,'#f2f2f2');sv(sx+s*1.75,.85,sz+1.3,2.4,.9,4.0,'#16161e');sv(sx+s*1.75,.8,sz+3.45,2.5,.8,.65,'#f2f2f2');sv(sx+s*2.1,.95,sz+1.2,.12,.5,2.4,'#e8e8ee')}
      sv(sx,2.3,sz,7.2,.5,5.6,BK);
      // piumino a fasce trapuntate
      [[2.85,8.0,6.2],[3.95,8.8,6.8],[5.05,9.1,7.0],[6.15,8.7,6.7],[7.2,7.7,5.9]].forEach(([y,w,d],i)=>{sv(sx,y,sz,w,1.1,d,i%2?N2:N1);sv(sx,y-.58,sz,w+.18,.12,d+.18,N0)});
      sv(sx,7.9,sz-.2,6.6,.7,5.4,N0);
      // pettorina nera con cerniera
      sv(sx,5.5,sz+3.5,3.0,4.6,.3,BK);for(const s of[-1,1])sv(sx+s*1.58,5.5,sz+3.62,.14,4.7,.1,'#8e94b0');
      sv(sx-2.6,4.6,sz+3.2,.2,1.2,.1,N0);sv(sx+2.6,4.6,sz+3.2,.2,1.2,.1,N0);
      // tracolla con marsupio e fibbia d'oro, logo sul petto
      sv(sx-.5,6.45,sz+3.62,5.5,.4,.12,BK,0,0,-.62);sv(sx+1.75,4.85,sz+3.85,2.7,1.9,.9,'#14141b',0,0,-.18);sv(sx+1.75,5.4,sz+3.88,2.7,.7,.92,'#1c1c24',0,0,-.18);sv(sx+1.7,4.6,sz+4.35,.45,.45,.1,GL);sv(sx+3.0,6.9,sz+3.55,.9,.55,.1,'#d8dbe6');
      const sm=(x,y,z,w,h,d,c,ry=0,rx=0,rz=0)=>sv(2*sx-x,y,z,w,h,d,c,-ry,rx,-rz);   // braccia specchiate
      // maniche: sinistra lungo il fianco, destra alzata a salutare con la mano di rametti
      sm(sx-4.9,5.3,sz+.3,2.3,4.4,2.8,N1,0,0,.1);sm(sx-4.9,6.5,sz+.3,2.4,.12,2.9,N0,0,0,.1);sm(sx-4.9,4.4,sz+.3,2.4,.12,2.9,N0,0,0,.1);sm(sx-4.55,3.1,sz+.9,2.3,.6,3.0,N0);
      sm(sx+5.0,8.1,sz+.3,2.3,2.6,2.5,N2,0,0,-.6);sm(sx+6.2,9.9,sz+.5,2.1,2.5,2.3,N1,0,0,-.25);sm(sx+6.55,11.3,sz+.6,2.2,.55,2.3,N0,0,0,-.2);
      sm(sx+6.7,12.0,sz+.7,1.0,.9,.6,'#5e3f22');sm(sx+6.3,12.85,sz+.7,.28,1.1,.28,'#6a4a2a',0,0,.4);sm(sx+6.75,13.05,sz+.7,.28,1.2,.28,'#6a4a2a');sm(sx+7.2,12.85,sz+.7,.28,1.1,.28,'#6a4a2a',0,0,-.4);sm(sx+7.4,12.05,sz+.7,.8,.28,.28,'#6a4a2a',0,0,.5);
      // cappuccio (lascia la faccia scoperta)
      sv(sx,10.4,sz-1.9,7.0,4.8,2.4,N1);for(const s of[-1,1])sv(sx+s*3.2,10.1,sz+.3,1.6,4.2,5.6,N2);sv(sx,12.45,sz-.1,7.0,1.0,5.4,N1);sv(sx,13.2,sz-.4,5.4,.6,4.4,N2);sv(sx,8.45,sz-.3,7.0,1.2,6.0,N1);
      // faccia di neve grande, occhi, bocca a puntini, naso a carota
      sv(sx,10.2,sz+2.6,4.8,3.4,.8,'#f6f8fa');for(const s of[-1,1])sv(sx+s*1.3,11.0,sz+3.05,1.0,1.0,.12,BK);for(const [dx,dy] of[[-1.4,9.35],[-.8,9.15],[-.2,9.1],[.4,9.15]])sv(sx+dx,dy,sz+3.05,.3,.3,.12,BK);
      sv(sx,8.15,sz+2.5,5.0,.5,1.2,BK);
      sv(sx,10.15,sz+4.15,.8,.8,2.4,'#f08a1c');sv(sx,10.15,sz+5.6,.55,.55,.6,'#d9731a');
      // cappellino con visiera e croce bianca
      sv(sx,12.0,sz+3.5,5.4,.35,1.7,N0,0,.12);sv(sx,12.55,sz+.9,5.8,1.1,4.8,N0);sv(sx,12.6,sz+3.36,.28,.9,.1,'#f6f6f8');sv(sx,12.75,sz+3.36,.85,.28,.1,'#f6f6f8');
      // catena d'oro con ciondolo
      [[-2.0,7.9],[-1.6,7.45],[-1.2,7.05],[-.75,6.75],[-.25,6.55],[.3,6.6],[.8,6.85],[1.3,7.25],[1.8,7.7],[2.1,8.0]].forEach(([dx,dy],i)=>sv(sx+dx,dy,sz+3.72,.5,.46,.2,i%2?GL:'#fff0a0'));sv(sx-.1,6.0,sz+3.75,.7,.7,.2,'#fff0a0');
      });
    });
    frame(SXc, SZc, SA, () => { const [x, z] = N.pos(SXc - 5.7, SZc - 1); smokePuffs(grp, x, 7.8, z, 0xffffff, 3, .7); });
    lights(grp, N, bulb => { const u = NS, line = (x0, z0, x1, z1, y, sag, step) => { const m = Math.ceil(Math.hypot(x1 - x0, z1 - z0) / step / u); for (let i = 0; i <= m; i++) { const k = i / m; bulb(x0 + (x1 - x0) * k, (y - Math.abs(Math.sin(i * .45)) * sag) * u, z0 + (z1 - z0) * k, .28 * u); } }, wide = (a, b, c, d, ...r) => line(...far(a, b), ...far(c, d), ...r);
      for (const [x, z] of PINI) { const [a, b] = far(x, z); for (let i = 0; i < 14; i++) { const t = i / 14, w = i * 2.4, q = 1.55 - t * 1.1; bulb(a + Math.cos(w) * q * u, (1.3 + t * 3.9) * u, b + Math.sin(w) * q * u, .26 * u); } }
      FENCES.forEach(f => wide(...f, 1.45, .3, .8)); wide(-47, -32.1, 18, -32.1, 3.2, .8, 1.2); wide(-44.8, -31, -44.8, 34, 2.5, .6, 1.3); wide(44.8, -12, 44.8, 34, 2.5, .6, 1.3); wide(-44, 35.1, 44, 35.1, 1.6, .4, 1.3);
      for (const r of [11.9, 15.8]) for (let i = 0; i < 48; i++) { const a = i / 48 * PI * 2, [x, z] = far(TX + r * Math.cos(a), TZ + r * Math.sin(a)); bulb(x, .06, z, .24 * u); }
      for (const [x, z] of ARCS) { const [a, b] = far(x, z); line(a - 1.5, b + .45, a + 1.5, b + .45, 5.2, .5, .5); } MINE(() => { const [a, b] = N.pos(36, -20.4), [c] = N.pos(42, -20.4); line(a, b, c, b, 5, .4, .5); }); });
    crownFade(); }

  // ---- Babbo Natale, i cappelli degli alieni ----
  let hatT = null;   // cappello su una fronte larga .24: y altezza della fronte, r larghezza
  function hat(y, r, z = 0) { if (!hatT) { hatT = new THREE.Group(); const R = 0xd6202a, B = 0xffffff; cy(hatT, B, .25, .26, .1, 0, 0, 0); cy(hatT, R, .13, .23, .2, 0, .14, 0); cy(hatT, R, .05, .13, .17, .05, .3, 0).rotation.z = -.6; ell(hatT, B, .075, .075, .075, .13, .38, 0); shadowize(hatT); mergeStatic(hatT, true); }
    const h = hatT.clone(); h.position.set(0, y, z); h.scale.setScalar(r / .24); return h; }
  function babbo() { const g = new THREE.Group(), R = 0xc8202a, B = 0xffffff, S = 0xf0c4a0;
    for (const s of [-1, 1]) { bx(g, R, .2, .34, .22, s * .13, .32, 0); bx(g, 0x1c1c20, .22, .2, .3, s * .13, .1, .03); bx(g, R, .17, .44, .2, s * .38, .82, .04); bx(g, B, .19, .08, .22, s * .38, .63, .04); bx(g, 0x1c1c20, .15, .12, .17, s * .38, .54, .06); sp(g, 0x1a1a1a, .026, s * .08, 1.27, .18); }
    bx(g, R, .62, .56, .44, 0, .76, 0); bx(g, B, .64, .1, .46, 0, .5, 0); bx(g, B, .1, .5, .46, 0, .78, .005); bx(g, 0x1c1c20, .64, .09, .46, 0, .68, .003); bx(g, 0xf2c42a, .14, .13, .02, 0, .68, .24);
    bx(g, S, .34, .3, .3, 0, 1.2, 0); bx(g, B, .38, .26, .16, 0, 1.06, .12); bx(g, B, .3, .1, .1, 0, .92, .16); bx(g, B, .2, .05, .06, 0, 1.17, .19); ell(g, 0xe89a80, .04, .04, .05, 0, 1.22, .17); bx(g, B, .4, .16, .1, 0, 1.2, -.13); g.add(hat(1.36, .24));
    const c = new THREE.Group(); c.position.set(0, 1, .42); g.add(c); bx(c, 0xf4faff, .5, .24, .26, 0, 0, 0); for (const y of [-.04, .04]) bx(c, 0xb9d6ee, .51, .015, .27, 0, y * 2, 0); for (const x of [-.12, .12]) bx(c, 0xb9d6ee, .015, .08, .27, x, 0, 0);   // il mattone di neve
    g.userData.cup = c; g.scale.setScalar(1.25); shadowize(g); return g; }
  let casa; N.frame(SXc, SZc, SA, () => { casa = N.pos(SXc + 3.2, SZc + SD / 2 + 5); });
  const gates = ARCS.map(([x, z]) => { const [a, b] = N.far(x, z); return [a, b + 1.2]; }); MINE(() => gates.push(N.pos(39, -23)));

  const neveagogo = { name: 'NEVE A GO GO', only: 'survival', big: 1, size: [NW, NH], hook: 'babbo', cappelli: 1, gates, poi: { casa },
    desc: "Il villaggio di Natale invaso dagli alieni col cappello: entrano dai due archi e dalla miniera, e quelli gialli tirano palle di neve. Quando Babbo Natale esce di casa col mattone di neve, chi arriva per primo recupera tutta la vita.",
    data: neveData, scenery: neveScenery, spawns: [[29.5, 17.5], [29.5, 32.5], [20.5, 23.5], [37.5, 23.5], [24.5, 18.5], [34.5, 18.5], [25.5, 31.5], [33.5, 31.5]], teams: [[0, 2], [1, 3]],
    wall: () => null, light: { bg: 0xb7c3cf, sky: 0xdfeafa, gnd: 0x8f9db4, hi: .7, sun: 0xfff2dc, si: .95, pos: [20, 30, 10], fi: .3, rough: .95 }, thumbWall: '#6f747b' };

  return { maps: { bianconatale, neveagogo }, hooks: { carrelli: carts }, hat, babbo };
}
