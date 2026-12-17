# Test

Aprono il gioco in Chrome senza finestra e ci giocano da soli. Servono Node 22 o più recente e Google Chrome; non c'è niente da installare.

```
node test/gioco.mjs test/scenari/mappe.json      # ogni mappa parte e gira senza errori
node test/gioco.mjs test/scenari/modelli.json    # personaggi, boss, nemici, alleati
node test/gioco.mjs test/scenari/speciali.json   # ogni mossa speciale
node test/gioco.mjs test/scenari/scene.json      # menu, negozio, slot, ondate, tempo fermo, cambio di qualità
node test/rete.mjs                               # host + telefono nella stessa partita, senza internet
```

Ogni scenario salva una schermata in `test/out` (o nella cartella data come ultimo argomento) e fallisce se la pagina dà un errore.

| Variabile | Valori |
|---|---|
| `GPU` | `gl` WebGL2 (predefinito), `webgpu`, `soft` senza scheda video |
| `Q` | `0` BASSA, `1` MEDIA, `2` ALTA (predefinito), `auto` |
| `CHROME` | percorso di Chrome, se non viene trovato |

Il server dei test aggiunge una riga in fondo a `src/game.js` (`window.__ev`) per leggere lo stato della partita. Nel gioco pubblicato non c'è.

`rete.mjs` sostituisce PeerJS con un canale interno al browser: controlla i messaggi del gioco, non il collegamento attraverso internet.
