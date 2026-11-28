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
  pctCrescita,
  previstoSim,
  numeroDi,
  testoNumero,
  pezziGrassetto,
  type CanaleReport,
  type MetricaReport,
  type ReportMensile,
  type TipoCanale,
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
  /** il report del mese prima, per i confronti */
  prima?: ReportMensile;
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

/** Il titolo di pagina: righe nere grandi + riga rossa. */
function titolo(c: Ctx, p: PDFPage, nere: string[], rossa?: string, top = 120): number {
  let y = top;
  for (const r of nere) {
    testoAdatta(p, r.toUpperCase(), MX, y, c.f.b, 23, 330);
    y += 24;
  }
  if (rossa) {
    testoAdatta(p, rossa.toUpperCase(), MX, y, c.f.b, 17, 330, ROSSO);
    y += 20;
  }
  return y;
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

// Il fondo utile delle pagine (sopra resta il margine bianco).
const FONDO = H - 46;
const VERDE_SCURO = rgb(0.13, 0.55, 0.22);

/** ATTIVITÀ: riquadro crema con ogni attività. Un'attività NON si spezza
 *  tra due pagine: se non ci sta, va tutta sulla pagina dopo (si divide
 *  solo se da sola è più lunga di una pagina intera). */
function attivita(c: Ctx) {
  const d = c.report.dati;
  const voci = d.attivita.filter((a) => a.testo.trim() || !a.altro);
  if (!voci.length && !d.introduzione) return;
  const size = 8.8;
  const passo = size * 1.45;
  const largTesto = W - 2 * MX - 36;
  type Blocco = { titolo?: string; righe: (Riga | null)[] };
  const blocchi: Blocco[] = [];
  if (d.introduzione?.trim()) blocchi.push({ righe: righeDi(d.introduzione, c.f, size, largTesto) });
  for (const a of voci) blocchi.push({ titolo: a.titolo, righe: righeDi(a.testo, c.f, size, largTesto) });
  const altezza = (b: Blocco) =>
    (b.titolo ? 21 : 0) + b.righe.reduce((t, r) => t + (r ? passo : passo * 0.6), 0) + 14;

  const riquadri: { p: PDFPage; top: number; h: number }[] = [];
  const scritte: (() => void)[] = [];
  let p!: PDFPage;
  let y = 0;
  let inizio = 0;
  let spazioPagina = 0;
  const chiudi = () => {
    if (p) riquadri.push({ p, top: inizio, h: y - inizio + 4 });
  };
  const nuova = () => {
    if (p) chiudi();
    p = c.doc.addPage([W, H]);
    testata(c, p);
    inizio = titolo(c, p, ["ATTIVITÀ"]) + 14;
    y = inizio + 18;
    spazioPagina = FONDO - y;
  };
  nuova();
  for (const b of blocchi) {
    const alt = altezza(b);
    // non ci sta qui ma ci starebbe su una pagina nuova: si va a capo pagina
    if (y + alt > FONDO && alt <= spazioPagina) nuova();
    if (b.titolo) {
      const pp = p, yy = y, tt = b.titolo;
      scritte.push(() => testo(pp, tt.toUpperCase(), MX + 18, yy, c.f.b, 9.2));
      y += 21;
    }
    for (const r of b.righe) {
      if (y + passo > FONDO) nuova(); // solo per i blocchi più lunghi di una pagina
      if (r) {
        const pp = p, yy = y, rr = r;
        scritte.push(() => scriviRiga(pp, rr, MX + 18, yy, c.f, size));
      }
      y += r ? passo : passo * 0.6;
    }
    y += 14;
  }
  chiudi();
  for (const q of riquadri) riquadro(q.p, MX, q.top, W - 2 * MX, q.h);
  for (const s of scritte) s();
}

// ── IL CONFRONTO COL MESE PRIMA ─────────────────────────────────────────
type Confronto = { prima: number; ora: number; mesePrima: string; meseOra: string };
const MESI_BREVI = ["Gen", "Feb", "Mar", "Apr", "Mag", "Giu", "Lug", "Ago", "Set", "Ott", "Nov", "Dic"];
const meseBreve = (m: string) => `${MESI_BREVI[+m.slice(5, 7) - 1]} ${m.slice(2, 4)}`;

function confrontoDi(c: Ctx, ch: CanaleReport, id: string, evidenza = false): Confronto | undefined {
  const prima = c.prima;
  if (!prima) return undefined;
  const pc = prima.dati.canali.find(
    (x) => x.tipo === ch.tipo && x.incluso && (ch.tipo !== "campagna" || x.sottotitolo === ch.sottotitolo),
  );
  if (!pc) return undefined;
  const mOra = evidenza ? ch.inEvidenza : ch.metriche.find((m) => m.id === id);
  const mPr = evidenza ? pc.inEvidenza : pc.metriche.find((m) => m.id === id);
  const ora = numeroDi(mOra?.valore);
  const pr = numeroDi(mPr?.valore);
  if (ora == null || pr == null) return undefined;
  return { prima: pr, ora, mesePrima: prima.mese, meseOra: c.report.mese };
}

/** Le due barre (mese prima / questo mese) e la variazione. */
function barre(c: Ctx, p: PDFPage, k: Confronto, x: number, top: number, w: number, etichette?: [string, string], alto = 7) {
  const max = Math.max(k.prima, k.ora, 1);
  const etW = etichette ? 40 : 34;
  const valW = 46;
  const barW = w - etW - valW - 8;
  const righe: [string, number, RGB][] = [
    [etichette?.[0] ?? meseBreve(k.mesePrima), k.prima, rgb(0.78, 0.76, 0.72)],
    [etichette?.[1] ?? meseBreve(k.meseOra), k.ora, ROSSO],
  ];
  righe.forEach(([et, v, col], i) => {
    const t = top + i * (alto + 6);
    testo(p, et, x, t + 1, c.f.n, 6.8, GRIGIO);
    p.drawRectangle({ x: x + etW, y: H - t - alto - 1, width: barW, height: alto, color: rgb(0.94, 0.92, 0.88) });
    p.drawRectangle({ x: x + etW, y: H - t - alto - 1, width: Math.max(1.5, (barW * v) / max), height: alto, color: col });
    testo(p, testoNumero(v, v % 1 ? 2 : 0), x + w, t + 1, c.f.b, 6.8, NERO, "dx");
  });
}

function variazione(k: Confronto): { testo: string; colore: RGB } | null {
  if (!k.prima) return null;
  const pct = ((k.ora - k.prima) / k.prima) * 100;
  if (Math.abs(pct) < 0.1) return { testo: `stabile rispetto a ${meseBreve(k.mesePrima)}`, colore: GRIGIO };
  return {
    testo: `${pct > 0 ? "+" : "-"}${testoNumero(Math.abs(pct), 1)}% rispetto a ${meseBreve(k.mesePrima)}`,
    colore: pct > 0 ? VERDE_SCURO : ROSSO,
  };
}

/** Un riquadro con un numero: nome, valore grande, spiegazione e, se c'è
 *  il mese prima, le barre del confronto. Si adatta all'altezza data. */
function cartaMetrica(c: Ctx, p: PDFPage, m: MetricaReport, x: number, top: number, w: number, h: number, k?: Confronto) {
  riquadro(p, x, top, w, h);
  const grande = h >= 120;
  const enorme = h >= 175;
  testoAdatta(p, m.nome, x + 14, top + 14, c.f.n, enorme ? 13 : grande ? 11.5 : 10.5, w - 130);
  testoAdatta(p, m.valore || "-", x + w - 14, top + 10, c.f.b, enorme ? 32 : grande ? 26 : 21, 130, NERO, "dx");
  let y = top + (enorme ? 54 : grande ? 44 : 36);
  if (m.descrizione) {
    const size = enorme ? 8.6 : grande ? 7.4 : 6.8;
    const righe = aCapo(m.descrizione, c.f, size, w - 28).slice(0, enorme ? 4 : 3);
    righe.forEach((r, i) => scriviRiga(p, r, x + 14, y + i * (size + 2.6), c.f, size, GRIGIO));
    y += righe.length * (size + 2.6) + 6;
  }
  if (k && h - (y - top) >= 42) {
    const v = variazione(k);
    if (v) testo(p, v.testo, x + 12, top + h - 44, c.f.b, 7.4, v.colore);
    barre(c, p, k, x + 12, top + h - 30, w - 24);
  } else if (k) {
    const v = variazione(k);
    if (v) testo(p, v.testo, x + 12, top + h - 14, c.f.b, 7, v.colore);
  }
}

const haValori = (ch: CanaleReport) =>
  !!ch.inEvidenza?.valore.trim() || ch.metriche.some((m) => m.valore.trim()) || !!ch.newsletter?.length;

/** La pagina di un canale (Instagram, LinkedIn, GBP, Brevo, campagna…):
 *  i riquadri si allargano fino a riempire la pagina. */
function paginaCanale(c: Ctx, ch: CanaleReport) {
  if (!haValori(ch)) return;
  const p = c.doc.addPage([W, H]);
  testata(c, p);
  // «REPORT SOCIAL META» → «REPORT» / «SOCIAL META», come nei report Canva
  const nere = /^REPORT\s+/i.test(ch.titolo) ? ["REPORT", ch.titolo.replace(/^REPORT\s+/i, "")] : [ch.titolo];
  let y = titolo(c, p, nere, ch.sottotitolo, 125);
  // il riquadro in evidenza (follower) in alto a destra
  if (ch.inEvidenza?.valore.trim()) {
    const bw = 160, x = W - MX - bw, top = 116;
    riquadro(p, x, top, bw, 128);
    icona(c, p, ch.tipo, x + bw / 2, top - 2, 19);
    testo(p, ch.inEvidenza.nome, x + bw / 2, top + 26, c.f.n, 10.5, NERO, "centro");
    aCapo(ch.inEvidenza.descrizione ?? "", c.f, 6.3, bw - 24)
      .slice(0, 2)
      .forEach((r, i) => {
        const w = r.reduce((t, z) => t + larg(z.testo, z.grassetto ? c.f.b : c.f.n, 6.3), 0);
        scriviRiga(p, r, x + bw / 2 - w / 2, top + 41 + i * 8, c.f, 6.3, GRIGIO);
      });
    testoAdatta(p, ch.inEvidenza.valore, x + bw / 2, top + 62, c.f.b, 26, bw - 20, NERO, "centro");
    const k = confrontoDi(c, ch, ch.inEvidenza.id, true);
    const diff = k ? k.ora - k.prima : 0;
    testo(
      p,
      k && diff ? `${diff > 0 ? "+" : "-"}${testoNumero(Math.abs(diff))} rispetto a ${meseBreve(k.mesePrima)}` : "Totale",
      x + bw / 2, top + 96, k && diff ? c.f.b : c.f.n, 7, k && diff ? (diff > 0 ? VERDE_SCURO : ROSSO) : GRIGIO, "centro",
    );
  } else {
    icona(c, p, ch.tipo, W - MX - 25, 140, 20);
  }
  y = Math.max(y + 18, ch.inEvidenza?.valore.trim() ? 262 : y + 18);
  const etichetta = "Periodo: ";
  testo(p, etichetta, MX, y, c.f.n, 11.5);
  testo(p, ch.periodo, MX + larg(etichetta, c.f.n, 11.5), y, c.f.b, 11.5);
  y += 28;

  // la griglia dei numeri, due per riga (il dispari in fondo prende tutta la riga)
  const gap = 12;
  const pieno = W - 2 * MX;
  const cw = (pieno - gap) / 2;
  const visibili = ch.metriche.filter((m) => m.valore.trim());
  const demo = !!(ch.uomini?.trim() || ch.donne?.trim());
  const altDemo = demo ? 96 : 0;
  const righe = Math.ceil(visibili.length / 2);
  const spazio = FONDO - y - altDemo - (demo ? gap : 0);
  const chh = righe ? Math.max(92, Math.min(235, (spazio - gap * (righe - 1)) / righe)) : 0;
  visibili.forEach((m, i) => {
    const row = Math.floor(i / 2);
    const col = i % 2;
    const ultimoDispari = i === visibili.length - 1 && visibili.length % 2 === 1;
    const x = MX + (ultimoDispari ? 0 : col * (cw + gap));
    cartaMetrica(c, p, m, x, y + row * (chh + gap), ultimoDispari ? pieno : cw, chh, confrontoDi(c, ch, m.id));
  });
  y += righe * (chh + gap);

  // la demografia, con le barre uomini/donne
  if (demo) {
    riquadro(p, MX, y, pieno, altDemo);
    testo(p, "Demografia del pubblico", MX + 12, y + 12, c.f.n, 11);
    aCapo(
      "I dati demografici aggregati si basano sulle informazioni relative a età e genere che gli utenti forniscono nei propri profili Facebook e Instagram.",
      c.f, 7, 200,
    ).forEach((r, i) => scriviRiga(p, r, MX + 12, y + 30 + i * 9.5, c.f, 7));
    const u = numeroDi(ch.uomini) ?? 0;
    const dn = numeroDi(ch.donne) ?? 0;
    const bx = MX + 250, bw = pieno - 262;
    ([["Uomini", ch.uomini, u, ROSSO], ["Donne", ch.donne, dn, rgb(0.55, 0.55, 0.55)]] as const).forEach(([et, v, n, col], i) => {
      const t = y + 18 + i * 34;
      testo(p, et, bx, t, c.f.n, 8.5, GRIGIO);
      testo(p, v || "-", bx + bw, t - 2, c.f.b, 14, NERO, "dx");
      p.drawRectangle({ x: bx, y: H - t - 22, width: bw, height: 8, color: rgb(0.94, 0.92, 0.88) });
      p.drawRectangle({ x: bx, y: H - t - 22, width: Math.max(1.5, (bw * Math.min(n, 100)) / 100), height: 8, color: col });
    });
  }
  if (ch.newsletter?.length) paginaNewsletter(c, ch);
}

/** Le singole newsletter: tre per pagina, una newsletter non si spezza mai. */
function paginaNewsletter(c: Ctx, ch: CanaleReport) {
  const elenco = ch.newsletter ?? [];
  const pagine = Math.ceil(elenco.length / 3);
  const per = Math.max(1, Math.ceil(elenco.length / Math.max(pagine, 1)));
  for (let i = 0; i < elenco.length; i += per) {
    const p = c.doc.addPage([W, H]);
    testata(c, p);
    const y = titolo(c, p, ["REPORT NEWSLETTER"], ch.sottotitolo, 125) + 24;
    const gruppo = elenco.slice(i, i + per);
    const gap = 12;
    const cw = (W - 2 * MX - gap * (Math.max(per, 2) - 1)) / Math.max(per, 2);
    const maxMetriche = Math.max(...gruppo.map((n) => n.metriche.filter((m) => m.valore.trim()).length), 1);
    const hh = Math.max(64, Math.min(96, (FONDO - y - 24 - 8 * (maxMetriche - 1)) / maxMetriche));
    gruppo.forEach((n, k) => {
      const x = MX + k * (cw + gap);
      testoAdatta(p, n.nome, x + 4, y, c.f.b, 12, cw - 8);
      n.metriche
        .filter((m) => m.valore.trim())
        .forEach((m, j) => {
          const top = y + 22 + j * (hh + 8);
          riquadro(p, x, top, cw, hh);
          testoAdatta(p, m.nome, x + 10, top + 10, c.f.n, 9.5, cw - 20);
          testoAdatta(p, m.valore, x + 10, top + 26, c.f.b, 20, cw - 20);
          if (m.descrizione)
            aCapo(m.descrizione, c.f, 6.3, cw - 20)
              .slice(0, 3)
              .forEach((r, z) => scriviRiga(p, r, x + 10, top + 52 + z * 8, c.f, 6.3));
        });
    });
  }
}

/** RISULTATI E IMPATTI: un riquadro per canale social + il trend verde,
 *  grandi abbastanza da riempire la pagina. */
function risultati(c: Ctx) {
  const canali = canaliRisultati(c.report.dati).filter(haValori).slice(0, 4);
  if (!canali.length) return;
  const p = c.doc.addPage([W, H]);
  testata(c, p);
  let y = titolo(c, p, ["REPORT", "RISULTATI E IMPATTI"], undefined, 125);
  y += 6;
  const etichetta = "Periodo: ";
  testo(p, etichetta, MX, y, c.f.n, 11.5);
  testo(p, meseReport(c.report.mese), MX + larg(etichetta, c.f.n, 11.5), y, c.f.b, 11.5);
  y += 50;
  const n = canali.length;
  const gap = 14;
  const cw = (W - 2 * MX - gap * (n - 1)) / n;
  const trendDi = (ch: CanaleReport) =>
    (c.report.dati.trend.find((t) => t.canaleId === ch.id)?.righe ?? []).filter((r) => r.trim());
  const maxRighe = Math.max(0, ...canali.map((ch) => trendDi(ch).length));
  const altTrend = maxRighe ? 84 + maxRighe * 15 : 0;
  const altCarta = Math.max(250, Math.min(450, FONDO - y - (altTrend ? altTrend + 18 : 0)));
  canali.forEach((ch, i) => {
    const x = MX + i * (cw + gap);
    const voci = [ch.inEvidenza, ...ch.metriche.filter((m) => m.id !== "nuovi")]
      .filter((m): m is MetricaReport => !!m && !!m.valore.trim())
      .slice(0, 3);
    riquadro(p, x, y, cw, altCarta);
    icona(c, p, ch.tipo, x + cw / 2, y - 2, 20);
    const passo = (altCarta - 40) / Math.max(voci.length, 1);
    voci.forEach((m, k) => {
      const top = y + 34 + k * passo;
      testoAdatta(p, m.nome.replace(" con i contenuti", ""), x + cw / 2, top, c.f.n, 11, cw - 14, NERO, "centro");
      testoAdatta(p, m.valore, x + cw / 2, top + 16, c.f.b, n > 3 ? 20 : 25, cw - 14, NERO, "centro");
      const conf = confrontoDi(c, ch, m.id, m === ch.inEvidenza);
      const v = conf && variazione(conf);
      testoAdatta(p, v ? v.testo : "Totale", x + cw / 2, top + (n > 3 ? 40 : 46), v ? c.f.b : c.f.n, 6.8, cw - 12, v ? v.colore : GRIGIO, "centro");
    });
    // il riquadro verde
    const righe = trendDi(ch);
    if (righe.length) {
      const top = y + altCarta + 18;
      const tr = c.report.dati.trend.find((t) => t.canaleId === ch.id);
      riquadro(p, x, top, cw, altTrend, VERDE, null);
      p.drawSvgPath("M 0 0 L 8 -7 L 13 -2 L 22 -11 M 17 -11 L 22 -11 L 22 -6", {
        x: x + 12, y: H - top - 24, borderColor: NERO, borderWidth: 2,
      });
      testoAdatta(p, tr?.titolo || "Trend in crescita", x + 40, top + 13, c.f.b, 13, cw - 48);
      const intro = aCapo(introTrend(ch), c.f, 8.2, cw - 24).slice(0, 2);
      intro.forEach((r, z) => scriviRiga(p, r, x + 12, top + 40 + z * 10, c.f, 8.2, NERO));
      righe.forEach((r, z) => testoAdatta(p, r, x + 12, top + 44 + intro.length * 10 + z * 14, c.f.b, 9.2, cw - 24));
    }
  });
}

/** LA CRESCITA DA QUANDO SIAMO INSIEME + SIMULAZIONE (28/11/2026): pagina
 *  facoltativa prima dei consigli. In alto i numeri del primo mese contro
 *  quelli di oggi, sotto la simulazione con la proposta del consiglio. Se
 *  la simulazione non ci sta intera, va sulla pagina dopo (mai spezzata). */
function paginaCrescita(c: Ctx) {
  const k = c.report.dati.crescita;
  if (!k) return;
  const righe = k.righe.filter((r) => r.da.trim() && r.a.trim());
  const sim = k.sim.filter((r) => r.oggi.trim() && previstoSim(r));
  if (!righe.length && !sim.length) return;
  let p = c.doc.addPage([W, H]);
  testata(c, p);
  let y = titolo(c, p, ["LA TUA CRESCITA"], "DA QUANDO SIAMO INSIEME", 120) + 12;
  const pieno = W - 2 * MX;
  if (k.intro?.trim()) {
    const ri = aCapo(k.intro, c.f, 10, pieno);
    ri.forEach((r, i) => scriviRiga(p, r, MX, y + i * 14, c.f, 10, NERO));
    y += ri.length * 14 + 12;
  }

  // l'altezza della simulazione, per sapere se ci sta sotto
  const lt = pieno - 28;
  const simTesto = k.simTesto?.trim() ? aCapo(k.simTesto, c.f, 8.8, lt) : [];
  const altSim = sim.length ? 54 + simTesto.length * 12.5 + sim.length * 52 + 26 : 0;

  // LA CRESCITA: riquadri due per riga
  if (righe.length) {
    const gap = 12;
    const cw = (pieno - gap) / 2;
    const nRighe = Math.ceil(righe.length / 2);
    const spazio = FONDO - y - (altSim && altSim + 24 <= FONDO - y - nRighe * 96 ? altSim + 24 : 0);
    const ch = Math.max(92, Math.min(150, (spazio - gap * (nRighe - 1)) / nRighe));
    righe.forEach((r, i) => {
      const x = MX + (i % 2) * (cw + gap);
      const top = y + Math.floor(i / 2) * (ch + gap);
      riquadro(p, x, top, cw, ch);
      icona(c, p, r.tipo, x + 22, top + 22, 11);
      testoAdatta(p, r.nome, x + 40, top + 15, c.f.n, 10, cw - 130);
      const pct = pctCrescita(r.da, r.a);
      if (pct != null)
        testoAdatta(
          p,
          `${pct >= 0 ? "+" : "-"}${testoNumero(Math.abs(pct), 1)}%`,
          x + cw - 12, top + 10, c.f.b, ch >= 120 ? 26 : 22, 110, pct >= 0 ? VERDE_SCURO : ROSSO, "dx",
        );
      const da = r.meseDa ? `da ${r.da} (${meseReport(r.meseDa).toLowerCase()})` : `da ${r.da}`;
      testoAdatta(p, `${da} a ${r.a} oggi`, x + 12, top + 44, c.f.n, 8.5, cw - 24, GRIGIO);
      const vDa = numeroDi(r.da), vA = numeroDi(r.a);
      // in mezzo la differenza in numeri: «+80 follower in più»
      if (vDa != null && vA != null && vA !== vDa && ch >= 110) {
        const cosa = (r.nome.split("·").pop() ?? "").trim().toLowerCase();
        const diff = vA - vDa;
        testoAdatta(
          p,
          `${diff > 0 ? "+" : "-"}${testoNumero(Math.abs(diff), diff % 1 ? 2 : 0)} ${cosa} ${diff > 0 ? "in più" : "in meno"}`,
          x + 12, top + 62, c.f.b, 13, cw - 24, NERO,
        );
      }
      if (vDa != null && vA != null)
        barre(
          c, p,
          { prima: vDa, ora: vA, mesePrima: r.meseDa ?? c.report.mese, meseOra: c.report.mese },
          x + 12, top + ch - 34, cw - 24,
          [r.meseDa ? meseBreve(r.meseDa) : "Inizio", "Oggi"], 8,
        );
    });
    y += nRighe * (ch + gap) + 12;
  }

  // LA SIMULAZIONE: intera, qui o sulla pagina dopo
  if (sim.length) {
    if (y + altSim > FONDO) {
      p = c.doc.addPage([W, H]);
      testata(c, p);
      y = titolo(c, p, ["LA TUA CRESCITA"], "SIMULAZIONE", 120) + 12;
    }
    riquadro(p, MX, y, pieno, altSim, rgb(0.996, 0.95, 0.94), rgb(0.95, 0.8, 0.78));
    let yy = y + 16;
    testoAdatta(p, (k.simTitolo || "Simulazione").toUpperCase(), MX + 14, yy, c.f.b, 12.5, lt, ROSSO);
    yy += 24;
    simTesto.forEach((r) => {
      scriviRiga(p, r, MX + 14, yy, c.f, 8.8);
      yy += 12.5;
    });
    yy += 8;
    for (const r of sim) {
      const o = numeroDi(r.oggi) ?? 0;
      const prev = numeroDi(previstoSim(r)) ?? 0;
      testoAdatta(p, r.nome, MX + 14, yy, c.f.b, 10, lt - 170);
      const pct = numeroDi(r.pct) ?? 0;
      testoAdatta(
        p,
        `da ${r.oggi} a ${previstoSim(r)} (+${testoNumero(pct, 1)}% ${k.simOrizzonte ?? ""})`.replace(" )", ")"),
        MX + pieno - 14, yy, c.f.b, 9.5, 260, VERDE_SCURO, "dx",
      );
      barre(c, p, { prima: o, ora: prev, mesePrima: c.report.mese, meseOra: c.report.mese }, MX + 14, yy + 16, lt, ["Oggi", "Stima"], 8);
      yy += 52;
    }
    testo(
      p,
      "Stima indicativa: i risultati dipendono dal mercato e dalle scelte condivise insieme.",
      MX + 14, y + altSim - 18, c.f.n, 7.2, GRIGIO,
    );
  }
}


/** CONSIGLI DEGLI ESPERTI + INSIDE SCALAWEB: se insieme non ci stanno,
 *  Inside Scalaweb va intero sulla pagina dopo (mai spezzato). */
function consigli(c: Ctx, inside: PDFImage[]) {
  let p = c.doc.addPage([W, H]);
  testata(c, p);
  let y = titolo(c, p, ["CONSIGLI DEGLI ESPERTI"], undefined, 118) + 10;
  const k = c.report.dati.consiglio;
  const lt = W - 2 * MX - 28;
  if (k && (k.testo.trim() || k.titolo.trim())) {
    const size = 9;
    const passo = size * 1.45;
    const righe = righeDi(k.testo, c.f, size, lt);
    const ev = (k.evidenza ?? "").trim();
    const ch = (k.chiusura ?? "").trim();
    const altTesto = righe.reduce((t, r) => t + (r ? passo : passo * 0.6), 0);
    const h = 26 + (k.titolo ? 22 : 0) + altTesto + (ev ? 28 : 0) + (ch ? 20 : 0) + 6;
    riquadro(p, MX, y, W - 2 * MX, h);
    let yy = y + 16;
    if (k.titolo) {
      testoAdatta(p, k.titolo, MX + 14, yy, c.f.b, 12, lt, ROSSO);
      yy += 22;
    }
    for (const r of righe) {
      if (r) scriviRiga(p, r, MX + 14, yy, c.f, size);
      yy += r ? passo : passo * 0.6;
    }
    if (ev) {
      yy += 8;
      testoAdatta(p, ev, MX + 14, yy, c.f.b, 12, lt, ROSSO);
      yy += 20;
    }
    if (ch) {
      yy += 4;
      testoAdatta(p, ch, MX + 14, yy, c.f.n, 9, lt, NERO);
    }
    y += h + 28;
  }
  // INSIDE SCALAWEB: 34 di titolo + il riquadro
  const hBox = 330;
  if (y + 34 + hBox > FONDO) {
    p = c.doc.addPage([W, H]);
    testata(c, p);
    y = 118;
  }
  testo(p, "INSIDE SCALAWEB", MX, y, c.f.b, 23);
  y += 34;
  riquadro(p, MX, y, W - 2 * MX, hBox);
  const intro =
    "Il nostro obiettivo non è soltanto gestire i contenuti, ma essere un partner stabile, riconoscibile e orientato alla crescita del brand.";
  const ri = aCapo(intro, c.f, 9, lt);
  ri.forEach((r, i) => scriviRiga(p, r, MX + 14, y + 16 + i * 13, c.f, 9));
  const iw = (W - 2 * MX - 28 - 2 * 14) / 3;
  const iTop = y + 24 + ri.length * 13;
  inside.forEach((im, i) => {
    const ih = Math.min(205, (iw * im.height) / im.width);
    const x = MX + 14 + i * (iw + 14);
    p.drawRectangle({ x: x - 1, y: H - iTop - ih - 1, width: iw + 2, height: ih + 2, color: BIANCO, borderColor: BORDO, borderWidth: 0.6 });
    p.drawImage(im, { x, y: H - iTop - ih, width: iw, height: ih });
  });
  const fine =
    "Sulle nostre pagine social puoi restare sempre aggiornato sul nostro approccio e sulle nuove opportunità digitali.";
  const rf = aCapo(fine, c.f, 9, lt);
  rf.forEach((r, i) => scriviRiga(p, r, MX + 14, y + hBox - 46 + i * 13, c.f, 9));
  testo(p, "@scalaweb_official", W / 2, y + hBox - 18, c.f.b, 9, NERO, "centro");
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
  opz: { bozza?: boolean; prima?: ReportMensile } = {},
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
  const c: Ctx = { doc, f, logo, report, prima: opz.prima };

  await copertina(c, foto, logoChiaro);
  attivita(c);
  const canali = report.dati.canali.filter((ch) => ch.incluso);
  const social = canali.filter((ch) => ["instagram", "facebook", "linkedin", "tiktok"].includes(ch.tipo));
  const altri = canali.filter((ch) => !["instagram", "facebook", "linkedin", "tiktok"].includes(ch.tipo));
  for (const ch of social) paginaCanale(c, ch);
  risultati(c);
  for (const ch of altri) paginaCanale(c, ch);
  if (report.dati.crescita?.incluso) paginaCrescita(c);
  consigli(c, inside);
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
