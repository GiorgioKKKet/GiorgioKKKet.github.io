// Bilocale Deathmatch — SOPRAVVIVENZA FPS: telecamera in prima persona, comandi e HUD.
// Le regole sono quelle della Sopravvivenza in game.js: qui si legge lo stato vero della partita (vita, speciale, armi, ondate, boost) e lo si mostra.
// G e' la finestra sul gioco che game.js passa a makeFps: funzioni e valori letti al momento, mai copiati.
import * as THREE from 'three/webgpu';
import { float, mix, normalize, positionLocal, smoothstep, uniform } from 'three/tsl';

const RAD = 180 / Math.PI, FOV = 62, COMPASS = 65;   // COMPASS: gradi visibili a destra e a sinistra del centro della bussola
const wrap = a => Math.atan2(Math.sin(a), Math.cos(a));
export const ITEM_IC = { katana: '🗡️', table: '🪵', chair: '🪑', bazooka: '🚀', goku: '🔥', toilet: '🚽', speck: '🥓', spray: '🪳', postit: '🗒️', pezzo: '❄️' };
const BOOST_IC = { Danno: '💥', Velocità: '👟', Portata: '🎯', 'Vita massima': '❤️', 'Vite in più': '💗', Robottini: '🤖', Invincibile: '🛡️', 'Fiamma viola': '🔥' };

const HTML = `
<div class="f-low"></div><div class="f-dirs"><i></i><i></i><i></i><i></i></div>
<div class="f-tl"><div class="f-wave"><small>ONDATA</small><b></b></div><div class="f-cnt"><span class="f-left"></span><span class="f-kill"></span></div></div>
<div class="f-comp"><div class="f-strip"></div><div class="f-marks"></div><em></em></div>
<div class="f-big"></div>
<div class="f-boost"></div>
<div class="f-cross"><i></i><i></i><i></i><i></i><u></u></div><div class="f-hit"><i></i><i></i></div>
<div class="f-bl"><div class="f-hp"><i></i><b></b><span></span></div><div class="f-sp"><i></i><b>SPECIALE</b><kbd></kbd></div></div>
<div class="f-br"><div class="f-gun"><div class="f-pic"><svg viewBox="0 0 44 44"><circle cx="22" cy="22" r="20"/><circle class="f-cd" cx="22" cy="22" r="20" pathLength="100"/></svg><img alt="" data-k="gun"></div><b></b></div>
<div class="f-item"><img alt="" data-k="item"><b></b><strong></strong></div></div>
<div class="f-lock">Clicca per mirare col mouse</div>`;

export function makeFps(G) {
  const eye = new THREE.PerspectiveCamera(FOV, 1, .05, 170), hand = new THREE.Group(), models = {}, v = new THREE.Vector3(); eye.add(hand); hand.position.set(.3, -.25, -.62);
  // cielo: sfumatura dal colore dell'orizzonte della mappa a uno piu' scuro in alto
  const hor = uniform(new THREE.Color()), top = uniform(new THREE.Color()), skyM = new THREE.MeshBasicNodeMaterial({ side: THREE.BackSide, fog: false, depthWrite: false });
  skyM.colorNode = mix(hor, top, smoothstep(float(0), float(.55), normalize(positionLocal).y));
  const sky = new THREE.Mesh(new THREE.SphereGeometry(150, 24, 12), skyM); sky.frustumCulled = false; sky.renderOrder = -10;
  const box = document.getElementById('fps'); box.innerHTML = HTML; const $ = q => box.querySelector(q);
  const el = Object.fromEntries(['low', 'wave', 'left', 'kill', 'strip', 'marks', 'big', 'boost', 'cross', 'hit', 'hp', 'sp', 'gun', 'item', 'cd', 'lock'].map(k => [k, $('.f-' + k)])), dirs = [...box.querySelectorAll('.f-dirs i')];
  // scrive nel DOM solo quello che e' cambiato
  const put = (e, k, val) => { const c = e._put ||= {}; if (c[k] === val) return; c[k] = val; if (k === 'text') e.textContent = val; else if (k === 'html') e.innerHTML = val; else if (k.startsWith('.')) e.classList.toggle(k.slice(1), val); else e.style.setProperty(k, val); };
  const F = { on: false, yaw: 0, pitch: 0, eye };
  let tp = 0, bob = 0, kick = 0, spread = 0, shots = 0, wave = 0, mapKey = '', dirN = 0, hitT = 0, had = false, lockTry = 0, lockEnd = 0, mouse = { l: false, r: false }, dev = 'pc', view = '', prev = {}, boosts = {};
  const marks = new Map(), DEG = 100 / (COMPASS * 2);   // DEG: percento della bussola per ogni grado

  // ---------- comandi ----------
  F.look = (dx, dy, k = .0022) => { F.yaw = wrap(F.yaw - dx * k); F.pitch = Math.max(-1.1, Math.min(.9, F.pitch - dy * k)); };
  const cv = G.canvas, locked = () => document.pointerLockElement === cv;
  const lock = () => { if (G.touch || locked()) return; try { const r = cv.requestPointerLock(); r?.catch?.(() => {}); } catch (_) {} };
  cv.addEventListener('mousedown', e => { if (!F.on || G.touch) return; dev = 'pc'; if (!locked()) { lockEnd = performance.now() + 3000; return; } if (e.button === 0) mouse.l = true; if (e.button === 2) mouse.r = true; });
  addEventListener('mouseup', e => { if (e.button === 0) mouse.l = false; if (e.button === 2) mouse.r = false; });
  addEventListener('mousemove', e => { if (F.on && locked()) F.look(e.movementX, e.movementY); });
  cv.addEventListener('contextmenu', e => { if (F.on) e.preventDefault(); });
  // Esc libera il mouse: il gioco va in pausa
  document.addEventListener('pointerlockchange', () => { const now = locked(); if (F.on && had && !now && !G.busy) G.pause(); had = now; });
  const edge = (k, now) => { const was = prev[k]; prev[k] = now; return now && !was; };
  // da chiamare a ogni giro, anche in pausa: la schermata della slot e la pausa hanno bisogno del mouse
  F.guard = () => { if (!F.on || G.touch) return; if (G.busy) { put(el.lock, '.on', false); if (locked()) document.exitPointerLock(); mouse.l = mouse.r = false; lockEnd = performance.now() + 3000; }
    else if (!locked()) { const t = performance.now(); if (t < lockEnd && t - lockTry > 400) { lockTry = t; lock(); } } };   // dopo Esc il browser fa aspettare un attimo: si riprova per 3 secondi
  F.input = (p, dt) => {
    const D = G.down, has = k => D.has(k), T = G.TOUCH; let f = 0, s = 0, fire = false, sp = false, da = false; p.passIn = p.skIn = false; p.emoIn = -1;
    if (G.touch) { f = -T.mz; s = T.mx; fire = T.fire; dev = 'touch'; p.dashIn = T.dashN !== p.dashSeen; p.dashSeen = T.dashN; p.spIn = T.spN !== p.spSeen; p.spSeen = T.spN; }
    else {
      f = has('KeyW') - has('KeyS'); s = has('KeyD') - has('KeyA'); fire = mouse.l || has('KeyQ'); sp = mouse.r || has('KeyE'); da = has('ShiftLeft') || has('Space');
      const tx = has('ArrowRight') - has('ArrowLeft'), ty = has('ArrowDown') - has('ArrowUp'); if (tx || ty) F.look(tx * dt * 2.3, ty * dt * 1.4, 1);   // si puo' girare anche con le frecce
      const gp = G.pads()[0]; if (gp) { const A = gp.axes, B = gp.buttons, on = k => B[k]?.pressed || (B[k]?.value || 0) > .35, q = x => Math.abs(x) < .14 ? 0 : x * Math.abs(x);
        if (Math.hypot(A[0] || 0, A[1] || 0) > .2) { s = A[0]; f = -A[1]; dev = 'pad'; } const lx = q(A[2] || 0), ly = q(A[3] || 0); if (lx || ly) { F.look(lx * dt * 3.4, ly * dt * 2, 1); dev = 'pad'; }
        if (on(7) || on(0)) { fire = true; dev = 'pad'; } if (on(6)) { sp = true; dev = 'pad'; } if (on(5)) da = true; }
      p.spIn = edge('sp', sp); p.dashIn = edge('da', da); }
    const c = Math.cos(F.yaw), n = Math.sin(F.yaw); return [n * f - c * s, c * f + n * s, fire];
  };
  // il personaggio guarda sempre dove guarda la telecamera
  F.aim = p => { p.angle = F.yaw; return false; };

  // ---------- eventi dal gioco ----------
  F.hit = kill => { el.hit.classList.remove('on', 'kill'); void el.hit.offsetWidth; el.hit.classList.add('on'); el.hit.classList.toggle('kill', kill); };
  F.hurt = src => { if (!src) return; const p = G.me, dir = src.owner === undefined || !src.mesh ? Math.atan2(src.x - p.x, src.z - p.z) : src.ang + Math.PI;   // un proiettile arriva da dove e' partito
    const e = dirs[dirN++ % dirs.length]; e.style.setProperty('--a', `${-wrap(dir - F.yaw) * RAD}deg`); e.classList.remove('on'); void e.offsetWidth; e.classList.add('on'); };

  // ---------- inizio e fine ----------
  F.start = () => {
    F.on = true; const p = G.me; F.yaw = Math.PI; F.pitch = -.06; tp = bob = kick = spread = wave = 0; shots = 0; view = mapKey = ''; el.boost.innerHTML = ''; boosts = {}; marks.forEach(m => m.remove()); marks.clear(); prev = {}; mouse = { l: false, r: false };
    let best = null, bd = 1e9; for (const [x, z] of G.spots) { const d = Math.hypot(x - p.x, z - p.z); if (d > 4 && d < bd) { bd = d; best = [x, z]; } } if (best) F.yaw = Math.atan2(best[0] - p.x, best[1] - p.z);   // si parte guardando verso uno spazio aperto
    document.body.classList.add('fps'); document.body.classList.toggle('fpst', G.touch); G.scene.add(eye, sky); G.GFX.firstPerson(eye); lockEnd = performance.now() + 3000; lock();
    el.strip.innerHTML = Array.from({ length: 24 }, (_, k) => k % 6 ? `<i></i>` : `<b>${'NESO'[k / 6]}</b>`).join('');
  };
  F.stop = () => { if (!F.on) return; F.on = false; if (locked()) document.exitPointerLock(); document.body.classList.remove('fps', 'fpst'); G.scene.remove(eye, sky); G.scene.fog = null; G.GFX.firstPerson(null); };

  // ---------- telecamera, a ogni fotogramma ----------
  function camera(p, dt) {
    if (eye.aspect !== innerWidth / innerHeight) { eye.aspect = innerWidth / innerHeight; eye.fov = eye.aspect > 2 ? 54 : FOV; eye.updateProjectionMatrix(); }
    if (mapKey !== G.mapKey) { mapKey = G.mapKey; const bg = G.scene.background; hor.value.copy(bg); top.value.copy(bg).multiplyScalar(.55); const hsl = {}; top.value.getHSL(hsl); top.value.setHSL(hsl.h, Math.min(1, hsl.s * 1.25), hsl.l); G.scene.fog = new THREE.Fog(bg, 26, 95); }
    // durante le speciali lunghe e da morti la telecamera passa alle spalle: le trasformazioni si vedono solo da fuori
    const out = p.dead || (p.spOn > 0 && (p.spDef?.dur || 0) >= 1.2); tp += ((out ? 1 : 0) - tp) * Math.min(1, dt * 7); if (!out && tp < .02) tp = 0;
    const n = Math.sin(F.yaw), c = Math.cos(F.yaw), cp = Math.cos(F.pitch), sh = G.shake, sp = Math.hypot(p.vx || 0, p.vz || 0);
    bob += dt * Math.min(9, sp * 2.4); let back = 0; while (back < 3.6 * tp && !G.collides(p.x - n * (back + .2), p.z - c * (back + .2), .15)) back += .2;
    const h = Math.max(1, Math.min(1.5, (p.top - .45) * .88)) * Math.max(1, p.gs || 1) + (p.spLift || 0);
    eye.position.set(p.x - n * back, h + 1.1 * tp + Math.sin(bob * 2) * .018 * Math.min(1, sp), p.z - c * back); if (sh > .005) { eye.position.x += (Math.random() - .5) * sh * .35; eye.position.y += (Math.random() - .5) * sh * .35; }
    v.set(eye.position.x + n * cp, eye.position.y + Math.sin(F.pitch) - .22 * tp, eye.position.z + c * cp); eye.lookAt(v); sky.position.copy(eye.position);
    if (tp < .5) p.mesh.visible = false; p.bar.visible = false; if (p.spRing) p.spRing.visible = p.spGlow.visible = false;
    for (const m of G.minions) { const b = m.mesh.userData.bar; if (b) b.quaternion.copy(m.mesh.quaternion).invert().multiply(eye.quaternion); }   // le barre della vita guardano la telecamera
    // arma in mano
    if (view !== p.weapon) { view = p.weapon; hand.clear(); const m = models[view] ||= model(view); hand.add(m); }
    if (p.st.shots !== shots) { shots = p.st.shots; kick = 1; spread = 1; } kick = Math.max(0, kick - dt * 5.5); spread = Math.max(0, spread - dt * 3.2);
    hand.visible = tp < .15 && !p.dead; hand.position.set(.3 + Math.cos(bob) * .012, -.25 + Math.abs(Math.sin(bob)) * .014 - (p.cd > .3 && kick <= 0 ? .05 : 0), -.62 + kick * .1); hand.rotation.x = kick * (G.melee.has(view) ? -.9 : .22);
  }
  function model(w) { const o = G.weaponMesh(w), g = new THREE.Group(), b = new THREE.Box3().setFromObject(o), s = b.getSize(new THREE.Vector3()), c = b.getCenter(new THREE.Vector3()), k = .42 / (s.x + s.y + s.z + .01);
    o.position.sub(c); g.add(o); g.scale.setScalar(k); g.rotation.y = Math.PI - .25; G.GFX.stylize(g, undefined, false); g.traverse(q => { q.castShadow = false; }); return g; }

  // ---------- HUD ----------
  function hud(p) {
    const k = Math.max(0, Math.min(1, p.hp / (p.maxHp || 1))), S = G.SURV, W = G.WEAPONS;
    put(el.hp, '--k', k.toFixed(3)); put(el.hp, '--c', `hsl(${Math.round(k * 120)} 85% 48%)`); put(el.hp.children[1], 'text', `${Math.max(0, Math.ceil(p.hp))} / ${Math.round(p.maxHp)}`); put(el.hp.children[2], 'text', '♥'.repeat(Math.max(0, Math.min(12, p.lives))));
    put(el.low, '.on', k < .25 && !p.dead);
    const full = p.spF >= 1 && !(p.spOn > 0); put(el.sp, '--k', (p.spOn > 0 ? 1 : Math.min(1, p.spF || 0)).toFixed(2)); put(el.sp, '.full', full); put(el.sp, '.act', p.spOn > 0);
    put(el.sp.children[1], 'text', p.spOn > 0 ? 'IN CORSO' : full ? 'SPECIALE PRONTA' : `SPECIALE ${Math.floor((p.spF || 0) * 100)}%`); put(el.sp.children[2], 'text', { pc: 'E', pad: 'L2', touch: '★' }[dev]);
    // arma del personaggio, ricarica e oggetto raccolto
    const def = W[p.def], cur = W[p.weapon], it = p.weapon !== p.def; pic(el.gun.querySelector('img'), p.def); put(el.gun.children[1], 'text', def.label); put(el.gun, '.off', it);
    put(el.cd, 'stroke-dashoffset', String(Math.round(100 * Math.max(0, Math.min(1, p.cd / cur.cd)))));
    put(el.item, '.on', it); if (it) { pic(el.item.children[0], p.weapon); put(el.item.children[1], 'text', cur.label); put(el.item.children[2], 'text', String(p.ammo)); put(el.item.children[2], '.few', p.ammo <= Math.max(1, cur.ammo * .25)); }
    // ondata, alieni rimasti (in campo e in arrivo), uccisi in tutta la partita
    const left = S.queue.length + G.minions.filter(m => !m.dead && !m.clone).length; put(el.wave.children[1], 'text', String(S.wave)); put(el.left, 'text', S.wave && left ? `👽 rimasti ${left}` : `⏳ prossima tra ${Math.ceil(Math.max(0, S.brk))} s`); put(el.kill, 'text', `💀 uccisi ${p.st.aliens || 0}`);
    if (S.wave !== wave) { wave = S.wave; if (wave) { el.big.textContent = `Ondata ${wave}`; el.big.classList.remove('on'); void el.big.offsetWidth; el.big.classList.add('on'); } }
    put(el.cross, '--s', `${(5 + spread * 11).toFixed(1)}px`); put(el.cross, '.off', tp > .5); put(el.lock, '.on', !G.touch && !locked() && !G.busy && dev !== 'pad');
    compass(p); boost(p);
  }
  function pic(img, w) { if (img.dataset.w === w) return; img.dataset.w = w; const key = 'fps_' + w; img.dataset.th = key; const src = G.thumbOf(key, () => G.GFX.stylize(G.weaponMesh(w), undefined, false)); if (src) img.src = src; else img.removeAttribute('src'); }
  // bussola: solo oggetti a terra, slot machine e personaggi degli eventi
  function compass(p) {
    const head = (180 - F.yaw * RAD + 360) % 360, L = [...G.items.filter(i => i.own === undefined).map(i => [i, ITEM_IC[i.w] || '📦', i.x, i.z]), ...G.spotsOfInterest()];
    [...el.strip.children].forEach((e, i) => place(e, i * 15 - head)); const seen = new Set();
    for (const [key, ic, x, z] of L) { seen.add(key); let m = marks.get(key); if (!m) { m = document.createElement('span'); m.textContent = ic; el.marks.append(m); marks.set(key, m); } place(m, Math.atan2(x - p.x, -(z - p.z)) * RAD - head); }
    for (const [key, m] of marks) if (!seen.has(key)) { m.remove(); marks.delete(key); }
  }
  function place(e, d) { d = ((d + 540) % 360) - 180; const on = Math.abs(d) < COMPASS; if (e._on !== on) { e._on = on; e.style.display = on ? '' : 'none'; } if (on) { e.style.left = `${(50 + d * DEG).toFixed(2)}%`; e.style.opacity = Math.min(1, (COMPASS - Math.abs(d)) / 14).toFixed(2); } }
  // boost raccolti: un rigo per tipo col totale; se cresce, il rigo lampeggia. Quelli a tempo mostrano i secondi e spariscono alla fine
  function boost(p) {
    const T = new Map(), base = G.CHARS[p.ci].hp, mul = (n, k) => T.set(n, (T.get(n) || 1) * k), add = (n, k) => T.set(n, (T.get(n) || 0) + k);
    for (const [, n] of p.ups || []) { let m; if (m = n.match(/^(\S+) \+(\d+)%$/)) mul(m[1], 1 + m[2] / 100); else if (m = n.match(/^\+(\d+) vita massima$/)) T.set('Vita massima', (T.get('Vita massima') || 1) + m[1] / base);
      else if (n === '+1 vita') add('Vite in più', 1); else if (n.startsWith('2 robottini')) add('Robottini', 2); else if (n.startsWith('Invincibile') && p.invT > 0) T.set('Invincibile', `${Math.ceil(p.invT)} s`); else if (n.startsWith('Fiamma viola') && p.rageTimer > 0) T.set('Fiamma viola', `${Math.ceil(p.rageTimer)} s`); }
    if (p.boostT > 0) mul('Velocità', 1.05);   // caffe', panino e simili
    for (const [n, val] of T) { let b = boosts[n]; if (!b) { const e = document.createElement('div'); e.innerHTML = `<i>${BOOST_IC[n] || '⭐'}</i><span>${n}</span><b></b>`; el.boost.append(e); b = boosts[n] = { e, val: 0 }; }
      if (b.val === val) continue; const up = typeof val === 'number' ? val > b.val : !b.val; b.val = val; b.e.lastChild.textContent = typeof val !== 'number' ? val : n === 'Vite in più' || n === 'Robottini' ? `+${val}` : `+${Math.round((val - 1) * 100)}%`;
      if (up) { b.e.classList.remove('new'); void b.e.offsetWidth; b.e.classList.add('new'); } }
    for (const n in boosts) if (!T.has(n)) { boosts[n].e.remove(); delete boosts[n]; }
  }
  F.frame = dt => { const p = G.me; if (!F.on || !p.st) return; camera(p, dt); hud(p); };
  return F;
}
