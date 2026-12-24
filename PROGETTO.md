# Bilocale Deathmatch

Gioco d’azione in 3D nel browser, da 1 a 8 giocatori sullo stesso schermo (tastiera e pad) oppure in rete con i telefoni. Personaggi, mappe e boss sono ispirati al gruppo di amici e a posti veri (Valenzano, Mola, Bari, Scampia…). Si gioca su **https://giorgiokkket.github.io/** e si installa come app (PWA) su PC e telefono.

## Indice
- [Come si avvia](#come-si-avvia)
- [Struttura del progetto](#struttura-del-progetto)
- [Mappa del codice (src/game.js)](#mappa-del-codice-srcgamejs)
- [Modalità](#modalità)
- [Comandi](#comandi)
- [Personaggi](#personaggi)
- [Boss](#boss)
- [Mappe](#mappe)
- [Difendi la birra: Sexy Shop](#difendi-la-birra-sexy-shop)
- [Sopravvivenza: slot d’oro](#sopravvivenza-slot-doro)
- [Rete](#rete)
- [Grafica e prestazioni](#grafica-e-prestazioni)
- [Dati sensibili](#dati-sensibili)
- [Novità di questa versione](#novità-di-questa-versione)

## Come si avvia

- **Online:** basta aprire https://giorgiokkket.github.io/ (GitHub Pages pubblica la cartella così com’è).
- **In locale:** non c’è niente da compilare. Si avvia un piccolo server nella cartella (`python3 -m http.server`) e si va su `http://localhost:8000`. Aprire `index.html` con un doppio clic non funziona più: il gioco è un modulo JavaScript e i browser non caricano i moduli da `file://`.
- **Librerie:** three.js r187, incluso nel repository (`vendor/three`), con WebGPU e ripiego automatico su WebGL2; caratteri Lilita One e Nunito (`vendor/font`, licenza OFL); PeerJS 1.5.4 (jsDelivr, con unpkg come riserva) solo per il gioco in rete. Audio, texture e modelli sono tutti generati dal codice: non ci sono file di immagini o suoni.

## Struttura del progetto

| File | Cosa contiene |
|---|---|
| `index.html` | HTML, stile di base e import map (dice al browser dove trovare three.js) |
| `src/game.js` | Tutto il gioco, circa 10.000 righe |
| `src/grafica.js` | L'aspetto del gioco, scritto in TSL (il linguaggio degli shader di three.js): personaggi cartoon, acqua, erba, passaggio finale di colore |
| `src/natale.js` | Le due mappe di Natale: Bianco Natale (coi carrelli) e Neve a Go Go (con Babbo Natale e i cappelli degli alieni) |
| `src/fps.js`, `src/fps.css` | Sopravvivenza FPS: telecamera in prima persona, comandi e HUD. Le regole restano quelle di `game.js` |
| `src/stile.css` | Lo stile dell'interfaccia: caratteri, pulsanti, schede, HUD |
| `vendor/` | three.js r187, i suoi moduli aggiuntivi e i caratteri |
| `test/` | Test automatici in Chrome senza finestra (istruzioni in `test/README.md`) |
| `manifest.webmanifest`, `icons/` | Icone e manifest per installare il gioco come app |
| `cloudflare-worker/turn-worker.js` | Worker Cloudflare facoltativo che genera credenziali TURN temporanee (le chiavi stanno nel pannello di Cloudflare, non nel codice) |
| `Grafiche/` | Render di personaggi, boss, acquistabili di Difendi la birra, nemici e mappe, con draw call e triangoli di ciascuno (indice in `Grafiche/README.md`) |
| `strumenti/render-grafiche.mjs` | Rifà tutti i render e le misure: `node strumenti/render-grafiche.mjs` (serve Google Chrome) |
| `README.md` | Titolo del repository e rimando a questo file |
| `PROGETTO.md` | Questo documento |
| `ANALISI_THREEJS.txt` | Pro, contro e fattibilità del passaggio da three.js r128 all'ultima versione |
| `MappeNuove/`, `Nuove Grafiche Boss/`, `Personaggi nuovi/` | File di riferimento da cui sono stati presi mappe, boss e personaggi |

## Mappa del codice (src/game.js)

Il JavaScript è diviso in sezioni con intestazioni `// ===== NOME =====`, nell’ordine:

- **RETE (LAN): stato condiviso**: stato della partita in rete (`NET`), `NETON()` vero sul client che mostra la partita dell’host
- **CONFIG**: dimensioni della mappa, tasti dei giocatori (`KEYS`), vite, super sayan
- **SCENA / RENDERER**: renderer three.js, luci, telecamera ortografica inclinata
- **QUALITA' GRAFICA (adattiva)**: tre livelli (BASSA/MEDIA/ALTA), risoluzione dinamica che scende se gli fps calano; tasto G
- **AUDIO**: effetti e musiche sintetizzati con Web Audio (`SFX`)
- **TEXTURE PROCEDURALI / MATERIALI E PRIMITIVE**: `ctex`/`ctexR` disegnano le texture su canvas; `bx`, `cy`, `sp`, `ell` creano i blocchi
- **OTTIMIZZAZIONE**: `mergeStatic` fonde le mesh statiche: poche draw call per mappa e per personaggio
- **DATI MAPPE / MAPPE GIGANTI / MAPPE COOPERATIVE**: griglie di caselle, mobili e scenari di ogni mappa (`MAPS`)
- **COSTRUZIONE MAPPA**: `buildMap`: pavimento dipinto, muri, mobili, scenario
- **GIOCATORI**: classe `Player`: movimento, danni (`hurt`), rinascita, animazioni
- **PERSONAGGI**: tabella `CHARS` (vita, velocità, arma) e modelli voxel
- **BOSS**: modelli dei boss (pitone, Blattonoide…)
- **INPUT / COMANDI TOUCH**: tastiera, pad e joystick del telefono
- **ARMI / OGGETTI**: `WEAPONS`, proiettili `PROJ`, `spawn`, `updateProjectiles`
- **MOSSE SPECIALI**: tabella `SPECIALS`: si caricano facendo danni, si attivano con L2/E
- **SCATTO**: `dashTry`/`dashStep`, 3 caselle e 10 s di ricarica
- **BALLETTI**: emote con le frecce del pad
- **SLOT MACHINE D'ORO**: bonus della sopravvivenza (`SLOT_B`)
- **DIFENDI LA BIRRA**: Sexy Shop, costruzioni, bot alleati, Lino Sassanelli
- **BASKET**: campo scalabile, canestri, tiro con la barra, schiacciata
- **MENU / MENU COL CONTROLLER**: schermate di scelta; il riquadro del pad prende il colore del giocatore
- **EVENTI DELLE MAPPE**: T-rex, invasione aliena, Gianni a Mola…
- **HUD**: barre in alto dei soli giocatori in partita, col loro colore; potenziamenti della sopravvivenza
- **VALENZANO / MUNGIVACCA**: Goldbet e partita degli zombi (`BET`, `betShow`, `betMatchUpdate`, `betResolve`), Daniele Piccolo e il dipendente del McDonald's (`NPC`, `npcUpdate`); le mappe nuove stanno dopo `const MAPS` come `MAPS.valzombie`, `MAPS.mungi`, `MAPS.villaggio`, `MAPS.japigia`, `MAPS.parcogiochi`, coi punti speciali; quelle di Natale arrivano da `src/natale.js` (`makeNatale`) in `poi`
- **SOPRAVVIVENZA / DIFENDI LA TORRE**: ondate (`waveQueue`), boss ogni 5 ondate
- **BOSS DI "DIFENDI LA TORRE"**: `BOSSES`: modelli, attacchi (`think`), movimento con percorso per corpi grandi
- **SECONDA FASE DEI BOSS**: tabella `F2` (modello, velocità, attacchi e poteri di ogni boss trasformato)
- **SOPRAVVIVENZA FPS**: `makeFps(...)` passa a `src/fps.js` lo stato della partita; `weaponMesh` dà il modello dell'arma da mostrare
- **LOOP**: ciclo principale `loop(t)`, con il limite di fotogrammi (`FRAME_MIN`)
- **RETE: host e client**: PeerJS/WebRTC: l’host manda 20 istantanee al secondo, i client mandano i comandi

## Modalità

| Modalità | Descrizione |
|---|---|
| DEATHMATCH | Tutti contro tutti, da 2 a 8 giocatori, o a squadre 2 contro 2 (il fuoco amico fa metà danno): si sceglie appena entrati nella modalità. Poi si sceglie la regola. **A vite**: 4 a testa, vince l'ultimo che resta. **TCT**: vite infinite, con durata (3, 5, 8, 10 minuti o infinita) e uccisioni per vincere (15, 25, 40, 50 o infinite); una delle due deve avere un limite. |
| RE DELLA COLLINA | Tutti contro tutti, da 2 a 8 giocatori su tutte le mappe. Resta da solo dentro la zona dorata per fare punti: la zona si sposta ogni 30 s. Vince chi arriva a 60 punti. Vite infinite. |
| SOPRAVVIVENZA | Da 1 a 4 giocatori insieme (fino a 8 nelle mappe giganti) contro ondate di alieni sempre più forti, nelle sue quattro mappe: Morioh-cho, Valenzano, Mungivacca e Neve a Go Go. 4 vite a testa, niente fuoco amico; chi viene eliminato rientra da solo dopo 5 ondate. Ogni 4 ondate si cambia mappa. Quante ondate reggete? |
| 🎯 SOPRAVVIVENZA FPS | Da solo, in prima persona, nelle mappe della Sopravvivenza e con le stesse regole. PC, controller e telefono. |
| 📱 MOBILE · SOPRAVVIVENZA | Da solo, sul telefono, contro le ondate di alieni. Joystick sinistro per muoverti, joystick destro per mirare e sparare (trascina e tieni premuto); un tocco veloce a destra spara col mirino automatico. 4 vite. Si gioca in orizzontale. |
| 🍺 DIFENDI LA BIRRA | Da 1 a 4 giocatori insieme (fino a 8 nelle mappe giganti) difendono la bottiglia di birra al centro della mappa per 10 ondate, con un BOSS ogni 5. Si parte senza difese: ogni nemico ucciso dà monete 💰 da spendere al SEXY SHOP 💗 (alleati, Lino Sassanelli che riempie la birra, potenziamenti fino a 5 livelli, torrette, muretti, vulcani). Più giocatori, più nemici. 4 vite a testa: se la bottiglia si rompe, è un allagamento. |
| 📱 MOBILE · DIFENDI LA BIRRA | Da solo, sul telefono: difendi la bottiglia di birra per 10 ondate, coi boss e il Sexy Shop. Joystick sinistro per muoverti, destro per mirare e sparare; un tocco veloce a destra spara col mirino automatico. Fermati sulle piattaforme per torrette e alleati. 4 vite. |
| 🏀 BASKET | 1 contro 1, 2 contro 2 o 3 contro 3: BALLERS contro HOOPERS. Prendi la palla passandoci sopra; con la palla puoi solo passare o tirare (tieni premuto lo sparo e rilascia nella zona verde della barra). 2 punti da dentro l'arco, 3 da fuori. Nessuno muore e nessuno viene stordito: i colpi rallentano, e fanno perdere palla dopo 2 (personaggi veloci), 3 (medi) o 4 (lenti). La barra della stamina serve per lo scatto (un quarto) e per le skill di palleggio (un terzo): cinque skill diverse secondo la direzione della levetta, e durante una skill la palla non si può rubare. Il campo è più grande con più giocatori. Si vince a 21 punti o in vantaggio dopo 3 minuti. |

## Comandi

| Giocatore | Movimento | Sparo | Speciale | Scatto | Passaggio (basket) | Balletti |
|---|---|---|---|---|---|---|
| P1 | WASD | Q | E | Shift sinistro | F | 1-4 |
| P2 | Frecce | Invio | Shift destro | Fine | Ctrl destro | 7-0 |
| P3 | IJKL | U | O | H | Y | |
| P4 | Tastierino 8456 | Tastierino 0 | Tastierino + | Invio del tastierino | Tastierino , | |
| P5-P8 | solo pad o telefono | | | | | |

Pad: levetta sinistra per muoversi, levetta destra per mirare (spinta a fondo spara), R2/A per sparare, R1 per lo scatto, L2 per la speciale (sul telefono: pulsanti ★ e ⚡). Esc o Start: pausa · R: torna al menu · G: qualità grafica.

Skill di palleggio nel Basket: P1 C, P2 il tasto accanto a Shift destro, P3 N, P4 tastierino 9, △ sul pad, SKILL sul telefono.

Sopravvivenza FPS: WASD per muoversi, mouse per guardare, clic sinistro o Q per sparare, clic destro o E per la speciale, Shift o Spazio per lo scatto. Esc libera il mouse e mette in pausa. Pad: levetta destra per guardare, R2 spara, L2 speciale, R1 scatto. Telefono: levetta a sinistra, dito a destra per guardare, pulsanti ◎ ★ ⚡.

Carrelli di Bianco Natale: vai contro un carrello per salirci; da sopra ti giri e spari come sempre. Lo scatto ti fa saltare giù.

Ogni giocatore ha il suo colore: **P1 rosso, P2 blu, P3 verde, P4 giallo, P5 viola, P6 rosa, P7 marrone, P8 grigio**. Lo stesso colore è usato per l’anello sotto i piedi, per le barre in alto, per i nomi nei messaggi e per il riquadro che si muove nel menu col pad.

## Personaggi

| Personaggio | Vita | Velocità | Arma | Mossa speciale |
|---|---|---|---|---|
| **Sasso** | 120 | 1.15 | Due asce speculari, una per mano (Corta · 40 (15% critico 80)) | Trottola di collo: per 3 s gira in tondo col collo lunghissimo (4,6 caselle), colpendo chi è nel giro; si carica prima (300). |
| **Squalo delle Lamie** | 70 | 1.15 | Squalo di terra: va dritto dove miri, lascia il solco e azzanna (Lunga · 45 dove salta fuori, mira manuale) | Cavalca lo squalo di terra per 5 s: passa sotto a tutto e morde chi tocca (26 + spinta), niente sanguinamento. Lo squalo ha 100 di vita: i colpi vanno a lui. |
| **Giorgio** | 120 | 1.12 | Teste pelate infuocate: bruciano (Corta · 9 a fiammata (~76/s) + bruciatura) | Tre macchie d'inchiostro lucide (effetto liquido) verso i nemici vicini: schizzano e lasciano pozze d'inchiostro. Stessi danni di prima (34 ad area con bruciatura, 4 chiazze da 12/s per 3 s). |
| **Claudio** | 150 | 0.95 | Pugno che si sdoppia (Media · 22 a pugno, si sdoppia in 2 e rimbalza sui muri) | Diventa Hulk per 8 s: pugni giganti e rompe i mobili; alla fine resta senza maglietta. Intanto prende metà danno. |
| **Phorno** | 115 | 1 | Cosce di pollo fritte (Corta · 23 + scia d'olio che fa scivolare) | Olio su tutta la mappa per 5 s: tutti gli avversari scivolano. |
| **Piadelloski** | 120 | 1.05 | Serpenti arcobaleno (Lunga · 33 perforante) | Pioggia di serpenti: 6 piccoli serpenti arcobaleno velenosi cadono a caso sulla mappa e per 6 s inseguono e mordono (veleno); hanno 66 di vita l'uno. |
| **Luchino** | 110 | 1.05 | Pistola a raffica: 4 colpi uno dietro l'altro (Lunga · 19 ×4 a raffica) | Posto di blocco: due poliziotti e la sbarra; per 5 s attira i nemici vicini e li immobilizza, senza fare danno (come il Foot Locker di Piero). |
| **Uaims** | 220 | 0.9 | Due piedoni: uno dal cielo e uno sparato davanti (Media · 50 ad area dal cielo + 50 piede frontale) | Pioggia di piedi: 7 piedoni in punti casuali della mappa. |
| **Viki** | 120 | 1.28 | Nasone gigante (Corta · 50) | ZA WARDO: ferma il tempo per 3 s (si muove solo lei). |
| **IL** | 80 | 1.35 | Birra gigante (Media · 32) | Cannone di birra per 3,2 s. |
| **Azzone** | 200 | 0.82 | Angurie a pallettoni: 6 angurie ravvicinate a ventaglio (30°), medio raggio (Media · 16 ×6 a ventaglio (30°)) | Saltone in avanti: atterra con danno ad area (55, raggio 3, spinta e stordimento), come King Kong. Intoccabile in volo e fino a 0,6 s dopo l'impatto. |
| **Marcow** | 100 | 1.2 | Zucchine esplosive (Lunga · fino a 38 ad area) | Cavalca Travis (gattone grigio scuro) per 4 s: travolge chi gli sta intorno. Travis ha 120 di vita: i colpi vanno a lui. |
| **Pio el Fuego Ardente** | 140 | 0.85 | Tridente di Poseidone: lo lancia e fa un'onda (Media · 34 perforante + onda 15) | Bolla protettiva: invincibile per 3 s. |
| **Mastino Lavico** | 300 | 0.7 | Sputafuoco lavico (bruciatura) (Corta · 3 + bruciatura 20) | Sei mastini kamikaze. |
| **Sjew** | 130 | 1.38 | Shofar: soffio sonoro da vicino (Corta · 27 a cono largo) | Canzone di Sjew per 7 s: tutti gli altri ballano (niente armi, -40% velocità); Sjew e i suoi compagni invece possono attaccare. |
| **Olimpia** | 105 | 1.05 | Panzerotti: si attaccano e dopo 1 s esplodono di mozzarella filante (Media · fino a 42 ad area dopo 1 s) | Tempesta di quaglio e panzerotti per 6 s. |
| **Ida** | 95 | 1.15 | Frecce infuocate: bruciano (Lunga · 20 + bruciatura) | Tre frecce infuocate potenziate. |
| **MauEnel** | 120 | 1.25 | Saette che stordiscono per mezzo secondo (Lunga · 18 + stordisce mezzo secondo) | Vola sopra a tutti per 3,5 s, invincibile, e fulmina i nemici vicini. |
| **Muzungu** | 170 | 0.85 | Copertone: va e torna, lo devi riprendere per rilanciarlo (Lunga · 28 all'andata e al ritorno, copertone largo) | Arriva il TEMPESTA: autobus grigio con la scritta ai lati e sul tetto, 5 s, travolge e rompe i mobili. L’autobus ha 120 di vita (barra sopra): i colpi vanno a lui e se si distrugge la speciale finisce. |
| **Michele 7 di denari** | 190 | 0.82 | Anguria gigante tirata come una palla da bowling: travolge tutto (Media · 45 perforante, travolge e spinge) | Anguria gigante: più veloce del 50% e con il 30% di danno in più dell’attacco normale (59), rimbalza sui muri per 3 s. |
| **Piero** | 100 | 1.15 | Scarpe e solette: per ricaricare devi andare a riprenderle (Media · 36 · 3 scarpe (rosa, gialla, arcobaleno) da riprendere; senza: calzini) | Apre un Foot Locker che risucchia i nemici vicini. |
| **Il Bello** | 160 | 1.05 | Cerchio di bellezza tutto intorno, con posa sexy. Se vince balla la bachata (Corta · 24 tutto intorno) | Raffica di bellezza per 4 s: pugni velocissimi e +50% di vita, che svanisce a fine speciale. Intanto prende metà danno. |
| **L'Atleta** | 105 | 1.2 | Pallonata: tiro dritto e potente (Media · 30 tiro dritto) | Selfie: il flash stordisce (1,6 s) tutti i nemici intorno, in un raggio più largo (4,5). Si ricarica in fretta. |
| **Il Cuoco Fan di Hockey** | 110 | 1.1 | Tartarughe velocissime che rimbalzano sui muri (Media · 10, rimbalza 3 volte) | Motosega lunga 4,5 caselle che gli gira intorno per 6 s, e intanto corre più veloce. |
| **Il Divino e il Velociraptor** | 160 | 1.4 | Il raptor morde e graffia; a 60 hp muore e il Divino alza lo scudo dorato che respinge i colpi (Corta · 30 a morso (scudo dorato sotto i 60 hp)) | Ottiene una vita in più. |
| **Tuna** | 180 | 1.3 | Rutto: soffio a medio raggio finché tieni premuto (intanto è più lento) (Media · 7 a soffio (~58/s) finché tieni premuto) | Sale in piedi sul Fiorino e lo guida (3 s, investe chi trova: 18). Ripremendo la speciale salta giù: il Fiorino va a schiantarsi (45 a chi colpisce) ed esplode (l’esplosione non fa danni). Se non salta in tempo il Fiorino esplode da solo, senza danni, e Tuna resta stordito 1 s. |

Tutti caricano la mossa speciale col 30% di danni in meno rispetto a prima (`SP_NEED`). Chi raccoglie **il pezzo** (la busta trasparente con la farina) ce l'ha pronta subito.

Tutti hanno lo **scatto**: 3 caselle in un lampo, si ricarica in 10 secondi (icona 💨 nella barra in alto).

## Boss

Arrivano in Sopravvivenza e in Difendi la birra ogni 5 ondate, a rotazione (prima quelli mai visti). I boss a terra calcolano il percorso solo nei passaggi abbastanza larghi per loro e girano con dolcezza invece di scattare. Nuovi modelli (dai file in `Nuove Grafiche Boss/`): King Kong, orso punk, elefante, tricheco col jetpack, caimano (ora viola), cobra alato, pesce pagliaccio con le gambe, velociraptor arcobaleno.

| Boss | Dall’ondata | Vita base |
|---|---|---|
| ORSO PUNK A 4 BRACCIA | 5 | 1000 |
| RE DI NAPOLI | 5 | 1000 |
| KING KONG MUTANTE | 5 | 1200 |
| COBRA ALATO | 5 | 850 |
| SASSOFONO VOLANTE | 5 | 1100 |
| PESCE PAGLIACCIO CON LE GAMBE | 5 | 1150 |
| TRICHECO COL JETPACK | 5 | 1100 |
| CALAMARO ALBANESE | 5 | 1250 |
| BLATTONOIDE-9 | 10 | 1500 |
| CAIMANO LANCIAMISSILI | 5 | 1400 |
| NINJA CACTUS | 5 | 950 |
| STATUA DI FATOS | 10 | 1500 |
| CERBERO A TRE TESTE | 10 | 1500 |
| CARCIOFO MOSTRO | 10 | 1400 |
| ELEFANTE LANCIASCIMMIE | 15 | 1600 |
| VELOCIRAPTOR ARCOBALENO | 20 | 1200 |

**Seconda fase.** Al 50% della vita ogni boss si trasforma (il Sassofono al 5%, l'Elefante al 30%).

| Boss | Seconda fase |
|---|---|
| Orso punk | Ogni 10% di vita persa riempie la mappa di miele per 6 s: i giocatori rallentano, lui corre. |
| Re di Napoli | Scende dalla moto e lancia bombe giganti; i due amici sparano con le semiautomatiche. |
| King Kong | Diventa blu, sale sullo skateboard, fa trick e lancia i sassi molto più in fretta. |
| Cobra alato | Lancia nigiri e tacos senza fermarsi. |
| Sassofono | Si muove e attacca il 15% più in fretta. |
| Pesce pagliaccio | Parrucca bionda, rossetto e vestito a balze; spara uova dalla bocca a raffica. |
| Tricheco | Ogni 10% di vita persa ghiaccia la mappa per 5 s: scivolano tutti. |
| Calamaro albanese | Si alza sui tentacoli come un ragno e calpesta: si colpisce solo ai tentacoli. |
| Blattonoide | Ogni 10% di vita persa va a quattro zampe per 5 s: velocissimo, colpo pesante da vicino. |
| Caimano | Diventa un carro armato con le bandiere arcobaleno: lento, passa sopra a tutto. |
| Ninja cactus | Ogni 7% di vita persa diventa quattro ninja per 5 s: uno solo è quello vero. |
| Statua di Fatos | Un lanciarazzi al posto di un AK-47. |
| Cerbero | Lo squalo martello è lungo il triplo, il formaggio lascia chiazze che rallentano, le mele rimbalzano sui muri. |
| Carciofo | Fa crescere cinque piante piranha che sparano zucche. |
| Elefante | Lancia scimmie e gorilla molto più in fretta. |
| Velociraptor | Sputa palle di fuoco che bruciano a terra per 2 s. |

## Mappe

Ogni modalità ha le sue mappe: **Sopravvivenza** solo Morioh-cho, Valenzano, Mungivacca e Neve a Go Go; **Difendi la birra** solo Villaggio indiano, Japigia 45 e Parco giochi (la birra sta al centro della zona da difendere e il Sexy Shop è già nella mappa: a Parco giochi è la statua rosa con la scritta SEXY SHOP SIUM); **Basket** i suoi tre campi; **Deathmatch** e **Re della collina** tutte le altre, da 2 a 8 giocatori.

| Mappa | Modalità | Misure | Descrizione |
|---|---|---|---|
| IL BILOCALE | Deathmatch, Squadre, Re della collina | 30×20 | L'appartamento originale: soggiorno, cucina, corridoio, camera da letto, bagno e ripostiglio. |
| ETÀ DELLA PIETRA | Deathmatch, Squadre, Re della collina | 30×20 | Villaggio preistorico con capanne di pietra, auto a rulli, scheletro di mammut e catrame. Ogni 10-25 s un T-REX attraversa uno dei due sentieri a strisce: chi lo tocca muore all'istante! |
| PIANETA XENO | Deathmatch, Squadre, Re della collina | 30×20 | Arena aliena tonda: al centro una pozza di melma (ci si spara sopra, ma non ci si cammina), cristalli, astronave schiantata e due portali che teletrasportano da un lato all'altro. Ogni tanto arriva un'INVASIONE di alienini kamikaze. |
| ARREMBAGGIO | Deathmatch, Squadre, Re della collina | 30×20 | Due galeoni pirata in una baia, collegati da tre passerelle e da un isolotto col tesoro: duelli a distanza sopra l'acqua e corpo a corpo sulle passerelle. Nel 2v2 ogni squadra parte dalla propria nave. |
| PARCO AURORA | Deathmatch, Squadre, Re della collina | 30×20 | Il parco comunale di Via Cartesio a Valenzano, in proporzioni reali: campo da calcetto recintato, giochi per bambini, piazzale in ghiaia, giardino con piazzetta tonda e panchine curve, più parcheggio e Via Cartesio intorno. Gli alberi diventano trasparenti quando ci passi sotto. |
| COCKLAND | Deathmatch, Squadre, Re della collina | 30×20 | Piazza viola al neon con un pene gigante disegnato sul pavimento: palle a sinistra, asta coi pilastri, glande con la fontana a destra. Ogni tanto arriva la TEMPESTA DI QUAGLIO: una nuvola attraversa la mappa e fa piovere gocce bianche (il cerchio a terra avvisa dove cadono). Le chiazze che lasciano dimezzano la velocità di chi ci cammina sopra, alieni compresi. Nel 2v2: palle contro glande. |
| VILLA MARCONI | Deathmatch, Squadre, Re della collina | 30×20 | Il parco di Valenzano accanto all'ufficio postale giallo: parcheggi e strade intorno, vialetti in diagonale, anfiteatro coi gradoni (ci si spara sopra), campetto in erba, rudere in pietra e il parco calisthenics con le sbarre. |
| IPERMERCATO | Deathmatch, Squadre, Re della collina | 44×28 | Mappa gigante fino a 8 giocatori: corsie di scaffali, frigoriferi, banco salumi, casse e parcheggio. Ogni tanto i carrelli impazziti sfrecciano lungo una corsia: la striscia rossa ti avvisa. |
| PORTO DI BARI | Deathmatch, Squadre, Re della collina | 44×28 | Mappa gigante fino a 8 giocatori: il molo con la nave, le gru e le file di container colorati, con blocchi di cemento come ripari. Ogni tanto una gru molla un container dove c'è il segno rosso: chi ci sta sotto è spacciato. |
| SPEZZATO | Deathmatch, Squadre, Re della collina | 44×28 | Mappa gigante fino a 8 giocatori, dallo schizzo dello Spezzato: due prati divisi da Via del Parco. A sinistra il calcetto in terra rossa dentro la recinzione (6 varchi), altalena, scivolo e il laghetto (ci si spara sopra ma non si attraversa); a destra il campetto da pallavolo; intorno la piazza in porfido col bar, il chiosco e le auto parcheggiate. Quando la striscia rossa lampeggia sulla strada passa a tutta velocità una Panda verde del 2002 o una Golf modificata (ancora più veloce): chi viene preso perde 45 HP e finisce sul marciapiede. |
| MOLA · CASA DIROCCATA | Deathmatch, Squadre, Re della collina | 44×28 | Mappa gigante fino a 8 giocatori: la casa diroccata sul mare di Mola, senza tetto, con muri crollati, il frigo ribaltato, la fetta di speck gigante, il materasso e il divano. Il CAVO DELLA MORTE ogni tanto scarica l'alta tensione su chi gli sta vicino (il cerchio giallo segna la zona). Dalle crepe escono le SUPER BLATTE: resistono a quasi tutto, ma lo SPRAY PER BLATTE le secca al primo colpo. Attenti alla spiaggia: GIANNI, il pitone gigante, esce dal mare senza avvisare e si mangia chi ci trova (sennò un ombrellone o una palma). |
| MORIOH-CHO | solo Sopravvivenza | 76×34 | Una città bizzarra |
| VILLAGGIO AMAZZONICO | solo Basket | 30×20 | Solo per il Basket: un campo di terra battuta in mezzo alla foresta, tra capanne di paglia, il fiume e le torce. I tifosi del villaggio sulle panche di legno esultano a ogni canestro. |
| SPIAGGIA TROPICALE | solo Basket | 30×20 | Solo per il Basket: campo sulla sabbia davanti al mare, ombrelloni, palme e i venditori di cocco sullo sfondo. Il pubblico sui teli da mare esulta a ogni canestro. |
| STADIO TONY SPORT | solo Basket | 30×20 | Solo per il Basket: il campo sportivo comunale di Valenzano con due canestri al posto delle porte. Cartelloni pubblicitari, pista in terra battuta, tribuna rossa con la scritta TONY SPORT e il pubblico che esulta a ogni canestro. |
| VALENZANO | solo Sopravvivenza | 76×40 | Valenzano invasa dagli zombie: il Palazzetto, lo stadio Tony Sport, le rovine della Casa di Sasso, il Bar Piccolo coi neon, il Canalone e il Goldbet. Sopravvivi alle ondate tra fuochi e lampioni. |
| PARCO GIOCHI | solo Difendi la birra | 54×40 | Solo per Difendi la birra: un luna park di periferia col muro di cinta e quattro cancelli. La bottiglia sta dentro l'anello di muretto al centro; intorno montagne russe a otto, carosello, tiro al bersaglio, la Clown Face, la pozza verde putrida e la statua rosa di CR7 che fa il SIUM: è lei il Sexy Shop. |
| MUNGIVACCA | solo Sopravvivenza | 68×40 | Solo per Sopravvivenza: l'orda di zombie invade il centro commerciale. Il McDonald's col drive-thru, l'IKEA blu, il grande parcheggio, il parcheggio dei depravati e la strada rialzata del giro. |
| VILLAGGIO INDIANO | solo Difendi la birra | 46×38 | Solo per Difendi la birra: il villaggio indiano con le tende dipinte, i totem alle quattro porte della palizzata, i segnali di fumo, il campo di mais, l'orto e lo scheletro di gnu. La birra sta nella piazza centrale; il Sexy Shop è la tenda rosa. |
| JAPIGIA 45 | solo Difendi la birra | 44×40 | Solo per Difendi la birra: il quartiere Japigia di Bari dentro il muro a secco, con le palazzine popolari, la chiesa di San Luca, il parco, gli orti e il Sexy Shop da PMK. Gli alieni entrano dai quattro ingressi: difendi la birra al centro della piazza. |
| BIANCO NATALE | Deathmatch, Squadre, Re della collina | 44×32 | Mappa gigante fino a 8 giocatori: un villaggio sotto la neve con la casa di Babbo Natale, la casetta di panpepato, il cocktail bar e la miniera. Due carrelli girano sull'anello di binari e un terzo scende dalla montagna alla miniera. In cima si arriva dalle due scale. |
| NEVE A GO GO | solo Sopravvivenza | 58×45 | Il villaggio di Natale invaso dagli alieni: cinque casette di panpepato, la casa di Babbo Natale, il coffee shop, la miniera e il pupazzo gigante in piazza (solo scenografia: ci si passa attraverso). Gli alieni entrano dai due archi e dalla miniera. |

**Bianco Natale**: su ogni carrello sale un giocatore alla volta. Con qualcuno sopra i due dell'anello vanno il doppio più veloci. Quello della montagna aspetta in cima: parte quando ci sali, ti lascia davanti alla miniera, si butta nel buco e dopo due secondi e mezzo ricompare in cima. Un carrello vuoto sposta di lato chi sta sui binari, senza fargli danno. La montagna è solo più alta da vedere: colpi e distanze funzionano come sul piano.

**Neve a Go Go**: tutti gli alieni portano il cappello di Babbo Natale e quelli gialli tirano palle di neve al posto dell'acido (stesso danno). Ogni tanto **Babbo Natale** esce di casa con un mattone di neve: il primo che lo raggiunge recupera tutta la vita e corre il 5% in più per 3 secondi.

**Valenzano**: nelle ondate multiple di 5 (dalla 5) davanti al **Goldbet** si gioca una schedina (senza puntare niente) sulla partita ZOMBI TONY SPORT (rossi) contro ZOMBI CAPURSESI (blu). Facile: over/under 1,5 gol (premio: potenziamento comune). Media: 1, X o 2 (raro). Difficile: risultato esatto tra quelli con al massimo 5 gol (molto raro). Finita l'ondata si gioca nello stadio: 5 azioni, risultato casuale, tabellone live e scritte sopra lo stadio ("… HA SEGNATO!" / "… HA CACATO"). Ogni tanto **Daniele Piccolo** esce dal Bar di Piccolo col caffè: il primo che lo raggiunge recupera tutta la vita e corre il 5% in più per 3 secondi. **Mungivacca**: ogni tanto un dipendente esce dal **McDonald's** con un hamburger che ridà tutta la vita. Le **macchine** entrano dalla rotonda, fanno il giro, si fermano qualche secondo al drive del McDonald's (la pensilina diventa trasparente) e se ne vanno: chi viene investito perde 18 di vita e viene spinto via, gli alieni 50. Ogni tanto il **furgone dei depravati** si parcheggia nel loro parcheggio a destra e aspetta: chi gli passa vicino viene rapito, portato via e scaricato dall'altra parte della mappa con 25 di vita in meno.

## Difendi la birra: Sexy Shop

Ci si ferma sul tappeto rosa davanti al Sexy Shop. Il numero di nemici dipende da quanti giocatori hanno iniziato la partita.

**Bot**: ogni personaggio può avere in campo **un solo bot per tipo** (più bot solo se diversi), e c'è **un solo Lino Sassanelli** alla volta per tutta la squadra.

| Bot | Prezzo | Descrizione |
|---|---|---|
| Polli impazziti | 60 | Quattro polli velocissimi che beccano tutto. Fragili. |
| Cavaliere | 120 | Armatura pesante e spadone: tiene la linea. |
| Mafiosi italo-americani | 170 | Due picciotti col mitra a tamburo. Raffiche corte. |
| Mago sul cinghiale | 210 | Corre in giro sul suo cinghiale e lancia sfere magiche che esplodono. |
| Drago medievale | 360 | Cammina a terra e brucia i nemici col fiato viola. Robusto, ma i nemici lo possono colpire. Costa caro. |
| Lino Sassanelli | 200 | Ubriaco fradicio: va alla birra e la riempie di 5 vita al secondo per 80 secondi. Compare già accanto alla birra. I nemici lo possono colpire! |

**Potenziamenti** (fino a 5 livelli):

| Potenziamento | Prezzo | Max | Descrizione |
|---|---|---|---|
| Birra rinforzata | 150 | 5 | +300 vita massima alla bottiglia e la ripara di 300. |
| Danni +10% | 160 | 5 | Tutti i giocatori fanno più male. |
| Velocità +8% | 120 | 5 | Tutti i giocatori corrono di più. |
| Vita +25 | 140 | 5 | Vita massima +25 a tutti i giocatori. |
| Costruzioni potenziate | 180 | 5 | Torrette, vulcani e allacci fanno il 25% di danni in più. |
| Costruzioni blindate | 160 | 5 | +30% vita alle costruzioni (anche a quelle già piazzate). |
| Alleati più forti | 150 | 5 | +25% vita e danni agli alleati comprati da adesso. |
| Migliora oggetti | 170 | 3 | Gli oggetti raccolti da terra fanno il 50% di danno in più. |
| Ripara le costruzioni | variabile |  | Costa il 75% del prezzo di ogni costruzione danneggiata. |
| Resuscita un compagno | 450 |  | Riporta in partita un giocatore eliminato. |

**Costruzioni** (la torretta con postazione non c'è più; il muretto è lungo 2 caselle, di traverso rispetto a dove guardi):

| Costruzione | Prezzo | Descrizione |
|---|---|---|
| Torretta | 120 | Spara da sola ai nemici vicini. Non fortissima, ma non si stanca mai. |
| Muretto | 40 | 390 di vita, basso e lungo 2 caselle: ferma i nemici ma ci spari sopra. |
| Vulcano | 280 | Erutta palle di lava sui nemici intorno e li lascia bruciare. |
| Allaccio abusivo | 240 | Un palo della luce collegato a caso: fulmina fino a tre nemici alla volta. |

## Sopravvivenza: slot d’oro

Ogni giocatore la può usare una volta ogni 3 ondate. Dopo il risultato il gioco riparte in **2 secondi**. Chi viene eliminato rientra da solo **dopo 5 ondate**. Sotto la barra del giocatore, in alto, compaiono solo gli aumenti **totali** di danno, velocità e portata. I bonus si moltiplicano tra loro: Danno +5% e poi +7% fanno +12%, Velocità +10% due volte fa +21%.

| Rarità | Bonus |
|---|---|
| COMUNE | +10 vita massima |
| RARO | +20 vita massima |
| RARISSIMO | +30 vita massima |
| RARO | Vita piena (solo sotto il 70% di vita) |
| COMUNE | Danno +5% |
| RARO | Danno +7% |
| RARISSIMO | Danno +10% |
| COMUNE | Velocità +5% |
| RARO | Velocità +7% |
| RARISSIMO | Velocità +10% |
| JACKPOT | +1 vita |
| RARO | 2 robottini che sparano con te |
| COMUNE | Portata +4% |
| RARO | Portata +7% |
| RARISSIMO | Portata +10% |
| RARISSIMO | Invincibile per 45 secondi |
| RARISSIMO | Fiamma viola per 25 secondi |
| RARO | Resuscita un compagno |
| SFIGA | dildo fucsia: niente bonus e la slot si sposta |

Dall'ondata 5, ogni 5 ondate, gli oggetti raccolti fanno il 20% di danno in più. Dall'ondata 13 arrivano anche i cavernicoli rasta.

**Visuale sul PC** (Sopravvivenza e Difendi la birra): dai 2 giocatori in su si vede solo la zona raggiungibile, grande quanto lo schermo permette; da soli la telecamera sta vicina e segue il giocatore. Le frecce sul bordo indicano gli oggetti e la slot.

**Sopravvivenza FPS, cosa mostra l'HUD**: vita e carica della speciale (in basso a sinistra), arma con ricarica e oggetto con munizioni (in basso a destra), ondata, alieni rimasti e uccisi (in alto a sinistra), bussola con oggetti, slot e personaggi degli eventi (in alto), boost raccolti con la percentuale totale (a destra). Al centro il mirino e la X quando colpisci, rossa se uccidi. Sul telefono vita e arma stanno in alto, lontane dai pulsanti.

## Rete

- L’host apre una stanza con un codice di 4 lettere. Col tasto 🚪 **Chiudi la stanza** (nel menu o nella pausa) la chiude: chi era collegato viene avvisato. Il guest esce col tasto 🚪 **Esci dalla stanza** (nella sala d'attesa o in alto a sinistra durante la partita) e torna al menu principale.
- Il codice passa una sola volta dal server pubblico di PeerJS, poi i dati vanno diretti via WebRTC.
- L’host fa girare tutta la partita e manda 20 istantanee al secondo (posizioni, eventi, HUD). I client mandano solo i comandi, 30 volte al secondo. Fino a 7 telefoni collegati.
- Server ICE: STUN di Cloudflare e Google; TURN pubblico di PeerJS. Un TURN personale (per esempio Metered, o il Worker Cloudflare in `cloudflare-worker/`) si inserisce dal menu 🔑 TURN e resta salvato solo nel browser (`localStorage`).

## Grafica e prestazioni

- Qualità adattiva: se gli fps scendono sotto 42 prima cala la risoluzione, poi si passa al livello più basso; il tasto G cambia livello a mano.

| Livello | Cosa si vede |
|---|---|
| BASSA | Personaggi cartoon, acqua animata, ombre a disco |
| MEDIA | In più contorno nero, ombre vere, riflessi, erba, ombre delle nuvole |
| ALTA | In più risoluzione piena, erba più fitta, polline e lucciole |

- Le ombre hanno una misura fissa, scelta all'avvio: cambiarla in partita distrugge una texture che WebGPU sta ancora usando.
- La scena si disegna **una volta sola** per fotogramma. Bagliore e ombra negli angoli (GTAO) sono stati tolti: in ALTA valevano più di metà del tempo.
- Al massimo 75 fotogrammi al secondo (su schermi a 120 e 144 Hz se ne disegna uno sì e uno no). Nel menu e in pausa il gioco si disegna solo ogni tanto.
- Con una scheda Intel integrata la qualità automatica parte da MEDIA.
- Le mesh statiche di mappe e personaggi vengono fuse (`mergeStatic`), una per texture e ruvidità, col colore scritto nei vertici.
- `node test/velocita.mjs` misura fotogrammi al secondo, millisecondi e draw call.
- La logica di gioco costa circa 0,3 ms a frame (misurata in Sopravvivenza a Mola con 4 giocatori).

## Dati sensibili

Controllati il codice e tutta la storia git: **non ci sono chiavi API né password private**. Ci sono solo le credenziali **pubbliche** del server TURN demo di PeerJS (`peerjs` / `peerjsp`), pubblicate da PeerJS stesso. Le chiavi Cloudflare del Worker stanno nelle variabili del pannello di Cloudflare, e l’indirizzo TURN personale resta nel browser di chi lo inserisce.

## Novità di questa versione

### Ultime modifiche (24 dicembre 2026)
- **Due mappe di Natale**: Bianco Natale per il Deathmatch, coi carrelli su cui salire, e Neve a Go Go per la Sopravvivenza (PC, telefono e prima persona), con Babbo Natale e gli alieni col cappello.
- **Nuova modalità Sopravvivenza FPS**, in prima persona, con il suo HUD.
- **Seconda fase per tutti i boss** (vedi Boss). Il Blattonoide è più veloce e carica il laser in 1 secondo.
- **Personaggi**: speciali più rapide da caricare per tutti; squalo, Travis e Fiorino hanno una vita propria; ritocchi ad Azzone, Marcow, Tuna, Claudio, Il Bello, il Cuoco e Piadelloski (vedi Personaggi). L'esplosione del Fiorino ferisce chi è vicino.
- **Nuovo oggetto**: il pezzo, che rende pronta la mossa speciale.
- **Deathmatch**: classico e a squadre nella stessa voce del menu; si gioca a vite o TCT.
- **Sopravvivenza**: oggetti più forti ogni 5 ondate, cavernicoli rasta dall'ondata 13.
- **Difendi la birra**: muretto +50% di vita, Lino Sassanelli compare accanto alla birra e dura 80 secondi, potenziamento "Migliora oggetti".
- **Basket**: stamina, scatto e skill di palleggio, palla persa secondo la velocità del personaggio, linee del campo nere.
- **Visuale più vicina** in Sopravvivenza e birra sul PC, con le frecce verso oggetti e slot.
- **Generale**: nel Sexy Shop e al Goldbet tasti e pad comandano solo se sono di chi ha aperto la schermata; tolto il cerchio rosso della talpa; descrizioni brevi nel menu.
- **Prestazioni**: gioco molto più leggero (vedi Grafica e prestazioni).

### Modifiche di inizio dicembre 2026
- **Nuovo personaggio Tuna** (da `Personaggi nuovi/Tuna.html`): 180 di vita, veloce. Attacca ruttando a medio raggio finché tieni premuto lo sparo (col suono del rutto, e intanto rallenta). Speciale: in piedi sul Fiorino (vedi tabella dei personaggi).
- **Scatto** per tutti: 3 caselle, si ricarica in 10 s (Shift sinistro / Fine / H / Invio del tastierino, R1 sul pad, ⚡ sul telefono).
- **Personaggi**: Viki +30 vita, Sjew +5, Sasso +30 con due asce speculari e la nuova speciale "trottola di collo" (3 s, si carica prima); il Cuoco corre più veloce durante la speciale; Uaims spara due piedi (dal cielo e frontale, -40% di danno ciascuno) e la speciale ne fa cadere 7; Piadelloski fa piovere 6 serpentelli arcobaleno velenosi; Luchino monta un posto di blocco che immobilizza per 5 s.
- **Mappe**: nuove Valenzano e Mungivacca (solo Sopravvivenza) e Villaggio indiano, Japigia 45 e Parco giochi (solo Difendi la birra); tolte Chernobyl, Scampia, Tokyo e Valenzano (BA). Deathmatch e Re della collina da 2 a 8 giocatori su tutte le loro mappe. Goldbet, Daniele Piccolo e il McDonald's (vedi Mappe).
- **Boss**: nuovi modelli per orso punk, elefante, tricheco, caimano (viola), cobra alato, pesce pagliaccio e velociraptor arcobaleno (stesse mosse di prima, meno draw call); poi anche King Kong (cappello, coda arricciata, masso in mano).
- **Difendi la birra**: un bot per tipo a personaggio, un solo Lino Sassanelli, niente torretta con postazione, muretto lungo 2 caselle.
- **Movimento più fluido**: il drago e gli altri alleati a terra accelerano e frenano con dolcezza, girano senza scatti, non fanno avanti-indietro al limite del raggio e aggirano i muri; i boss (e il Carciofo mostro, anche col fendente dell'ascia) girano con dolcezza; sui telefoni collegati la rotazione dei nemici è interpolata.
- **HUD**: sotto la barra della vita non ci sono più l'arma e i comandi.
- **Avvisi** (Tonio, nuovo oggetto, boss...) in una striscia piccola sotto il banner invece della scritta enorme al centro; conto alla rovescia e fine partita restano grandi.
- **Mungivacca**: macchine sul giro che si fermano al drive e furgone dei depravati che rapisce. Tolte le scritte dei posti da Mungivacca, Japigia 45 e Villaggio indiano. A Valenzano il bar si chiama Bar di Piccolo.
- **Talpa blu** (solo Sopravvivenza, dall'ondata 16, non nelle ondate boss): 1 talpa, 2 dalla 20, 3 dalla 24, al massimo 4. Arriva scavando: sottoterra si vede solo il cumulo di terra che corre verso il giocatore più vicino (passa sotto muri e macchine) e non si può colpire né mirare. Quando è vicina si ferma 1 secondo e poi esce: chi le sta sopra prende 25 e viene spinto via. Poi resta fuori 4 secondi (lenta, graffi da 14 ogni secondo, si può colpire) e si rituffa. Vita 80 + 4 per ondata. Modello leggero: 4 draw call, circa 3.000 triangoli (anteprima in `anteprime/talpa-blu`, solo in locale).
- **Cavernicolo rasta** (Difendi la birra, dall'ondata 12): nuovo modello con 13 dreadlocks arcobaleno con le perline d'oro, osso tra i capelli, barbone, pelle di leopardo e clava chiodata. Cammina muovendo le gambe; quando è vicino al bersaglio alza la clava sopra la testa e la sbatte giù quando colpisce (onda bianca a terra). Vita, velocità e danno invariati. Peso: un pezzo solo coi colori nei vertici più gambe e braccio, ~2.100 triangoli, 5 draw call.
- **Alieni viola** (Sopravvivenza e Difendi la birra): sotto il 20% di vita gli spuntano due gambe lunghe, lampeggiano di rosso e corrono verso il giocatore più vicino; dopo 2 secondi esplodono (45 di danno al centro, raggio 2,4). Se li uccidi prima non esplodono. Il bruto boss non lo fa.
- **I bot non si sovrappongono più**: alieni, zombie e alleati si spingono fuori l'uno dall'altro (mai dentro i muri).

### Modifiche precedenti
- **Giorgio rifatto da zero** dalla foto (anteprima in `anteprime/giorgio-nuovo`, solo in locale): forme tondeggianti ma un po' squadrate in stile voxel, capelli biondi spettinati, polpo tatuato su petto, spalla e schiena, cerchietti d'oro. Mossa finale: macchie d'inchiostro con effetto liquido al posto delle teste pelate, statistiche invariate. Poi rifatto in **voxel dettagliato** (stile Olimpia: viso e polpo in pixel-art, capelli biondi a cubetti), che è la versione attiva. In cima a `index.html`, `const GIORGIO_STYLE` sceglie la versione: `'voxel'` (attuale), `'tondo'` (quella tonda-squadrata) oppure `'vecchio'` (il Giorgio a cubi di prima, con le teste pelate).
- **Nuovo boss: Carciofo Mostro** (Sopravvivenza e Difendi la birra, dall'ondata 10): fendente, trottola, linguata e pioggia di brattee. Fatto con le nuove tecniche grafiche: brattee, denti e occhi disegnati in serie, circa 19 draw call.
- **Basket:** dopo ogni canestro tutte e due le squadre ripartono dal proprio canestro; la palla va alla squadra che ha subito.
- **Azzone:** 6 pallettoni invece di 3, più ravvicinati, sempre nel cono di 30°, da 16 di danno l’uno (prima 20).
- **Difendi la birra:** nuovo Drago medievale (dal bestiario): coda da varano, collo lungo e ali piccole, fiato viola, grande circa il doppio di un giocatore. Non vola più: cammina a terra, aggira i muri e i nemici lo possono colpire.
- **Difendi la birra:** cavernicoli e pinguini in monopattino elettrico ora sono alti come gli alieni gialli (prima erano la metà).
- **Sopravvivenza:** nella casella del giocatore si vedono solo gli aumenti totali di danno 💥, velocità 👟 e portata 🎯 presi alla slot, anche sul telefono (lì in piccolo, solo icona e percentuale).
- **L’Atleta:** attacca più in fretta (ricarica da 0,8 a 0,55 s) e il selfie ha un raggio più largo (da 3,2 a 4,5).
- **Rete:** tasto per chiudere la stanza (host) o uscirne (guest) e tornare al menu principale.

### Personaggi
- **Squalo delle Lamie:** l’attacco va dritto dove miri (non insegue più) e non fa più sanguinamento, nemmeno con la speciale.
- **Michele 7 di denari:** nuova speciale. Anguria gigante più veloce del 50% e col 30% di danno in più dell’attacco normale, che rimbalza sui muri per 3 secondi.
- **MauEnel:** la speciale dura il 30% in meno (da 5 a 3,5 s).
- **Muzungu:** risolto il copertone che a volte spariva (presa più larga e rete di sicurezza se il copertone non torna). Copertone più grande, più veloce e con più portata. L’autobus della speciale è grigio, ha TEMPESTA ben leggibile sui fianchi e sul tetto, e ha una barra di 120 di vita.
- **Sjew:** durante la canzone Sjew (e i suoi compagni) può attaccare; chi balla è più lento del 40%. Velocità +20% (da 1,15 a 1,38).
- **L’Atleta:** tiro dritto invece della palombella. Nuova speciale: selfie col flash che stordisce chi è intorno, e si ricarica in fretta.
- **Azzone:** velocità +10%. L’attacco è a pallettoni: 3 angurie in un cono di 30°, medio raggio, senza esplosione. Nuova speciale: salto in avanti con danno ad area all’atterraggio.
- **Sasso:** più veloce (da 1 a 1,15). Nuova speciale: allunga il collo e fa un giro di 360°.
- **Il Bello:** vita da 130 a 160 e raggio dell’attacco da 2,4 a 2,95. Durante la speciale ha +50% di vita, che svanisce alla fine.
- **Marcow:** Travis è di un grigio più scuro.

### Basket
- Canestri rifatti come quelli veri: palo fuori dal campo, braccio, tabellone col quadrato rosso, ferro e retina davanti (prima il ferro stava dietro il tabellone).
- Campo più grande con più giocatori: 30×20 in 1 contro 1, 36×24 in 2 contro 2, 42×28 in 3 contro 3.
- I colpi non stordiscono più: il primo rallenta, il secondo fa perdere la palla (e per un attimo non la si può riprendere).

### Difendi la birra
- Niente più rinascite dentro edifici o costruzioni; le costruzioni non si piazzano addosso ai giocatori; chi resta incastrato viene spostato fuori.
- Bot +50% di prezzo se chi compra ne ha già uno uguale vivo in campo.
- Nemici in base a quanti giocatori hanno iniziato la partita.
- Potenziamenti fino a 5 livelli (corretto anche il calcolo di “Costruzioni blindate” dal secondo livello in su).
- Nuovo bot **Lino Sassanelli**: ubriaco, va alla birra e la riempie di 5 vita al secondo per 60 secondi; i nemici lo possono colpire.

### Sopravvivenza
- La slot riparte dopo 2 secondi invece di 5.
- Chi viene eliminato rientra da solo dopo 5 ondate.
- “Resuscita un compagno” è diventato raro.
- Tolti i bonus “+10 hp” e “+25 hp”.
- “Vita piena” esce solo sotto il 70% di vita.

### Boss
- Ninja Cactus: spara 1 secondo dopo il teletrasporto.
- Caimano: lui e i missili sono un po’ più lenti, e i missili meno precisi.
- Orso punk: un po’ più veloce.
- Re di Napoli: fa circa il 22% di danni in meno.
- Nuovi boss: **Calamaro albanese** e **Cerbero a tre teste**.
- Boss più furbi: il percorso passa solo dove ci stanno, e se restano bloccati provano prima a girare intorno.

### Mappe
- Mola: Gianni più grande, esce dall’acqua con gli schizzi e la coda arrotolata resta sott’acqua.
- Parco Aurora: tolti alcuni piccoli ostacoli.

### Generale
- Sul PC in alto ci sono solo le barre di chi gioca: più grandi, col colore del giocatore, con la barra della vita e, in Sopravvivenza, l’elenco dei potenziamenti presi.
- Un colore per ogni giocatore (P1 rosso … P8 grigio), usato anche per il riquadro del menu col pad.
- Scritte che prima non si vedevano (SEXY SHOP, FOOT LOCKER, l’etichetta della birra, TEMPESTA): ora si leggono.
- Prestazioni: la TV di Mola costa molto meno, l’HUD non ricalcola più l’impaginazione a ogni colpo, e il primo frame non può più avere un tempo negativo (prima a volte faceva crashare l’animazione del cavo a Mola).
