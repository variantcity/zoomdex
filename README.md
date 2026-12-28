# ZoomDex

Sfida fotografica per due al bioparco ZOOM Torino. Si inquadra, si scatta, l'app riconosce l'animale e dà i punti. Tutto gratis: il riconoscimento gira sul telefono, senza chiavi né servizi a pagamento. Progetto personale, non affiliato al parco.

## Come si gioca

- Ogni foto vale fino a 10.000 punti: posa 4.000, grandezza 3.000, inquadratura 2.000, luce 1.000.
- Bonus: 300 punti per ogni compagno della stessa specie (massimo 3), poi moltiplicatore di rarità fino a x1,5.
- Per ogni specie conta solo la foto migliore di ciascuno.
- Le foto a schermi, cartelli e peluche valgono zero.
- Se l'app sbaglia animale lo si corregge, e da quella foto impara.

## Sfida in diretta

Ognuno apre l'app sul proprio telefono, scrive il codice della partita e sceglie nome, colore e animale preferito (81 ritratti). I punteggi si aggiornano sull'altro telefono appena una foto viene giudicata. Senza rete si continua a giocare e i punti arrivano quando torna.

## Metterlo online

Su un server Linux con Tailscale collegato:

```
curl -fsSLO https://raw.githubusercontent.com/variantcity/zoomdex/main/installa.sh && sudo bash installa.sh
```

Lo script crea un servizio isolato e un indirizzo https pubblico con Tailscale Funnel, protetto dal codice della partita. Se si accetta l'aggiornamento automatico, le modifiche su GitHub arrivano sul sito entro circa 5 minuti; altrimenti basta rilanciarlo; `sudo bash installa.sh rimuovi` toglie tutto. La prima apertura scarica il modello (50-70 MB): meglio sotto Wi-Fi.

## Addestrare il riconoscimento

Scheda **Actions > Addestra il riconoscimento > Run workflow**. Scarica da iNaturalist le foto a licenza aperta di quasi tutte le specie (fino a 400 l'una se disponibili), addestra l'ultimo strato e misura la precisione su foto tenute da parte. Se migliora, salva `public/modello/testa.json` e l'elenco degli autori in `addestramento/crediti-foto.csv`.

Alcune foto hanno licenza CC BY-NC: il modello addestrato è per uso personale, non commerciale.

## In locale

`CODICE=prova npm start`, poi http://localhost:3000. Serve Node 20 o superiore, nessuna dipendenza.

## Dove finiscono i dati

Foto intere e giudizio restano sul telefono. Una miniatura passa dal server, che la tiene solo in memoria, per comparire sul telefono dell'avversario.

## File

- `server.js`: pagina e sincronizzazione fra i telefoni.
- `public/app.js`: gioco, elenco animali, mappa.
- `public/avatar.js`: ritratti degli animali.
- `public/storia.js`, `public/poster.js`, `public/backup.js`: storia per Instagram, PDF e copia delle foto, tutto creato sul telefono.
- `public/curiosita.js`: longevità, peso e curiosità, verificate su Wikipedia.
- `public/occhio.js`: riconoscimento e punteggi.
- `public/modello/`: modello visivo in tre parti e vettori delle specie.
- `addestramento/`: script di addestramento.

## Crediti

- Caratteri [Sofia Sans](https://github.com/lettersoup/Sofia-Sans) (OFL) e [qrcode-generator](https://github.com/kazuhikoarase/qrcode-generator) (MIT).
- Modello [TinyCLIP](https://github.com/wkcn/TinyCLIP) ViT-40M/32 (MIT), convertito in ONNX a 8 bit.
- [onnxruntime-web](https://github.com/microsoft/onnxruntime) (MIT).
- Curiosità riscritte a partire dalle voci di Wikipedia in inglese, con link in ogni scheda.
- Contorno della mappa: dati © OpenStreetMap contributors (ODbL).
