"use client";

// 📄 IL PDF DEL REPORT MENSILE (28/11/2026): la stessa impaginazione dei
// report fatti in Canva — copertina con la foto e il pannello scuro, testata
// con la fascia rossa e nera, riquadri crema, riquadri verdi «Trend in
// crescita», Consigli degli esperti, Inside Scalaweb e pagina finale SW.
// Si prepara NEL BROWSER (pdf-lib): l'anteprima per l'operativo e il file
// definitivo che, all'OK della Proprietà, va in SharePoint.
import { PDFDocument, PDFFont, PDFImage, PDFPage, StandardFonts, rgb, type RGB } from "pdf-lib";
import {
  canaliRisultati,
  introTrend,
  meseReport,
  segnoTrend,
  titoloTrendDa,
  pctCrescita,
  previstoSim,
  numeroDi,
  testoNumero,
  pezziGrassetto,
  type CanaleReport,
  type MetricaReport,
  type ReportMensile,
  type TipoCanale,
  type PuntoSerie,
} from "@/lib/report-mensili-store";

const W = 595.5;
const H = 842.25;
const MX = 48; // margine laterale
const ROSSO = rgb(0.89, 0.12, 0.14);
const NERO = rgb(0.11, 0.11, 0.11);
const GRIGIO = rgb(0.35, 0.35, 0.35);
const CREMA = rgb(0.988, 0.973, 0.945);
const BORDO = rgb(0.9, 0.87, 0.82);
const VERDE = rgb(0.784, 0.902, 0.49);
const BIANCO = rgb(1, 1, 1);

type Font = { n: PDFFont; b: PDFFont };
type Ctx = {
  doc: PDFDocument;
  f: Font;
  logo: PDFImage;
  report: ReportMensile;
  /** lo storico mese per mese (grafici e variazioni) */
  serie?: Record<string, PuntoSerie[]>;
};

// ── I CARATTERI: solo quelli che Helvetica sa scrivere ──────────────────
const SOSTITUTI: Record<string, string> = {
  "’": "'", "‘": "'", "“": '"', "”": '"', "–": "-", "—": "-",
  "…": "...", " ": " ", "−": "-", "•": "-",
};
function pulisci(t: string, font: PDFFont): string {
  let out = "";
  for (const ch of t.normalize("NFC")) {
    const c = SOSTITUTI[ch] ?? ch;
    try {
      font.encodeText(c);
      out += c;
    } catch {
      // carattere che il PDF non sa scrivere (emoji…): si salta
    }
  }
  return out;
}

const larg = (t: string, font: PDFFont, s: number) => font.widthOfTextAtSize(t, s);

/** Scrive un testo con il punto in alto a sinistra a (x, top). */
function testo(
  p: PDFPage,
  t: string,
  x: number,
  top: number,
  font: PDFFont,
  size: number,
  color: RGB = NERO,
  allinea: "sx" | "dx" | "centro" = "sx",
) {
  const s = pulisci(t, font);
  const w = larg(s, font, size);
  const xx = allinea === "dx" ? x - w : allinea === "centro" ? x - w / 2 : x;
  p.drawText(s, { x: xx, y: H - top - size * 0.8, size, font, color });
}

/** Testo più largo di `max`: si riduce il corpo finché ci sta. */
function testoAdatta(p: PDFPage, t: string, x: number, top: number, font: PDFFont, size: number, max: number, color: RGB = NERO, allinea: "sx" | "dx" | "centro" = "sx") {
  let s = size;
  const pulito = pulisci(t, font);
  while (s > 6 && larg(pulito, font, s) > max) s -= 0.5;
  testo(p, pulito, x, top, font, s, color, allinea);
}

function riquadro(p: PDFPage, x: number, top: number, w: number, h: number, fill: RGB = CREMA, bordo: RGB | null = BORDO, r = 5) {
  const y = H - top - h;
  const path = `M ${r} 0 H ${w - r} Q ${w} 0 ${w} ${r} V ${h - r} Q ${w} ${h} ${w - r} ${h} H ${r} Q 0 ${h} 0 ${h - r} V ${r} Q 0 0 ${r} 0 Z`;
  p.drawSvgPath(path, {
    x,
    y: y + h,
    color: fill,
    borderColor: bordo ?? undefined,
    borderWidth: bordo ? 0.7 : 0,
  });
}

// ── I PARAGRAFI CON I GRASSETTI ─────────────────────────────────────────
type Pezzo = { testo: string; grassetto: boolean };
type Riga = Pezzo[];

// LE REGOLE PER ANDARE A CAPO (28/11/2026, richiesta di Simone: «che non
// vada a capo in maniera strana»):
//  · si va a capo SOLO tra una parola e l'altra, mai dentro una parola;
//  · la punteggiatura resta attaccata alla parola prima (anche dopo un
//    grassetto: «competitor**.**» non lascia il punto da solo a capo);
//  · le paroline di una o due lettere («e», «a», «di», «il», «è», «+», «€»)
//    non restano in fondo alla riga: vanno a capo con la parola dopo;
//  · l'ultima riga di un paragrafo non resta con una parola sola: si porta
//    giù anche l'ultima parola della riga prima.
const PAROLINA = /^(?:[a-zàèéìòù]{1,2}|[+\-−€%&]|n\.|nr\.)$/i;

/** Un pezzo che non si spezza: una o più parole (coi loro spazi interni). */
type Unita = { pezzi: Pezzo[]; w: number };

function unitaDi(paragrafo: string, f: Font, size: number): Unita[] {
  const gettoni: Pezzo[] = [];
  for (const pz of pezziGrassetto(paragrafo)) {
    const font = pz.grassetto ? f.b : f.n;
    pulisci(pz.testo, font)
      .split(/(\s+)/)
      .filter((x) => x !== "")
      .forEach((x) => gettoni.push({ testo: /^\s+$/.test(x) ? " " : x, grassetto: pz.grassetto }));
  }
  const largPezzo = (p: Pezzo) => larg(p.testo, p.grassetto ? f.b : f.n, size);
  const unita: Unita[] = [];
  let cur: Unita | null = null;
  let incolla = false; // la parola prima era una «parolina»
  let dopoSpazio = true;
  for (const g of gettoni) {
    if (g.testo === " ") {
      dopoSpazio = true;
      continue;
    }
    if (cur && !dopoSpazio) {
      // attaccato alla parola prima (grassetto + punteggiatura)
      cur.pezzi.push(g);
      cur.w += largPezzo(g);
    } else if (cur && incolla) {
      const sp: Pezzo = { testo: " ", grassetto: g.grassetto };
      cur.pezzi.push(sp, g);
      cur.w += largPezzo(sp) + largPezzo(g);
    } else {
      cur = { pezzi: [g], w: largPezzo(g) };
      unita.push(cur);
    }
    incolla = PAROLINA.test(g.testo);
    dopoSpazio = false;
  }
  return unita;
}

/** Va a capo rispettando i grassetti («**così**») e le regole qui sopra. */
function aCapo(paragrafo: string, f: Font, size: number, max: number): Riga[] {
  const unita = unitaDi(paragrafo, f, size);
  const spazio = larg(" ", f.n, size);
  const gruppi: Unita[][] = [];
  let riga: Unita[] = [];
  let w = 0;
  for (const u of unita) {
    const serve = riga.length ? spazio + u.w : u.w;
    if (w + serve > max && riga.length) {
      gruppi.push(riga);
      riga = [];
      w = 0;
    }
    riga.push(u);
    w += riga.length > 1 ? spazio + u.w : u.w;
  }
  if (riga.length) gruppi.push(riga);
  // niente parola sola nell'ultima riga
  if (gruppi.length >= 2) {
    const ultima = gruppi[gruppi.length - 1];
    const prima = gruppi[gruppi.length - 2];
    if (ultima.length === 1 && prima.length >= 3) {
      const sposta = prima[prima.length - 1];
      const nuova = sposta.w + spazio + ultima[0].w;
      if (nuova <= max) {
        prima.pop();
        ultima.unshift(sposta);
      }
    }
  }
  return gruppi.map((g) => {
    const out: Riga = [];
    g.forEach((u, i) => {
      if (i > 0) out.push({ testo: " ", grassetto: false });
      out.push(...u.pezzi);
    });
    return out;
  });
}

function scriviRiga(p: PDFPage, riga: Riga, x: number, top: number, f: Font, size: number, color: RGB = GRIGIO) {
  let xx = x;
  for (const pz of riga) {
    const font = pz.grassetto ? f.b : f.n;
    p.drawText(pz.testo, { x: xx, y: H - top - size * 0.8, size, font, color: pz.grassetto ? NERO : color });
    xx += larg(pz.testo, font, size);
  }
}

/** Le righe di un testo con a capo (paragrafi separati da riga vuota). */
function righeDi(t: string, f: Font, size: number, max: number): (Riga | null)[] {
  const out: (Riga | null)[] = [];
  t.split(/\n/).forEach((par, i, tutti) => {
    if (!par.trim()) {
      if (i > 0 && i < tutti.length - 1) out.push(null); // riga vuota = spazio
      return;
    }
    out.push(...aCapo(par.trim(), f, size, max));
  });
  return out;
}

// ── TESTATA E PIEDI ─────────────────────────────────────────────────────
function fasciaAlta(p: PDFPage) {
  p.drawRectangle({ x: 0, y: H - 24, width: W, height: 24, color: NERO });
  p.drawSvgPath("M 0 0 L 215 0 L 190 52 L 0 52 Z", { x: 0, y: H, color: ROSSO });
}
function fasciaBassa(p: PDFPage) {
  p.drawRectangle({ x: 0, y: 0, width: W, height: 26, color: NERO });
  p.drawSvgPath("M 0 0 L 25 -54 L 245 -54 L 220 0 Z", { x: W - 260, y: 54, color: ROSSO });
}

function testata(c: Ctx, p: PDFPage) {
  fasciaAlta(p);
  const lw = 175;
  const lh = (lw * c.logo.height) / c.logo.width;
  p.drawImage(c.logo, { x: MX + 4, y: H - 78 - lh, width: lw, height: lh });
  const [a, m, g] = c.report.dati.emissione.split("-");
  testo(p, `Data report: ${g}/${m}/${a}`, W - MX, 62, c.f.n, 7.5, NERO, "dx");
  testo(p, `Cliente: ${c.report.dati.intestazione}`, W - MX, 74, c.f.n, 7.5, NERO, "dx");
}

// ── LE ICONE DEI CANALI (cerchio rosso) ─────────────────────────────────
function icona(c: Ctx, p: PDFPage, tipo: TipoCanale, cx: number, ctop: number, r = 17) {
  const cy = H - ctop;
  p.drawCircle({ x: cx, y: cy, size: r, color: ROSSO });
  const bianco = { color: BIANCO };
  const s = r / 17;
  if (tipo === "instagram") {
    p.drawSvgPath("M -8 -4 Q -8 -8 -4 -8 H 4 Q 8 -8 8 -4 V 4 Q 8 8 4 8 H -4 Q -8 8 -8 4 Z", {
      x: cx, y: cy, scale: s, borderColor: BIANCO, borderWidth: 1.8 * s,
    });
    p.drawCircle({ x: cx, y: cy, size: 3.6 * s, borderColor: BIANCO, borderWidth: 1.6 * s });
    p.drawCircle({ x: cx + 5 * s, y: cy + 5 * s, size: 0.9 * s, ...bianco });
    return;
  }
  const sigla: Partial<Record<TipoCanale, string>> = {
    facebook: "f", linkedin: "in", tiktok: "TT", gbp: "G", brevo: "@", sito: "www", googleads: "Ads", campagna: "ADV",
  };
  const t = sigla[tipo] ?? "";
  const size = t.length > 2 ? 9 * s : 16 * s;
  const w = larg(t, c.f.b, size);
  p.drawText(t, { x: cx - w / 2, y: cy - size * 0.36, size, font: c.f.b, ...bianco });
}

// ── LE PAGINE ───────────────────────────────────────────────────────────
async function copertina(c: Ctx, foto: PDFImage, logoChiaro: PDFImage) {
  const p = c.doc.addPage([W, H]);
  // la foto riempie la pagina (taglio centrato)
  const sc = Math.max(W / foto.width, H / foto.height);
  const fw = foto.width * sc, fh = foto.height * sc;
  p.drawImage(foto, { x: (W - fw) / 2, y: (H - fh) / 2, width: fw, height: fh });
  // il pannello scuro
  const px = W * 0.365, pw = W * 0.5;
  p.drawRectangle({ x: px, y: 0, width: pw, height: H, color: rgb(0.17, 0.17, 0.17), opacity: 0.94 });
  const cx = px + pw / 2;
  const lw = pw * 0.72;
  const lh = (lw * logoChiaro.height) / logoChiaro.width;
  p.drawImage(logoChiaro, { x: cx - lw / 2, y: H - 70 - lh, width: lw, height: lh });
  const mese = meseReport(c.report.mese).toUpperCase().split("").join(" ");
  testoAdatta(p, mese, cx, 300, c.f.b, 15, pw - 30, BIANCO, "centro");
  testoAdatta(p, "REPORT", cx, 328, c.f.b, 58, pw - 20, BIANCO, "centro");
  // il nome del cliente (al posto del logo, finché non c'è)
  const nome = c.report.dati.intestazione;
  const parole = nome.split(/\s+/);
  const righe: string[] = [];
  let cur = "";
  for (const w of parole) {
    const prova = cur ? `${cur} ${w}` : w;
    if (larg(pulisci(prova, c.f.n), c.f.n, 26) > pw - 40 && cur) {
      righe.push(cur);
      cur = w;
    } else cur = prova;
  }
  if (cur) righe.push(cur);
  righe.slice(0, 3).forEach((r, i) => testoAdatta(p, r, cx, 420 + i * 32, c.f.n, 26, pw - 30, BIANCO, "centro"));
  const [a, m, g] = c.report.dati.emissione.split("-");
  testo(p, "Data emissione report:", px + 22, 690, c.f.b, 13, BIANCO);
  testo(p, `${g}/${m}/${a}`, px + 22, 710, c.f.n, 13, BIANCO);
}

// ════════════════════════════════════════════════════════════════════════
// L'IMPAGINAZIONE A FLUSSO (28/11/2026, revisione grafica chiesta da Simone:
// «siamo un'agenzia di marketing: spazi, blocchi e dettagli curati»).
//  · Le sezioni (Attività, ogni canale, Risultati, Crescita, Consigli,
//    Inside) si susseguono: niente pagine mezze vuote, niente riquadri
//    allungati. Una sezione che non ci sta va INTERA sulla pagina dopo.
//  · Ogni riquadro è alto quanto il suo contenuto: titolo, numero grande,
//    variazione in una pillola verde/rossa, spiegazione breve e, se il CRM
//    conosce i mesi passati, il grafico a colonne degli ultimi mesi.
// ════════════════════════════════════════════════════════════════════════
const TOP0 = 122; // dove comincia il contenuto sotto la testata
const FONDO = H - 44; // dove finisce
const GAP = 12; // spazio tra riquadri
const STACCO = 22; // spazio tra sezioni
const VERDE_SCURO = rgb(0.13, 0.52, 0.22);
const VERDE_CHIARO = rgb(0.87, 0.95, 0.87);
const ROSSO_CHIARO = rgb(0.99, 0.9, 0.9);
const COLONNA = rgb(0.86, 0.83, 0.78);
const PIENO = W - 2 * MX;

type Pos = { p: PDFPage; y: number };
function paginaNuova(c: Ctx): Pos {
  const p = c.doc.addPage([W, H]);
  testata(c, p);
  return { p, y: TOP0 };
}
/** Se `h` non ci sta più in questa pagina, si va alla prossima. */
function posto(c: Ctx, pos: Pos, h: number): Pos {
  return pos.y + h <= FONDO ? pos : paginaNuova(c);
}
/** Lo spazio tra una sezione e l'altra (se non si è appena cambiata pagina). */
const stacca = (pos: Pos): Pos => (pos.y > TOP0 ? { ...pos, y: pos.y + STACCO } : pos);

const MESI_BREVI = ["Gen", "Feb", "Mar", "Apr", "Mag", "Giu", "Lug", "Ago", "Set", "Ott", "Nov", "Dic"];
const meseBreve = (m: string) => `${MESI_BREVI[+m.slice(5, 7) - 1]} ${m.slice(2, 4)}`;
const meseSolo = (m: string) => MESI_BREVI[+m.slice(5, 7) - 1];

// ── L'INTESTAZIONE DI SEZIONE ───────────────────────────────────────────
const ALT_INTESTAZIONE = 52;
/** Icona rossa + titolo grande + sottotitolo, con la riga sottile sotto.
 *  `destra`: un riquadretto in evidenza (es. i follower) sul lato destro. */
function intestazione(
  c: Ctx,
  p: PDFPage,
  y: number,
  o: { tipo?: TipoCanale; titolo: string; sotto?: string; destra?: { nome: string; valore: string; nota?: { testo: string; su: boolean } } },
) {
  let x = MX;
  if (o.tipo) {
    icona(c, p, o.tipo, MX + 15, y + 17, 15);
    x = MX + 40;
  } else {
    p.drawRectangle({ x: MX, y: H - y - 34, width: 4, height: 30, color: ROSSO });
    x = MX + 14;
  }
  const maxT = o.destra ? PIENO - 200 : PIENO - 50;
  testoAdatta(p, o.titolo.toUpperCase(), x, y + 4, c.f.b, 19, maxT);
  if (o.sotto) testoAdatta(p, o.sotto, x, y + 26, c.f.n, 9, maxT, GRIGIO);
  if (o.destra) {
    const bw = 160, bx = W - MX - bw;
    riquadro(p, bx, y - 2, bw, 42, BIANCO, BORDO, 6);
    testo(p, o.destra.nome.toUpperCase(), bx + 12, y + 6, c.f.b, 6.8, GRIGIO);
    testoAdatta(p, o.destra.valore, bx + 12, y + 17, c.f.b, 17, 70);
    if (o.destra.nota) pillola(c, p, o.destra.nota.testo, o.destra.nota.su, bx + bw - 10, y + 20, "dx");
  }
  p.drawRectangle({ x: MX, y: H - y - 44, width: PIENO, height: 0.8, color: BORDO });
}

/** La pillola della variazione («+12,3% vs Ott»). */
function pillola(c: Ctx, p: PDFPage, t: string, su: boolean | null, x: number, top: number, allinea: "sx" | "dx" = "sx") {
  const s = pulisci(t, c.f.b);
  const w = larg(s, c.f.b, 6.8) + 12;
  const xx = allinea === "dx" ? x - w : x;
  riquadro(p, xx, top, w, 13, su == null ? rgb(0.93, 0.93, 0.93) : su ? VERDE_CHIARO : ROSSO_CHIARO, null, 6.5);
  testo(p, s, xx + 6, top + 3.2, c.f.b, 6.8, su == null ? GRIGIO : su ? VERDE_SCURO : ROSSO);
  return w;
}

// ── LO STORICO E LE VARIAZIONI ──────────────────────────────────────────
const serieDi = (c: Ctx, tipo: TipoCanale, id: string) => c.serie?.[`${tipo}:${id}`] ?? [];

/** La variazione sul mese prima (dallo storico, o dal report del mese prima). */
function variazioneDi(c: Ctx, ch: CanaleReport, id: string): { testo: string; su: boolean | null; diff: number } | null {
  const s = ch.tipo === "campagna" ? [] : serieDi(c, ch.tipo, id);
  const ora = s.find((x) => x.mese === c.report.mese);
  const prima = [...s].reverse().find((x) => x.mese < c.report.mese);
  if (!ora || !prima || !prima.valore) return null;
  const pct = ((ora.valore - prima.valore) / prima.valore) * 100;
  const diff = ora.valore - prima.valore;
  if (Math.abs(pct) < 0.1) return { testo: `stabile vs ${meseSolo(prima.mese)}`, su: null, diff };
  return { testo: `${pct > 0 ? "+" : "-"}${testoNumero(Math.abs(pct), 1)}% vs ${meseSolo(prima.mese)}`, su: pct > 0, diff };
}

/** Il grafico a colonne degli ultimi mesi (l'ultimo in rosso). */
function grafico(c: Ctx, p: PDFPage, s: PuntoSerie[], x: number, top: number, w: number, h: number) {
  const max = Math.max(...s.map((v) => v.valore), 1);
  const passo = w / s.length;
  const cw = Math.min(22, passo * 0.58);
  const base = top + h - 10; // sopra le etichette dei mesi
  const altoMax = h - 22;
  p.drawRectangle({ x, y: H - base, width: w, height: 0.6, color: BORDO });
  s.forEach((v, i) => {
    const ultimo = i === s.length - 1;
    const hh = Math.max(1.5, (altoMax * v.valore) / max);
    const cx = x + passo * i + passo / 2;
    p.drawRectangle({ x: cx - cw / 2, y: H - base, width: cw, height: hh, color: ultimo ? ROSSO : COLONNA });
    testo(p, meseSolo(v.mese), cx, base + 3, ultimo ? c.f.b : c.f.n, 5.8, ultimo ? NERO : GRIGIO, "centro");
    if (ultimo || i === 0)
      testo(p, testoNumero(v.valore, v.valore % 1 ? 1 : 0), cx, base - hh - 8, c.f.b, 5.6, ultimo ? NERO : GRIGIO, "centro");
  });
}

// ── IL RIQUADRO DI UN NUMERO ────────────────────────────────────────────
// Alto quanto serve: titolo, numero grande, pillola della variazione,
// spiegazione INTERA (mai tagliata a metà) e, se c'è lo storico, il grafico.
// I riquadri col grafico stanno sulle stesse righe: una riga senza grafici
// è più bassa, così non restano riquadri vuoti in fondo.
type Carta = { m: MetricaReport; serie: PuntoSerie[]; varia: ReturnType<typeof variazioneDi> };
const ALT_GRAFICO = 50;
const DESC = 6.7; // corpo della spiegazione
const stretta = (w: number) => w < 170;

function preparaCarte(c: Ctx, ch: CanaleReport, metriche: MetricaReport[]): Carta[] {
  const carte = metriche.map((m) => ({
    m,
    serie: ch.tipo === "campagna" ? [] : serieDi(c, ch.tipo, m.id),
    varia: variazioneDi(c, ch, m.id),
  }));
  // prima quelli col grafico (l'ordine tra loro resta quello scelto)
  return [...carte.filter((k) => k.serie.length >= 2), ...carte.filter((k) => k.serie.length < 2)];
}

const righeDesc = (c: Ctx, k: Carta, w: number) => (k.m.descrizione ? aCapo(k.m.descrizione, c.f, DESC, w - 24) : []);
function altCarta(c: Ctx, k: Carta, w: number, conGrafico: boolean): number {
  const testa = stretta(w) && k.varia ? 70 : 54;
  return testa + righeDesc(c, k, w).length * (DESC + 2.2) + (conGrafico ? ALT_GRAFICO + 6 : 10);
}

function disegnaCarta(c: Ctx, p: PDFPage, k: Carta, x: number, top: number, w: number, h: number, conGrafico: boolean) {
  riquadro(p, x, top, w, h, CREMA, BORDO, 6);
  testoAdatta(p, k.m.nome, x + 12, top + 12, c.f.n, 8.8, w - 24, GRIGIO);
  const sotto = stretta(w);
  testoAdatta(p, k.m.valore || "-", x + 12, top + 25, c.f.b, 21, w - 24 - (k.varia && !sotto ? 82 : 0));
  let y = top + 54;
  if (k.varia) {
    if (sotto) {
      pillola(c, p, k.varia.testo, k.varia.su, x + 12, top + 50);
      y = top + 70;
    } else pillola(c, p, k.varia.testo, k.varia.su, x + w - 12, top + 30, "dx");
  }
  righeDesc(c, k, w).forEach((r, i) => scriviRiga(p, r, x + 12, y + i * (DESC + 2.2), c.f, DESC, GRIGIO));
  if (conGrafico && k.serie.length >= 2) grafico(c, p, k.serie, x + 12, top + h - ALT_GRAFICO - 6, w - 24, ALT_GRAFICO);
}

/** Quanti riquadri per riga: fino a 4 tutti affiancati, poi 3 per riga. */
const colonne = (n: number) => (n <= 4 ? Math.max(n, 1) : 3);

/** Le righe della griglia, già misurate. */
function righeGriglia(c: Ctx, ch: CanaleReport, metriche: MetricaReport[]) {
  const carte = preparaCarte(c, ch, metriche);
  const out: { carte: Carta[]; w: number; h: number; conGrafico: boolean }[] = [];
  // i riquadri col grafico e quelli senza su righe diverse: niente riquadri
  // vuoti in fondo accanto a un grafico
  const gruppi = [carte.filter((k) => k.serie.length >= 2), carte.filter((k) => k.serie.length < 2)];
  for (const g of gruppi) {
    const col = colonne(g.length);
    for (let i = 0; i < g.length; i += col) {
      const riga = g.slice(i, i + col);
      const w = (PIENO - GAP * (riga.length - 1)) / riga.length;
      const conGrafico = riga.some((k) => k.serie.length >= 2);
      out.push({ carte: riga, w, conGrafico, h: Math.max(...riga.map((k) => altCarta(c, k, w, conGrafico))) });
    }
  }
  return out;
}

/** La griglia dei riquadri: tutti alti uguale per riga, le righe non si spezzano. */
function griglia(c: Ctx, pos: Pos, ch: CanaleReport, metriche: MetricaReport[]): Pos {
  const righe = righeGriglia(c, ch, metriche);
  for (const r of righe) {
    pos = posto(c, pos, r.h);
    r.carte.forEach((k, j) => disegnaCarta(c, pos.p, k, MX + j * (r.w + GAP), pos.y, r.w, r.h, r.conGrafico));
    pos = { ...pos, y: pos.y + r.h + GAP };
  }
  return righe.length ? { ...pos, y: pos.y - GAP } : pos;
}

const haValori = (ch: CanaleReport) =>
  !!ch.inEvidenza?.valore.trim() || ch.metriche.some((m) => m.valore.trim()) || !!ch.newsletter?.length;

const NOME_SEZIONE: Partial<Record<TipoCanale, string>> = {
  instagram: "Instagram", facebook: "Facebook", linkedin: "LinkedIn", tiktok: "TikTok",
  gbp: "Google Business Profile", brevo: "Newsletter", sito: "Sito web", googleads: "Campagne Google Ads",
};
const SOTTO_SEZIONE: Partial<Record<TipoCanale, string>> = {
  instagram: "Report social Meta", facebook: "Report social Meta", linkedin: "Report social",
  tiktok: "Report social", gbp: "La tua scheda su Google", brevo: "Report newsletter Brevo",
  sito: "Le ricerche su Google (Search Console)", googleads: "Le campagne su Google",
};

/** Quanto è alta una sezione (per tenerla intera se ci sta in una pagina). */
function altezzaSezioneCanale(c: Ctx, ch: CanaleReport): number {
  const righe = righeGriglia(c, ch, ch.metriche.filter((m) => m.valore.trim()));
  let h = ALT_INTESTAZIONE + 4 + righe.reduce((t, r) => t + r.h + GAP, 0);
  if (ch.uomini?.trim() || ch.donne?.trim()) h += 66 + GAP;
  return h;
}

// ── LE SEZIONI ──────────────────────────────────────────────────────────
/** ATTIVITÀ: frase d'apertura in evidenza, poi un riquadro per attività
 *  (titolo rosso + testo), mai spezzato tra due pagine. */
function sezioneAttivita(c: Ctx, pos: Pos, prossima = 0): Pos {
  const d = c.report.dati;
  const voci = d.attivita.filter((a) => a.testo.trim() || !a.altro);
  if (!voci.length && !d.introduzione?.trim()) return pos;
  const size = 8.8;
  const lt = PIENO - 34;
  const intro = d.introduzione?.trim() ? aCapo(d.introduzione.trim(), c.f, 10, PIENO - 30) : [];
  const blocchi = voci.map((a) => ({ a, righe: righeDi(a.testo, c.f, size, lt) }));
  // le misure, con un «respiro» k (1 = naturale)
  const misura = (k: number) => {
    const passo = 12.6 * k;
    const altIntro = intro.length ? intro.length * 14 * k + 24 * k : 0;
    const hb = blocchi.map((b) => 36 * k + b.righe.reduce((t, r) => t + (r ? passo : 7 * k), 0) + 6 * k);
    const tot =
      ALT_INTESTAZIONE + 4 + (altIntro ? altIntro + GAP * k : 0) + hb.reduce((t, h) => t + h + GAP * k, 0) - GAP * k;
    return { passo, altIntro, hb, tot };
  };
  pos = posto(c, stacca(pos), ALT_INTESTAZIONE + misura(1).altIntro + 60);
  // IL RESPIRO (28/11/2026): se le attività stanno nella pagina ma la
  // sezione dopo no, invece di lasciare un buco bianco le attività si
  // distribuiscono su tutta la pagina (righe e riquadri un po' più ariosi).
  let k = 1;
  const nat = misura(1).tot;
  const libero = FONDO - pos.y;
  if (nat <= libero && prossima > 0 && libero - nat - STACCO < prossima) k = Math.min(1.32, libero / nat);
  const m = misura(k);
  intestazione(c, pos.p, pos.y, { titolo: "Attività del mese", sotto: "Cosa abbiamo fatto per te · " + meseReport(c.report.mese) });
  pos = { ...pos, y: pos.y + ALT_INTESTAZIONE + 4 };
  if (intro.length) {
    riquadro(pos.p, MX, pos.y, PIENO, m.altIntro, rgb(0.995, 0.955, 0.95), null, 6);
    pos.p.drawRectangle({ x: MX, y: H - pos.y - m.altIntro, width: 4, height: m.altIntro, color: ROSSO });
    intro.forEach((r, i) => scriviRiga(pos.p, r, MX + 18, pos.y + 12 * k + i * 14 * k, c.f, 10, NERO));
    pos = { ...pos, y: pos.y + m.altIntro + GAP * k };
  }
  blocchi.forEach(({ a, righe }, i) => {
    const h = m.hb[i];
    pos = posto(c, pos, h);
    riquadro(pos.p, MX, pos.y, PIENO, h, CREMA, BORDO, 6);
    pos.p.drawRectangle({ x: MX, y: H - pos.y - h, width: 3, height: h, color: ROSSO });
    testoAdatta(pos.p, a.titolo.toUpperCase(), MX + 17, pos.y + 13 * k, c.f.b, 9.5, lt, ROSSO);
    let yy = pos.y + 32 * k;
    for (const r of righe) {
      if (r) scriviRiga(pos.p, r, MX + 17, yy, c.f, size);
      yy += r ? m.passo : 7 * k;
    }
    pos = { ...pos, y: pos.y + h + GAP * k };
  });
  return { ...pos, y: pos.y - GAP * k };
}

/** La sezione di un canale: intestazione con icona (e i follower a destra),
 *  i riquadri dei numeri, la demografia, le newsletter. */
function sezioneCanale(c: Ctx, pos: Pos, ch: CanaleReport): Pos {
  if (!haValori(ch)) return pos;
  const alt = altezzaSezioneCanale(c, ch);
  // intera nella pagina se ci sta in una pagina vuota; se no almeno con la prima riga
  pos = stacca(pos);
  pos = alt <= FONDO - TOP0 ? posto(c, pos, alt) : posto(c, pos, ALT_INTESTAZIONE + 140);
  const ev = ch.inEvidenza?.valore.trim() ? ch.inEvidenza : undefined;
  const vEv = ev ? variazioneDi(c, ch, ev.id) : null;
  const titolo =
    ch.tipo === "campagna" ? `Campagna ${ch.sottotitolo.toLowerCase().replace(/(^|\s)\S/g, (x) => x.toUpperCase())}` : NOME_SEZIONE[ch.tipo] ?? ch.sottotitolo;
  intestazione(c, pos.p, pos.y, {
    tipo: ch.tipo,
    titolo,
    sotto: `${ch.tipo === "campagna" ? "Campagna Meta" : SOTTO_SEZIONE[ch.tipo] ?? ch.titolo} · Periodo: ${ch.periodo}`,
    destra: ev
      ? {
          nome: ev.nome,
          valore: ev.valore,
          nota: vEv
            ? { testo: vEv.diff ? `${vEv.diff > 0 ? "+" : "-"}${testoNumero(Math.abs(vEv.diff))} vs ${vEv.testo.split(" vs ")[1]}` : vEv.testo, su: vEv.diff >= 0 }
            : undefined,
        }
      : undefined,
  });
  pos = { ...pos, y: pos.y + ALT_INTESTAZIONE + 4 };
  pos = griglia(c, pos, ch, ch.metriche.filter((m) => m.valore.trim()));

  if (ch.uomini?.trim() || ch.donne?.trim()) {
    pos = posto(c, { ...pos, y: pos.y + GAP }, 66);
    const h = 66;
    riquadro(pos.p, MX, pos.y, PIENO, h, CREMA, BORDO, 6);
    testo(pos.p, "Demografia del pubblico", MX + 12, pos.y + 12, c.f.b, 9.5);
    aCapo("Dati aggregati su età e genere dichiarati dagli utenti nei profili Facebook e Instagram.", c.f, 6.9, 200).forEach((r, i) =>
      scriviRiga(pos.p, r, MX + 12, pos.y + 28 + i * 9, c.f, 6.9),
    );
    const bx = MX + 250, bw = PIENO - 262;
    ([["Uomini", ch.uomini, ROSSO], ["Donne", ch.donne, rgb(0.55, 0.55, 0.55)]] as const).forEach(([et, v, col], i) => {
      const t = pos.y + 12 + i * 25;
      testo(pos.p, et, bx, t, c.f.n, 8, GRIGIO);
      testo(pos.p, v || "-", bx + bw, t - 1, c.f.b, 10, NERO, "dx");
      const n = Math.min(numeroDi(v) ?? 0, 100);
      pos.p.drawRectangle({ x: bx, y: H - t - 19, width: bw, height: 6, color: rgb(0.93, 0.91, 0.87) });
      pos.p.drawRectangle({ x: bx, y: H - t - 19, width: Math.max(1.5, (bw * n) / 100), height: 6, color: col });
    });
    pos = { ...pos, y: pos.y + h };
  }

  // le singole newsletter: una tabellina per newsletter, tre per riga
  const nl = (ch.newsletter ?? []).filter((n) => n.metriche.some((m) => m.valore.trim()));
  if (nl.length) {
    pos = posto(c, { ...pos, y: pos.y + GAP + 4 }, 30 + 26 + 6 * 15);
    testo(pos.p, "Le newsletter del mese", MX, pos.y, c.f.b, 10.5);
    pos = { ...pos, y: pos.y + 20 };
    const col = Math.min(3, nl.length === 4 ? 2 : nl.length);
    const w = (PIENO - GAP * (col - 1)) / col;
    for (let i = 0; i < nl.length; i += col) {
      const riga = nl.slice(i, i + col);
      const h = 30 + Math.max(...riga.map((n) => n.metriche.filter((m) => m.valore.trim()).length)) * 15 + 6;
      pos = posto(c, pos, h);
      riga.forEach((n, j) => {
        const x = MX + j * (w + GAP);
        riquadro(pos.p, x, pos.y, w, h, CREMA, BORDO, 6);
        testoAdatta(pos.p, n.nome, x + 12, pos.y + 11, c.f.b, 10, w - 24, ROSSO);
        n.metriche
          .filter((m) => m.valore.trim())
          .forEach((m, z) => {
            const t = pos.y + 30 + z * 15;
            if (z > 0) pos.p.drawRectangle({ x: x + 12, y: H - t + 3.5, width: w - 24, height: 0.5, color: BORDO });
            testoAdatta(pos.p, m.nome, x + 12, t, c.f.n, 8, w - 80, GRIGIO);
            testoAdatta(pos.p, m.valore, x + w - 12, t - 0.5, c.f.b, 9, 60, NERO, "dx");
          });
      });
      pos = { ...pos, y: pos.y + h + GAP };
    }
    pos = { ...pos, y: pos.y - GAP };
  }
  return pos;
}

/** RISULTATI E IMPATTI: il mese in sintesi, un riquadro per social + il
 *  riquadro verde del trend. Sempre intera. */
function sezioneRisultati(c: Ctx, pos: Pos): Pos {
  const canali = canaliRisultati(c.report.dati).filter(haValori).slice(0, 4);
  if (!canali.length) return pos;
  const n = canali.length;
  const w = (PIENO - GAP * (n - 1)) / n;
  const trendDi = (ch: CanaleReport) => (c.report.dati.trend.find((t) => t.canaleId === ch.id)?.righe ?? []).filter((r) => r.trim());
  const maxRighe = Math.max(0, ...canali.map((ch) => trendDi(ch).length));
  const altVoci = 3 * 50 + 30;
  const altTrend = maxRighe ? 52 + maxRighe * 13 : 0;
  const alt = ALT_INTESTAZIONE + 4 + altVoci + (altTrend ? GAP + altTrend : 0);
  pos = posto(c, stacca(pos), alt);
  intestazione(c, pos.p, pos.y, { titolo: "Risultati e impatti", sotto: `Il mese in sintesi · ${meseReport(c.report.mese)}` });
  const y0 = pos.y + ALT_INTESTAZIONE + 4;
  canali.forEach((ch, i) => {
    const x = MX + i * (w + GAP);
    riquadro(pos.p, x, y0, w, altVoci, CREMA, BORDO, 6);
    icona(c, pos.p, ch.tipo, x + 20, y0 + 20, 11);
    testoAdatta(pos.p, NOME_SEZIONE[ch.tipo] ?? "", x + 37, y0 + 15, c.f.b, 10, w - 46);
    const voci = [ch.inEvidenza, ...ch.metriche.filter((m) => m.id !== "nuovi")]
      .filter((m): m is MetricaReport => !!m && !!m.valore.trim())
      .slice(0, 3);
    voci.forEach((m, k) => {
      const t = y0 + 40 + k * 50;
      if (k > 0) pos.p.drawRectangle({ x: x + 12, y: H - t + 6, width: w - 24, height: 0.5, color: BORDO });
      testoAdatta(pos.p, m.nome.replace(" con i contenuti", ""), x + 12, t, c.f.n, 8.5, w - 24, GRIGIO);
      testoAdatta(pos.p, m.valore, x + 12, t + 13, c.f.b, n > 3 ? 16 : 19, w - 24);
      const v = variazioneDi(c, ch, m.id);
      if (v) pillola(c, pos.p, v.testo, v.su, x + w - 12, t + 17, "dx");
    });
    const righe = trendDi(ch);
    if (righe.length) {
      const t = y0 + altVoci + GAP;
      const tr = c.report.dati.trend.find((z) => z.canaleId === ch.id);
      // in calo: riquadro rosso, freccia in giù e «Trend in decrescita»
      const giu = segnoTrend(righe) < 0;
      riquadro(pos.p, x, t, w, altTrend, giu ? rgb(0.97, 0.67, 0.66) : VERDE, null, 6);
      pos.p.drawSvgPath(
        giu ? "M 0 -10 L 7 -4 L 11 -8 L 19 0 M 14 0 L 19 0 L 19 -5" : "M 0 0 L 7 -6 L 11 -2 L 19 -10 M 14 -10 L 19 -10 L 19 -5",
        { x: x + 12, y: H - t - 21, borderColor: NERO, borderWidth: 1.8 },
      );
      testoAdatta(pos.p, titoloTrendDa(tr, righe), x + 38, t + 11, c.f.b, 11, w - 46);
      testoAdatta(pos.p, introTrend(ch), x + 12, t + 32, c.f.n, 7.5, w - 24, NERO);
      righe.forEach((r, z) => testoAdatta(pos.p, r, x + 12, t + 46 + z * 13, c.f.b, 8.8, w - 24));
    }
  });
  return { ...pos, y: pos.y + alt };
}

/** LA TUA CRESCITA DA QUANDO SIAMO INSIEME + LA SIMULAZIONE. */
function sezioneCrescita(c: Ctx, pos: Pos): Pos {
  const k = c.report.dati.crescita;
  if (!k?.incluso) return pos;
  const righe = k.righe.filter((r) => r.da.trim() && r.a.trim());
  const sim = k.sim.filter((r) => r.oggi.trim() && previstoSim(r));
  if (!righe.length && !sim.length) return pos;
  const intro = k.intro?.trim() ? aCapo(k.intro, c.f, 9.5, PIENO) : [];
  const col = righe.length >= 3 ? 3 : Math.max(righe.length, 1);
  const w = (PIENO - GAP * (col - 1)) / col;
  const hC = 118;
  const altCrescita = righe.length ? Math.ceil(righe.length / col) * (hC + GAP) : 0;
  pos = posto(c, stacca(pos), ALT_INTESTAZIONE + 4 + intro.length * 13 + 8 + Math.min(altCrescita, hC + GAP));
  intestazione(c, pos.p, pos.y, { titolo: "La tua crescita", sotto: "Da quando lavoriamo insieme" });
  pos = { ...pos, y: pos.y + ALT_INTESTAZIONE + 4 };
  intro.forEach((r, i) => scriviRiga(pos.p, r, MX, pos.y + i * 13, c.f, 9.5, NERO));
  pos = { ...pos, y: pos.y + intro.length * 13 + (intro.length ? 8 : 0) };
  for (let i = 0; i < righe.length; i += col) {
    pos = posto(c, pos, hC);
    righe.slice(i, i + col).forEach((r, j) => {
      const x = MX + j * (w + GAP);
      const y = pos.y;
      riquadro(pos.p, x, y, w, hC, CREMA, BORDO, 6);
      icona(c, pos.p, r.tipo, x + 20, y + 20, 10);
      testoAdatta(pos.p, r.nome, x + 36, y + 15, c.f.n, 8.5, w - 46, GRIGIO);
      const pct = pctCrescita(r.da, r.a);
      if (pct != null)
        testoAdatta(pos.p, `${pct >= 0 ? "+" : "-"}${testoNumero(Math.abs(pct), 1)}%`, x + 12, y + 34, c.f.b, 24, w - 24, pct >= 0 ? VERDE_SCURO : ROSSO);
      const vDa = numeroDi(r.da), vA = numeroDi(r.a);
      if (vDa != null && vA != null && vA !== vDa) {
        const cosa = (r.nome.split("·").pop() ?? "").trim().toLowerCase();
        const diff = vA - vDa;
        testoAdatta(pos.p, `${diff > 0 ? "+" : "-"}${testoNumero(Math.abs(diff), diff % 1 ? 2 : 0)} ${cosa} ${diff > 0 ? "in più" : "in meno"}`, x + 12, y + 62, c.f.b, 9.5, w - 24);
      }
      // le due colonne: inizio e oggi
      if (vDa != null && vA != null) {
        const max = Math.max(vDa, vA, 1);
        const bw = w - 24;
        ([[r.meseDa ? meseBreve(r.meseDa) : "Inizio", vDa, COLONNA], ["Oggi", vA, ROSSO]] as const).forEach(([et, v, colr], z) => {
          const t = y + 82 + z * 15;
          testo(pos.p, et, x + 12, t, c.f.n, 6.5, GRIGIO);
          pos.p.drawRectangle({ x: x + 46, y: H - t - 7, width: bw - 34 - 40, height: 6, color: rgb(0.94, 0.92, 0.88) });
          pos.p.drawRectangle({ x: x + 46, y: H - t - 7, width: Math.max(1.5, ((bw - 74) * v) / max), height: 6, color: colr });
          testo(pos.p, testoNumero(v, v % 1 ? 2 : 0), x + w - 12, t, c.f.b, 6.8, NERO, "dx");
        });
      }
    });
    pos = { ...pos, y: pos.y + hC + GAP };
  }
  pos = { ...pos, y: pos.y - (righe.length ? GAP : 0) };

  if (sim.length) {
    const lt = PIENO - 32;
    const simTesto = k.simTesto?.trim() ? aCapo(k.simTesto, c.f, 8.6, lt) : [];
    const h = 46 + simTesto.length * 12 + 6 + sim.length * 34 + 22;
    pos = posto(c, { ...pos, y: pos.y + GAP + 4 }, h);
    riquadro(pos.p, MX, pos.y, PIENO, h, rgb(0.997, 0.96, 0.955), rgb(0.95, 0.82, 0.8), 6);
    pos.p.drawRectangle({ x: MX, y: H - pos.y - 30, width: PIENO, height: 30, color: ROSSO });
    testoAdatta(pos.p, `SIMULAZIONE · ${(k.simTitolo || "cosa può succedere").toUpperCase()}`, MX + 16, pos.y + 10, c.f.b, 11, lt, BIANCO);
    let yy = pos.y + 42;
    simTesto.forEach((r) => {
      scriviRiga(pos.p, r, MX + 16, yy, c.f, 8.6);
      yy += 12;
    });
    yy += 6;
    for (const r of sim) {
      const o = numeroDi(r.oggi) ?? 0;
      const prev = numeroDi(previstoSim(r)) ?? 0;
      testoAdatta(pos.p, r.nome, MX + 16, yy, c.f.b, 9, 170);
      const bx = MX + 196, bw = PIENO - 196 - 130;
      const max = Math.max(o, prev, 1);
      ([[o, COLONNA, "Oggi"], [prev, ROSSO, "Stima"]] as const).forEach(([v, colr, et], z) => {
        const t = yy + z * 11 - 1;
        pos.p.drawRectangle({ x: bx, y: H - t - 7, width: bw, height: 6, color: rgb(0.94, 0.92, 0.88) });
        pos.p.drawRectangle({ x: bx, y: H - t - 7, width: Math.max(1.5, (bw * v) / max), height: 6, color: colr });
        testo(pos.p, `${et} ${testoNumero(v, v % 1 ? 2 : 0)}`, bx + bw + 8, t - 0.5, z ? c.f.b : c.f.n, 7, z ? NERO : GRIGIO);
      });
      pillola(c, pos.p, `+${testoNumero(numeroDi(r.pct) ?? 0, 1)}%`, true, W - MX - 14, yy + 2, "dx");
      yy += 34;
    }
    testo(
      pos.p,
      `Stima indicativa ${k.simOrizzonte ?? ""}: i risultati dipendono dal mercato e dalle scelte condivise insieme.`.replace("  ", " "),
      MX + 16, pos.y + h - 16, c.f.n, 7, GRIGIO,
    );
    pos = { ...pos, y: pos.y + h };
  }
  return pos;
}

/** CONSIGLI DEGLI ESPERTI: la proposta, con la riga in evidenza su fascia rossa. */
function sezioneConsigli(c: Ctx, pos: Pos): Pos {
  const k = c.report.dati.consiglio;
  if (!k || (!k.testo.trim() && !k.titolo.trim())) return pos;
  const lt = PIENO - 36;
  const righe = righeDi(k.testo, c.f, 9.2, lt);
  const ev = (k.evidenza ?? "").trim();
  const ch = (k.chiusura ?? "").trim();
  const h = 24 + (k.titolo ? 26 : 0) + righe.reduce((t, r) => t + (r ? 13.4 : 7), 0) + (ev ? 40 : 4) + (ch ? 22 : 0) + 6;
  pos = posto(c, stacca(pos), ALT_INTESTAZIONE + 4 + h);
  intestazione(c, pos.p, pos.y, { titolo: "Consigli degli esperti", sotto: "La nostra proposta per far crescere ancora la tua attività" });
  pos = { ...pos, y: pos.y + ALT_INTESTAZIONE + 4 };
  riquadro(pos.p, MX, pos.y, PIENO, h, CREMA, BORDO, 6);
  let yy = pos.y + 18;
  if (k.titolo) {
    testoAdatta(pos.p, k.titolo.toUpperCase(), MX + 18, yy, c.f.b, 14, lt, ROSSO);
    yy += 26;
  }
  for (const r of righe) {
    if (r) scriviRiga(pos.p, r, MX + 18, yy, c.f, 9.2);
    yy += r ? 13.4 : 7;
  }
  if (ev) {
    yy += 8;
    const s = pulisci(ev, c.f.b);
    let size = 11;
    while (size > 7 && larg(s, c.f.b, size) > lt - 24) size -= 0.5;
    const bw = larg(s, c.f.b, size) + 24;
    riquadro(pos.p, MX + 18, yy, bw, 24, ROSSO, null, 4);
    testo(pos.p, s, MX + 30, yy + 7, c.f.b, size, BIANCO);
    yy += 36;
  }
  if (ch) testoAdatta(pos.p, ch, MX + 18, yy + 2, c.f.b, 9.2, lt, NERO);
  return { ...pos, y: pos.y + h };
}

/** INSIDE SCALAWEB: sempre intero. */
function sezioneInside(c: Ctx, pos: Pos, inside: PDFImage[]): Pos {
  const lt = PIENO - 32;
  const iw = (lt - 2 * 14) / 3;
  const ih = Math.min(...inside.map((im) => (iw * im.height) / im.width), 200);
  const h = 40 + ih + 54;
  pos = posto(c, stacca(pos), ALT_INTESTAZIONE + 4 + h);
  intestazione(c, pos.p, pos.y, { titolo: "Inside Scalaweb", sotto: "Il nostro lavoro, dietro le quinte" });
  pos = { ...pos, y: pos.y + ALT_INTESTAZIONE + 4 };
  riquadro(pos.p, MX, pos.y, PIENO, h, CREMA, BORDO, 6);
  testoAdatta(
    pos.p,
    "Il nostro obiettivo non è soltanto gestire i contenuti, ma essere un partner stabile e orientato alla crescita del brand.",
    MX + 16, pos.y + 15, c.f.n, 9, lt, NERO,
  );
  inside.forEach((im, i) => {
    const x = MX + 16 + i * (iw + 14);
    const top = pos.y + 36;
    const hh = (iw * im.height) / im.width;
    // taglio centrato alla stessa altezza per tutte
    pos.p.drawRectangle({ x: x - 0.6, y: H - top - ih - 0.6, width: iw + 1.2, height: ih + 1.2, color: BORDO });
    pos.p.drawImage(im, { x, y: H - top - ih - (hh - ih) / 2, width: iw, height: hh });
  });
  // la parte delle immagini che sborda si copre col bianco del riquadro
  testoAdatta(
    pos.p,
    "Sulle nostre pagine social puoi restare sempre aggiornato sul nostro approccio e sulle nuove opportunità digitali.",
    MX + 16, pos.y + 44 + ih, c.f.n, 8.5, lt, GRIGIO,
  );
  testo(pos.p, "@scalaweb_official  ·  www.scalaweb.it", MX + 16, pos.y + 60 + ih, c.f.b, 9, ROSSO);
  return { ...pos, y: pos.y + h };
}

function chiusura(c: Ctx, sw: PDFImage) {
  const p = c.doc.addPage([W, H]);
  fasciaAlta(p);
  fasciaBassa(p);
  const w = 360;
  const h = (w * sw.height) / sw.width;
  p.drawImage(sw, { x: (W - w) / 2, y: H - 300 - h, width: w, height: h });
  const righe = [
    "Via Circonvallazione 30, Quattordio (AL)",
    "Tel: +39 0131 1978137",
    "Cell: +39 375 80 23 226",
    "Email: info@scalaweb.it",
    "www.scalaweb.it",
  ];
  righe.forEach((r, i) => testo(p, r, W / 2, 300 + h + 30 + i * 20, c.f.n, 12, NERO, "centro"));
}

// ── IL DOCUMENTO ────────────────────────────────────────────────────────
async function immagine(doc: PDFDocument, url: string): Promise<PDFImage> {
  const b = await fetch(url).then((r) => {
    if (!r.ok) throw new Error(`Immagine non trovata: ${url}`);
    return r.arrayBuffer();
  });
  return /\.png$/i.test(url) ? doc.embedPng(b) : doc.embedJpg(b);
}

/** Prepara il PDF del report. `bozza`: scritta «BOZZA» su ogni pagina. */
export async function generaReportMensilePdf(
  report: ReportMensile,
  opz: { bozza?: boolean; serie?: Record<string, PuntoSerie[]> } = {},
): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  doc.setTitle(`Report ${meseReport(report.mese)} — ${report.dati.intestazione}`);
  doc.setAuthor("Scalaweb");
  const f: Font = {
    n: await doc.embedFont(StandardFonts.Helvetica),
    b: await doc.embedFont(StandardFonts.HelveticaBold),
  };
  const [foto, logo, logoChiaro, sw, ...inside] = await Promise.all([
    immagine(doc, "/report-mensile/copertina.jpg"),
    immagine(doc, "/logo-scalaweb-completo.png"),
    immagine(doc, "/report-mensile/logo-chiaro.png"),
    immagine(doc, "/report-mensile/sw.png"),
    immagine(doc, "/report-mensile/inside-1.jpg"),
    immagine(doc, "/report-mensile/inside-2.jpg"),
    immagine(doc, "/report-mensile/inside-3.jpg"),
  ]);
  const c: Ctx = { doc, f, logo, report, serie: opz.serie };

  await copertina(c, foto, logoChiaro);
  // le sezioni una dopo l altra, a flusso (una sezione non si spezza)
  let pos = paginaNuova(c);
  const canali = report.dati.canali.filter((ch) => ch.incluso);
  const SOCIAL = ["instagram", "facebook", "linkedin", "tiktok"];
  // la sezione dopo le attività: serve a sapere se lasciare respiro
  const dopo = [...canali.filter((x) => SOCIAL.includes(x.tipo)), ...canali.filter((x) => !SOCIAL.includes(x.tipo))].find(haValori);
  pos = sezioneAttivita(c, pos, dopo ? altezzaSezioneCanale(c, dopo) : 0);
  for (const ch of canali.filter((x) => SOCIAL.includes(x.tipo))) pos = sezioneCanale(c, pos, ch);
  pos = sezioneRisultati(c, pos);
  for (const ch of canali.filter((x) => !SOCIAL.includes(x.tipo))) pos = sezioneCanale(c, pos, ch);
  pos = sezioneCrescita(c, pos);
  pos = sezioneConsigli(c, pos);
  sezioneInside(c, pos, inside);
  chiusura(c, sw);

  if (opz.bozza) {
    for (const p of doc.getPages()) {
      p.drawText("BOZZA", {
        x: W / 2 - 150, y: H / 2 - 40, size: 110, font: f.b, color: ROSSO, opacity: 0.08,
      });
    }
  }
  return doc.save();
}
