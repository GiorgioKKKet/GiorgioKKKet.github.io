// Esegue scenari nel gioco e stampa ok / FAIL con errori e avvisi. Uso: node test/gioco.mjs <scenari.json> [cartella screenshot]
// Variabili: Q=0|1|2 qualita' (predefinita 2) · GPU=gl|webgpu|soft · CHROME=percorso · ROOT=altra cartella del gioco
import fs from 'node:fs'; import path from 'node:path'; import { serve, chrome, page, sleep, ROOT } from './browser.mjs';
const [, , SCEN, OUT = path.join(ROOT, 'test/out')] = process.argv, Q = process.env.Q ?? '2';
const srv = await serve(), c = await chrome(); let bad = 0;
const open = async () => { const p = await page(c.port, `http://127.0.0.1:${srv.address().port}/`); await p.ev(`titleClose();${Q === 'auto' ? '' : `qAuto=false;setQuality(${+Q});`}1`); return p; };
try {
  const p = await open(); if (p.errors.length) { bad++; console.log('FAIL caricamento', p.errors); }
  for (const s of JSON.parse(fs.readFileSync(SCEN, 'utf8'))) {
    const e0 = p.errors.length, w0 = p.warns.length; let post, st = {}, fail = '';
    try {
      if (s.mode) await p.ev(`(()=>{ if(started) backToMenu(); down.clear(); Object.assign(menu,{mode:${JSON.stringify(s.mode)},map:${JSON.stringify(s.map)},n:${s.n},teams:${JSON.stringify(s.teams || null)},pick:${JSON.stringify(s.pick)}});
        startGame(); cdT=0; ${s.fire ? "['KeyQ','Enter','KeyU','Numpad0'].forEach(k=>down.add(k));" : ''} return 1; })()`);
      const t0 = s.mode ? await p.ev('matchT') : -1;
      if (s.pre) await p.ev(s.pre);
      for (let k = 0, n = Math.max(1, Math.round((s.secs ?? 1.5) * 4)); k < n; k++) { if (s.during) await p.ev(s.during); await sleep(250); }
      if (s.shot) await p.shot(path.join(OUT, s.shot + '.png'));
      if (s.post) post = await p.ev(s.post);
      st = JSON.parse(await p.ev('JSON.stringify({t:+matchT.toFixed(1),mapKey,vivi:players.filter(q=>q.active&&!q.dead).length,nemici:minions.length})'));
      if (s.mode && !s.ferma && !(st.t > t0)) fail = 'il tempo di gioco e\' fermo';
      if (s.expect && !(await p.ev(s.expect))) fail = 'non vero: ' + s.expect;
    } catch (e) { fail = e.message.slice(0, 500); }
    const er = p.errors.slice(e0), wa = [...new Set(p.warns.slice(w0))]; if (er.length || fail) bad++;
    console.log(er.length || fail ? 'FAIL' : 'ok  ', s.name || `${s.mode}/${s.map}/${s.pick}`, JSON.stringify(st), post ?? '', fail, er.length ? [...new Set(er)].slice(0, 4) : '', wa.length ? wa.slice(0, 3) : '');
  }
} catch (e) { bad++; console.log('ERRORE', e.stack); }
await c.close(); srv.close(); console.log(bad ? `${bad} problemi` : 'tutto ok'); process.exit(bad ? 1 : 0);
