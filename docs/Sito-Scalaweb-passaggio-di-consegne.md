# Il nuovo sito di Scalaweb — passaggio di consegne

*Preparato il 21/08/2026 dal CRM (Claude + Stefano). Questo documento è
pensato per il collega che seguirà il sito **con Claude su un altro
computer**: contiene tutto quello che è stato deciso finora. Consegnalo a
Claude all'inizio del progetto (basta trascinarlo nella chat o metterlo
nella cartella del progetto) e avrà il quadro completo.*

---

## 1. Che cos'è

Il **nuovo sito web di Scalaweb**, da costruire con Claude come progetto
**separato dal CRM**: altra cartella, altro repository, altro deploy.
L'unico ponte col CRM è il **form di iscrizione alla newsletter**
(sezione 5 qui sotto).

## 2. La direzione grafica decisa

- **Riferimento principale: [blissagency.it](https://blissagency.it/)** —
  è il sito che piace di più in azienda. Fondo nero, tipografia grande,
  nastri di testo che scorrono (marquee), sfondo animato nel primo
  schermo, video a tutto schermo.
- **MA con un taglio diverso: TECH, non "agenzia di comunicazione".**
  Scalaweb non vuole presentarsi solo con "cose" da agenzia: i servizi da
  raccontare sono anche **cybersecurity, GDPR/Privacy, business
  intelligence, eventi, App**, oltre alla comunicazione/marketing.
- In sintesi: **sito accattivante e animato, ma molto "tech"**.

### Il primo schermo (hero)

Un **grande video centrale**: momenti in azienda, gente che lavora,
ciclico (in loop), con una **filigrana/filtro sopra il video** (overlay
grafico che lo uniforma al resto della pagina). Il video lo fornisce
l'azienda — non è generabile.

### La struttura delle pagine

**Stefano ha già preparato uno schema del sito in PowerPoint**: fartelo
dare è il primo passo. La struttura segue in parte l'idea di Bliss Agency
ma organizzata come deciso in quello schema.

## 3. La pagella dei riferimenti (già fatta)

Sono stati valutati 8 siti d'esempio. Il filo conduttore di 7 su 8:
fondo nero o quasi, titoli enormi (90–120px), font geometrici moderni,
animazioni legate allo scroll, pagine lunghe. In breve:

| Sito | Note |
|---|---|
| **blissagency.it** ⭐ | Il preferito. GSAP + Swiper, sfondo animato in canvas nel hero, 22 marquee, video 4K. Su misura, non un template. |
| top-tech-template.webflow.io | Webflow, scuro, titoli 120px font Satoshi. Sobrio. |
| techstudio-template.webflow.io | Fratello del precedente. |
| devone-demo.netlify.app | Stile "terminale hacker": fuori coro, non adatto a un'agenzia. |
| agencyflow.website | React + Framer Motion, scrollytelling minimale, quasi solo tipografia. |
| Portfolite / Lumora AI / SocialFlow (Framer) | Template neri, reveal morbidi; Lumora ha il look "agenzia AI" con bagliori. |

**Font consigliati**: Satoshi o Switzer (quello di Bliss) — entrambi
gratuiti su [Fontshare](https://www.fontshare.com/).

## 4. Lo stack consigliato

- **Next.js** (stessa famiglia del CRM) + **GSAP con ScrollTrigger** per
  le animazioni allo scroll, eventualmente **Lenis** per lo scroll
  morbido.
- Deploy su **Vercel**.
- Da chiedere all'azienda: video del hero, foto, **loghi dei clienti**
  (per il nastro scorrevole), casi studio, testi (o si abbozzano e li
  sistemano loro).

## 5. IL PONTE COL CRM: il form newsletter

Il CRM Scalaweb (https://swcrm.vercel.app) espone una rotta pubblica che
riceve le iscrizioni alla newsletter. Il form del sito (nome + email) deve
chiamarla così:

```
POST https://swcrm.vercel.app/api/newsletter/iscrizione
header  content-type: application/json
header  x-newsletter-token: <TOKEN>
corpo   { "email": "persona@esempio.it", "nome": "Nome Cognome" }
```

Risposta: `{ "ok": true }` se tutto bene, altrimenti
`{ "ok": false, "errore": "…" }`. Il CORS è già aperto: si può chiamare
direttamente dal browser.

Esempio pronto (JavaScript):

```js
async function iscrivi(email, nome) {
  const r = await fetch(
    "https://swcrm.vercel.app/api/newsletter/iscrizione",
    {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "x-newsletter-token": TOKEN, // vedi sotto
      },
      body: JSON.stringify({ email, nome }),
    },
  );
  return r.json(); // { ok: true } oppure { ok: false, errore: "…" }
}
```

Cosa fa il CRM quando riceve la chiamata: cerca il contatto per email
(senza doppioni), lo crea se non c'è, accende il consenso newsletter con
origine «sito» e lo presenta anche a Brevo.

**⚠️ IL TOKEN non è scritto in questo documento**: va chiesto a Stefano
(è il valore `NEWSLETTER_SITO_TOKEN`, lo stesso che sta nelle variabili
del CRM). Va bene metterlo nel codice del sito: è una protezione leggera
contro lo spam, non un segreto bancario. Finché il CRM non ha il token
nelle sue variabili su Vercel, la rotta risponde «iscrizioni non attive».

## 6. Cosa NON deve fare il sito

- Non tocca il database del CRM: parla SOLO con la rotta qui sopra.
- Non gestisce le newsletter: liste, consensi, invii e risultati vivono
  nel CRM (modulo Newsletter) e la grafica delle mail si fa in Brevo.
