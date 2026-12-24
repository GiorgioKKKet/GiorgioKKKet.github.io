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
  const box = (grp, geo, mat, fn) => { const old = list, L = list = []; fn(); list = old; const m = new THREE.InstancedMesh(geo, mat, L.length), o = new THREE.Object3D(), k = new THREE.Color(); o.rotation.order = 'YXZ'; m.frustumCulled = false; m.userData.own = 1;
    L.forEach(([x, y, z, w, h, d, c, ry = 0, rx = 0, rz = 0], i) => { o.position.set(x, y, z); o.scale.set(w, h, d); o.rotation.set(rx, ry, rz); o.updateMatrix(); m.setMatrixAt(i, o.matrix); m.setColorAt(i, k.set(c)); }); grp.add(m); return m; };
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

/*NEVE*/
  return { maps: { bianconatale }, hooks: { carrelli: carts } };
}
