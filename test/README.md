# Test

Aprono il gioco in Chrome senza finestra e ci giocano da soli. Servono Node 22 o più recente e Google Chrome; non c'è niente da installare.

```
node test/gioco.mjs test/scenari/mappe.json      # ogni mappa parte e gira senza errori
node test/gioco.mjs test/scenari/modelli.json    # personaggi, boss, nemici, alleati
node test/gioco.mjs test/scenari/speciali.json   # ogni mossa speciale
node test/gioco.mjs test/scenari/scene.json      # menu, negozio, slot, ondate, tempo fermo, cambio di qualità
node test/gioco.mjs test/scenari/personaggi.json # mosse speciali modificate, "il pezzo"
node test/gioco.mjs test/scenari/boss.json       # seconda fase di ogni boss
node test/gioco.mjs test/scenari/modalita.json   # regole di Sopravvivenza e birra, negozi, Deathmatch a vite e TCT
node test/gioco.mjs test/scenari/basket.json     # stamina, skill, palla persa, linee
node test/gioco.mjs test/scenari/fps.json        # Sopravvivenza FPS: HUD, bussola, mirino, ondate
node test/gioco.mjs test/scenari/visuale.json    # visuale su PC in Sopravvivenza e birra, frecce verso oggetti e slot
node test/gioco.mjs test/scenari/natale.json     # mappe di Natale: carrelli, montagna, ingressi degli alieni, palle di neve, Babbo Natale
node test/fps.mjs                                # Sopravvivenza FPS con mouse, tastiera e dita veri; i pulsanti non coprono l'HUD
node test/velocita.mjs                           # fotogrammi al secondo senza limite, millisecondi e chiamate di disegno (da lanciare da solo)
node test/rete.mjs                               # host + telefono nella stessa partita, senza internet (MAPPE=mola,mungi: solo quelle)
```

Ogni scenario salva una schermata in `test/out` (o nella cartella data come ultimo argomento) e fallisce se la pagina dà un errore.

| Variabile | Valori |
|---|---|
| `GPU` | `gl` WebGL2 (predefinito), `webgpu`, `soft` senza scheda video |
| `Q` | `0` BASSA, `1` MEDIA, `2` ALTA (predefinito), `auto` |
| `CHROME` | percorso di Chrome, se non viene trovato |

Il server dei test aggiunge una riga in fondo a `src/game.js` (`window.__ev`) per leggere lo stato della partita. Nel gioco pubblicato non c'è.

`rete.mjs` sostituisce PeerJS con un canale interno al browser: controlla i messaggi del gioco, non il collegamento attraverso internet.
