// Quanto costa un fotogramma: fotogrammi al secondo senza limite, millisecondi di JavaScript, chiamate di disegno e triangoli. Uso: node test/velocita.mjs [filtro]
// Va lanciato da solo: altri programmi che usano la scheda video falsano i numeri. Variabili: GPU, Q=012 (qualita' da misurare), W e H (misura della finestra)
process.env.FPS = '1';
const { serve, chrome, page, sleep } = await import('./browser.mjs'); const flt = process.argv[2] || '', srv = await serve(), c = await chrome();
const calm = 'itemTimer=1e9;SURV.brk=1e9;players.forEach(p=>{p.invT=1e9;p.lives=99;});', al = 'for(let k=0;k<18;k++){const [x,z]=bossFree(W/2+Math.cos(k)*6,H/2+Math.sin(k)*4,.45);spawnMinion(x,z,"kbs"[k%3]).hp=1e6;}';
const SC = [['Deathmatch in 8', { mode: 'ffa', map: 'stone', n: 8, pick: [0, 1, 2, 3, 4, 5, 6, 7] }, calm + 'cdT=0;'], ['Sopravvivenza, 18 alieni', { mode: 'survival', map: 'valzombie', n: 2, pick: [9, 24] }, calm + al],
  ['Neve a Go Go, 18 alieni', { mode: 'survival', map: 'neveagogo', n: 2, pick: [9, 24] }, calm + al], ['Bianco Natale in 8', { mode: 'ffa', map: 'bianconatale', n: 8, pick: [0, 1, 2, 3, 4, 5, 6, 7] }, calm + 'cdT=0;'],
  ['Esplosioni', { mode: 'survival', map: 'morioh', n: 2, pick: [3, 10] }, calm + al + 'window.__x=setInterval(()=>{for(let k=0;k<6;k++)fxAdd(W/2+Math.random()*8-4,H/2+Math.random()*8-4,1.6,0xff9800);},60);'], ['Prima persona', { mode: 'fps', map: 'mungi', n: 1, pick: [13] }, calm + al + 'renderer.domElement.requestPointerLock=()=>{};']].filter(s => s[0].includes(flt));
const p = await page(c.port, `http://127.0.0.1:${srv.address().port}/`, { w: +(process.env.W || 1920), h: +(process.env.H || 1080) });
await p.ev(`titleClose();qAuto=false;window.__L=0;window.__N=0;{const r=window.requestAnimationFrame.bind(window);window.requestAnimationFrame=f=>r(f.name==='loop'?t=>{const a=performance.now();f(t);window.__L+=performance.now()-a;window.__N++;}:f);}typeof FRAME_MIN!=='undefined'&&(FRAME_MIN=0);1`);
for (const [n, m, pre] of SC) for (const q of process.env.Q || '012') {
  await p.ev(`clearInterval(window.__x);if(started)backToMenu();setQuality(${q});Object.assign(menu,{teams:null},${JSON.stringify(m)});startGame();cdT=0;paused=false;${pre}1`); await sleep(1500);
  const R = JSON.parse(await p.ev(`(async()=>{const f0=renderer.info.frame,t0=performance.now();window.__L=window.__N=0;await new Promise(r=>setTimeout(r,2500));const s=(performance.now()-t0)/1000,i=renderer.info.render;return JSON.stringify({fps:Math.round(__N/s),js:+(__L/__N).toFixed(2),disegni:i.drawCalls,k:Math.round(i.triangles/1000)})})()`));
  console.log(n.padEnd(26), ['BASSA', 'MEDIA', 'ALTA '][q], String(R.fps).padStart(4), 'fps ', R.js.toFixed(2).padStart(5), 'ms JS ', String(R.disegni).padStart(4), 'disegni ', R.k + 'k triangoli');
}
if (p.errors.length) console.log(p.errors.slice(0, 3)); await c.close(); srv.close(); process.exit(0);
