// Partita in rete: una pagina fa da host (PC), l'altra da telefono. Il collegamento PeerJS e' sostituito da un BroadcastChannel,
// quindi il test non usa internet: controlla i messaggi del gioco, non l'aggancio PeerJS.   node test/rete.mjs [cartella]   (MAPPE=mola,ship: solo quelle)
import path from 'node:path';
import { serve, chrome, page, sleep, ROOT } from './browser.mjs';
const OUT = process.argv[2] || path.join(ROOT, 'test/out'), srv = await serve(), c = await chrome(), url = `http://127.0.0.1:${srv.address().port}/`;
const host = await page(c.port, url), tel = await page(c.port, url, { w: 844, h: 390, dpr: 2, touch: true });
for (const p of [host, tel]) await p.send('Emulation.setFocusEmulationEnabled', { enabled: true });
const CONN = (io, oi) => `window.__c=(()=>{ const out=new BroadcastChannel('${io}'), inn=new BroadcastChannel('${oi}'), h={}; const c={peer:'prova',open:true,on(e,f){(h[e]??=[]).push(f)},send(d){out.postMessage(JSON.parse(JSON.stringify(d)))},close(){},go(e,d){(h[e]||[]).forEach(f=>f(d))}}; inn.onmessage=m=>c.go('data',m.data); return c; })();`;
let bad = 0; const ok = (n, v, x = '') => { if (!v) bad++; console.log(v ? 'ok  ' : 'FAIL', n, x); };
const until = async (p, e, ms = 8000) => { const t = Date.now(); while (Date.now() - t < ms) { if (await p.ev(e)) return true; await sleep(60); } return false; };
await tel.ev(`titleClose();${CONN('t2h', 'h2t')}NET.conn=__c;NET.client=true;__c.on('data',clientData);1`);
await host.ev(`titleClose();NET_ROLE='host';NET.host=true;NET.ev=[];NET.code='TEST';${CONN('h2t', 't2h')}hostConn(__c);__c.go('open');1`);
ok('il telefono riceve il posto', await until(tel, 'NET.slot===1'));
for (const [mode, map, n, pre] of [['ffa', 'mola', 2, ''], ['ffa', 'ship', 8, ''], ['ffa', 'bianconatale', 2, ''], ['survival', 'mungi', 2, 'SURV.wave=9;SURV.brk=.1;'], ['survival', 'neveagogo', 2, 'SURV.brk=99;NPC.t=1;'], ['basket', 'beach', 2, '']].filter(q => !process.env.MAPPE || process.env.MAPPE.split(',').includes(q[1]))) {
  await host.ev(`(()=>{if(started)backToMenu();Object.assign(menu,{mode:'${mode}',map:'${map}',n:${n},teams:null,pick:[2,16,17,4,10,13,14,9].slice(0,${n})});startGame();cdT=0;${pre}return 1})()`);
  ok(`${map}: il telefono entra in partita`, await until(tel, `NET.view&&mapKey==='${map}'&&players[1].active`));
  const x0 = await host.ev('players[1].x+","+players[1].z');
  await tel.ev(`window.__i=setInterval(()=>__c.send({k:'i',mx:${mode === 'basket' ? '-1' : '.7'},mz:.7,fire:1,aim:1,aa:1,tap:0,sp:0,pa:0,da:0,em:-1,emN:0}),50);1`); await sleep(1500);
  await tel.shot(path.join(OUT, `rete_${map}_telefono.png`)); await host.shot(path.join(OUT, `rete_${map}_host.png`));
  ok(`${map}: il telefono muove il suo personaggio`, await host.ev('players[1].x+","+players[1].z') !== x0); await tel.ev('clearInterval(__i);1');
  if (map === 'bianconatale') {   // carrelli: il telefono vede gli stessi posti dell'host, ci viaggia sopra e scende con lo scatto
    await sleep(400); await host.ev(`players[1].invT=1e9;CARRELLI.seat(players[1],2);1`); ok('carrello: il telefono ci sale', await until(tel, 'players[1].cart===2')); await sleep(1200);
    const at = p => p.ev(`JSON.stringify(CARRELLI.state.at.map(c=>[c.x,c.z]))`), [A, B] = (await Promise.all([at(host), at(tel)])).map(JSON.parse); ok('carrelli: stesse posizioni', A.every((q, i) => Math.hypot(q[0] - B[i][0], q[1] - B[i][1]) < 1.2), JSON.stringify([A, B]).slice(0, 160));
    ok('carrello: il personaggio sta sopra', await tel.ev(`Math.hypot(players[1].x-CARRELLI.state.at[1].x,players[1].z-CARRELLI.state.at[1].z)<.1&&players[1].mesh.userData.gy>.3`)); await tel.shot(path.join(OUT, 'rete_carrello_telefono.png'));
    await tel.ev(`__c.send({k:'i',mx:0,mz:0,fire:0,aim:0,aa:0,tap:0,sp:0,pa:0,da:7,em:-1,emN:0});1`); ok('carrello: lo scatto dal telefono fa scendere', await until(tel, '!players[1].cart') && await host.ev('!players[1].cart'));
  }
  if (map === 'neveagogo') {   // Babbo Natale, cappelli e palle di neve si vedono anche dal telefono
    ok('Babbo Natale sul telefono', await until(tel, 'NPC.on>0&&NPC.m?.visible'));
    await host.ev(`{const p=players[1],m=spawnMinion(p.x+3,p.z,'s',5);p.invT=1e9;m.spd=0;m.atkT=.2;}1`); ok('palle di neve e cappelli sul telefono', await until(tel, `projectiles.some(b=>b.s===PROJ.snowb)&&!!MIN_TPL.sh&&!MIN_TPL.s`)); await tel.shot(path.join(OUT, 'rete_neve_telefono.png')); await host.ev('alienClear();1');
  }
  if (map === 'mungi') {   // boss nella seconda fase: il telefono deve rifare il modello nuovo e vedere aiutanti, poteri e copie
    await host.ev(`SURV.queue.length=0;alienClear();players.forEach(p=>p.active&&(p.maxHp=p.hp=90000));for(const k of ['napoli','carciofo','caimano','calamaro','cactus','orso','kong']){const [x,z]=bossFree(4+Math.random()*(W-8),4+Math.random()*(H-8),1),m=spawnBoss(k,x,z,10);m.hp=m.hp0*.45;}1`);
    ok('boss: seconda fase sul telefono', await until(tel, `minions.filter(m=>m.f2).length>=7&&minions.filter(m=>m.type==='u').length===2&&minions.filter(m=>m.type==='i').length===5&&minions.some(m=>m.pw>0)&&OILMAP.k==='honey'`, 20000), await tel.ev(`minions.map(m=>m.type+(m.f2?'*':'')+(m.pw?'!':'')).join(' ')+' '+OILMAP.k`));
    await sleep(1500); await tel.shot(path.join(OUT, 'rete_boss_telefono.png')); await host.ev('alienClear();1');
  }
  if (mode === 'basket') {   // il pulsante SKILL del telefono: l'host fa partire la skill, il telefono vede posa e stamina
    await until(host, 'NET.rin[1].sk>0&&!(players[1].dashT>0)'); await sleep(300); await host.ev(`BK.pause=0;players[1].bkSt=1;bkGive(players[1]);1`); await tel.ev(`document.getElementById('tSk').dispatchEvent(new PointerEvent('pointerdown',{bubbles:true,cancelable:true}));1`);
    ok('basket: skill dal telefono', await until(tel, 'players[1].bkSk?.k===0&&players[1].bkSt<.7'), await tel.ev('players[1].bkSt'));
    ok('basket: il pulsante SKILL si vede', await tel.ev(`getComputedStyle(document.getElementById('tSk')).display==='block'`));
    await tel.shot(path.join(OUT, 'rete_skill_telefono.png'));
  }
  await sleep(400); const d = await Promise.all([host, tel].map(p => p.ev('JSON.stringify(players.filter(p=>p.active).map(p=>[p.ci,+p.x.toFixed(1),+p.z.toFixed(1)]))'))), [a, b] = d.map(JSON.parse);
  ok(`${map}: stessi giocatori e posizioni`, a.length === b.length && a.every((p, i) => p[0] === b[i][0] && Math.hypot(p[1] - b[i][1], p[2] - b[i][2]) < 1.2), d.join(' | ').slice(0, 160));
}
await host.ev('backToMenu();1'); ok('a fine partita il telefono torna in attesa', await until(tel, '!NET.view'));
for (const [n, p] of [['host', host], ['telefono', tel]]) ok(`nessun errore: ${n}`, !p.errors.length, p.errors.slice(0, 3).join(' ; ').slice(0, 600));
console.log(bad ? bad + ' problemi' : 'tutto ok'); await c.close(); srv.close(); process.exit(bad ? 1 : 0);
