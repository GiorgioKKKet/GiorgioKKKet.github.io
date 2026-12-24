// Sopravvivenza FPS con comandi veri: mouse e tastiera sul PC, dita sul telefono; controlla anche che i pulsanti non coprano l'HUD. Uso: node test/fps.mjs [cartella screenshot]
import path from 'node:path'; import { serve, chrome, page, sleep, ROOT } from './browser.mjs';
const OUT = process.argv[2] || path.join(ROOT, 'test/out'), srv = await serve(), url = `http://127.0.0.1:${srv.address().port}/`; let bad = 0;
const ok = (n, v, extra = '') => { if (!v) bad++; console.log(v ? 'ok  ' : 'FAIL', n, extra); };
const START = `titleClose();qAuto=false;setQuality(1);Object.assign(menu,{mode:'fps',map:'morioh',n:1,teams:null,pick:[3]});startGame();cdT=0;itemTimer=1e9;MORE.tonT=1e9;SURV.brk=99;players[0].invT=1e9;1`;
async function pc(c) {
  const p = await page(c.port, url, { w: 1366, h: 768 }), mouse = (type, x, y, o = {}) => p.send('Input.dispatchMouseEvent', { type, x, y, button: 'none', ...o }), key = (type, code, k) => p.send('Input.dispatchKeyEvent', { type, code, key: k, windowsVirtualKeyCode: k.toUpperCase().charCodeAt(0) });
  await p.ev(START); await sleep(200); ok('PC: la partita parte senza pausa', !(await p.ev('paused')));
  await mouse('mouseMoved', 600, 400); await mouse('mousePressed', 600, 400, { button: 'left', buttons: 1, clickCount: 1 }); await mouse('mouseReleased', 600, 400, { button: 'left', clickCount: 1 }); await sleep(1300);
  const lock = await p.ev('document.pointerLockElement===renderer.domElement'); ok('PC: il clic aggancia il mouse', lock);
  if (lock) { const y0 = await p.ev('FPS.yaw'); for (let k = 1; k < 6; k++) await mouse('mouseMoved', 600 + k * 40, 400); await sleep(100); const y1 = await p.ev('FPS.yaw'); ok('PC: il mouse gira lo sguardo a destra', Math.sin(y1 - y0) < -.05, `${y0.toFixed(2)} -> ${y1.toFixed(2)}`); }
  const a = JSON.parse(await p.ev('JSON.stringify([players[0].x,players[0].z,FPS.yaw])')); await key('keyDown', 'KeyW', 'w'); await sleep(500); await key('keyUp', 'KeyW', 'w');
  const b = JSON.parse(await p.ev('JSON.stringify([players[0].x,players[0].z])')), d = [b[0] - a[0], b[1] - a[1]], l = Math.hypot(...d); ok('PC: W va dove si guarda', l > .5 && (d[0] * Math.sin(a[2]) + d[1] * Math.cos(a[2])) / l > .7, l.toFixed(2));
  await key('keyDown', 'KeyD', 'd'); await sleep(300); await key('keyUp', 'KeyD', 'd'); const e = JSON.parse(await p.ev('JSON.stringify([players[0].x,players[0].z])')), r = [e[0] - b[0], e[1] - b[1]]; ok('PC: D va a destra', -r[0] * Math.cos(a[2]) + r[1] * Math.sin(a[2]) > .15);
  const s0 = await p.ev('players[0].st.shots'); await mouse('mousePressed', 700, 400, { button: 'left', buttons: 1, clickCount: 1 }); await sleep(700); await mouse('mouseReleased', 700, 400, { button: 'left', clickCount: 1 }); ok('PC: clic sinistro spara', await p.ev('players[0].st.shots') > s0);
  await p.ev('players[0].spF=1;1'); await key('keyDown', 'KeyE', 'e'); await sleep(250); await key('keyUp', 'KeyE', 'e'); ok('PC: E lancia la speciale', await p.ev('players[0].spOn>0'));
  if (lock) { await p.ev('document.exitPointerLock();1'); await sleep(200); ok('PC: mouse liberato = pausa', await p.ev('paused')); }
  await p.ev('paused=false;1'); await sleep(150); await p.ev('backToMenu();1'); await sleep(300); ok('PC: tornando al menu la prima persona si spegne', await p.ev('!FPSM&&!FPS.on&&!document.body.classList.contains("fps")&&!scene.fog'));
  await p.ev(`Object.assign(menu,{mode:'survival',map:'morioh',n:1,pick:[3]});startGame();cdT=0;1`); await sleep(600); await p.shot(path.join(OUT, 'fps_dopo.png')); ok('PC: poi la Sopravvivenza normale mostra il personaggio', await p.ev('players[0].mesh.visible&&!FPSM'));
  ok('PC: nessun errore', !p.errors.length, p.errors.slice(0, 3).join('\n'));
}
async function phone(c, w, h) {
  const p = await page(c.port, url, { w, h, dpr: 2, touch: true }), T = `telefono ${w}x${h}:`, touch = (type, pts) => p.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map(([x, y, id]) => ({ x, y, id })) });
  const at = id => p.ev(`(()=>{const r=document.getElementById('${id}').getBoundingClientRect();return [r.x+r.width/2,r.y+r.height/2,r.width]})()`);
  await p.ev(START); await sleep(500); const st = 'JSON.stringify([players[0].x,players[0].z,FPS.yaw,players[0].st.shots])', s0 = JSON.parse(await p.ev(st)), L = [110, h - 100, 1], R = [w * .62, h * .45, 2];
  await touch('touchStart', [L]); await touch('touchStart', [L, R]); for (let k = 1; k < 8; k++) await touch('touchMove', [[L[0], L[1] - k * 7, 1], [R[0] + k * 9, R[1], 2]]); await sleep(500); await p.shot(path.join(OUT, `fps_tel_${w}.png`)); await touch('touchEnd', []); const s1 = JSON.parse(await p.ev(st));
  ok(T, Math.hypot(s1[0] - s0[0], s1[1] - s0[1]) > .4, 'la levetta muove'); ok(T, Math.sin(s1[2] - s0[2]) < -.05, 'il dito a destra gira lo sguardo');
  const F = await at('tFire'); await touch('touchStart', [[F[0], F[1], 3]]); await sleep(700); await touch('touchEnd', []); ok(T, F[2] > 0 && await p.ev('players[0].st.shots') > s1[3], 'il pulsante spara');
  await p.ev('players[0].spF=1;1'); await sleep(200); const S = await at('tSp'); await touch('touchStart', [[S[0], S[1], 4]]); await touch('touchEnd', []); await sleep(250); ok(T, await p.ev('players[0].spOn>0'), 'il pulsante lancia la speciale');
  // HUD pieno: oggetto in mano e tutti i boost
  await p.ev(`spEnd(players[0]);players[0].spOn=0;const q=players[0];q.spF=1;q.weapon='bazooka';q.ammo=1;q.lives=4;SURV.wave=12;q.ups=[['c','Danno +5%'],['r','Velocità +7%'],['v','Portata +10%'],['r','+20 vita massima'],['x','+1 vita']];1`); await sleep(2600); await p.shot(path.join(OUT, `fps_tel_${w}_pieno.png`));
  const over = await p.ev(`(()=>{const B=e=>e.getBoundingClientRect(),vis=e=>{const r=B(e);return r.width>0&&getComputedStyle(e).display!=='none'},A=['tFire','tSp','tDash','tPause','stL'].map(i=>document.getElementById(i)).filter(vis),H=['.f-tl','.f-bl','.f-br','.f-comp','.f-boost'].map(q=>document.querySelector('#fps '+q)).filter(vis),o=[];const hit=(a,b)=>a.left<b.right-1&&b.left<a.right-1&&a.top<b.bottom-1&&b.top<a.bottom-1;
    H.forEach((h,i)=>{A.forEach(a=>{if(hit(B(a),B(h)))o.push(a.id+' su '+h.className)});H.slice(i+1).forEach(k=>{if(hit(B(k),B(h)))o.push(k.className+' su '+h.className)});const r=B(h);if(r.left<-1||r.top<-1||r.right>innerWidth+1||r.bottom>innerHeight+1)o.push(h.className+' fuori')});return o.join(', ')})()`);
  ok(T, !over, 'i comandi non coprono l\'HUD ' + over); ok(T, !p.errors.length, 'nessun errore ' + p.errors.slice(0, 3).join('\n'));
}
// ognuno nel suo Chrome: le schede in secondo piano non disegnano. Dopo 50 secondi si chiude comunque
const run = async (n, f) => { const c = await chrome(); try { await Promise.race([f(c), sleep(50000).then(() => { throw new Error('troppo lento'); })]); } catch (e) { ok(n + ' interrotto', false, e.stack); } await c.close(); };
await Promise.all([run('PC', pc), run('844', c => phone(c, 844, 390)), run('667', c => phone(c, 667, 375))]); srv.close(); console.log(bad ? `${bad} problemi` : 'tutto ok'); process.exit(bad ? 1 : 0);
