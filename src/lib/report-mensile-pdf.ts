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

/** Va a capo rispettando i grassetti («**così**»). */
function aCapo(paragrafo: string, f: Font, size: number, max: number): Riga[] {
  const righe: Riga[] = [];
  let riga: Riga = [];
  let w = 0;
  const parole: Pezzo[] = [];
  for (const pz of pezziGrassetto(paragrafo)) {
    const font = pz.grassetto ? f.b : f.n;
    pulisci(pz.testo, font)
      .split(/(\s+)/)
      .filter((x) => x !== "")
      .forEach((x) => parole.push({ testo: x, grassetto: pz.grassetto }));
  }
  for (const par of parole) {
    const font = par.grassetto ? f.b : f.n;
    const pw = larg(par.testo, font, size);
    if (/^\s+$/.test(par.testo)) {
      if (riga.length) {
        riga.push({ testo: " ", grassetto: par.grassetto });
        w += larg(" ", font, size);
      }
      continue;
    }
    // la punteggiatura attaccata alla parola prima (es. dopo un grassetto)
    // non va mai a capo da sola
    const attaccata = riga.length > 0 && riga[riga.length - 1].testo !== " " && /^[.,;:!?)»"']+$/.test(par.testo);
    if (w + pw > max && riga.length && !attaccata) {
      while (riga.length && riga[riga.length - 1].testo === " ") riga.pop();
      righe.push(riga);
      riga = [];
      w = 0;
    }
    riga.push(par);
    w += pw;
  }
  while (riga.length && riga[riga.length - 1].testo === " ") riga.pop();
  if (riga.length) righe.push(riga);
  return righe;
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

/** ATTIVITÀ: riquadro crema con ogni attività; va a pagina nuova se serve. */
function attivita(c: Ctx) {
  const d = c.report.dati;
  const voci = d.attivita.filter((a) => a.testo.trim() || !a.altro);
  if (!voci.length && !d.introduzione) return;
  const size = 8.2;
  const passo = size * 1.42;
  const largTesto = W - 2 * MX - 36;
  type Blocco = { titolo?: string; righe: (Riga | null)[] };
  const blocchi: Blocco[] = [];
  if (d.introduzione?.trim()) blocchi.push({ righe: righeDi(d.introduzione, c.f, size, largTesto) });
  for (const a of voci) blocchi.push({ titolo: a.titolo, righe: righeDi(a.testo, c.f, size, largTesto) });

  let p: PDFPage | null = null;
  let y = 0;
  let inizioRiquadro = 0;
  const fondo = H - 70;
  const chiudi = () => {
    if (!p) return;
    // il riquadro si disegna sotto al testo: lo si ridisegna a parte
    const altezza = y - inizioRiquadro + 14;
    riquadriDaDisegnare.push({ p, top: inizioRiquadro, h: altezza });
  };
  const riquadriDaDisegnare: { p: PDFPage; top: number; h: number }[] = [];
  const testiDaScrivere: { p: PDFPage; run: () => void }[] = [];
  const nuova = () => {
    chiudi();
    p = c.doc.addPage([W, H]);
    testata(c, p);
    const t = titolo(c, p, ["ATTIVITÀ"]);
    inizioRiquadro = t + 14;
    y = inizioRiquadro + 18;
  };
  nuova();
  for (const b of blocchi) {
    const alt = (b.titolo ? 20 : 0) + b.righe.length * passo + 12;
    if (y + Math.min(alt, 80) > fondo) nuova();
    if (b.titolo) {
      const pp = p!, yy = y, tt = b.titolo;
      testiDaScrivere.push({ p: pp, run: () => testo(pp, tt.toUpperCase(), MX + 18, yy, c.f.b, 8.6) });
      y += 20;
    }
    for (const r of b.righe) {
      if (y + passo > fondo) {
        nuova();
      }
      if (r) {
        const pp = p!, yy = y, rr = r;
        testiDaScrivere.push({ p: pp, run: () => scriviRiga(pp, rr, MX + 18, yy, c.f, size) });
      }
      y += r ? passo : passo * 0.7;
    }
    y += 12;
  }
  chiudi();
  for (const q of riquadriDaDisegnare) riquadro(q.p, MX, q.top, W - 2 * MX, q.h);
  for (const t of testiDaScrivere) t.run();
}

/** Un riquadro con un numero: nome, valore grande, spiegazione. */
function cartaMetrica(c: Ctx, p: PDFPage, m: MetricaReport, x: number, top: number, w: number, h: number) {
  riquadro(p, x, top, w, h);
  testoAdatta(p, m.nome, x + 10, top + 10, c.f.n, 10, w - 90);
  testoAdatta(p, m.valore || "-", x + w - 10, top + 8, c.f.b, 20, 90, NERO, "dx");
  if (m.descrizione) {
    const righe = aCapo(m.descrizione, c.f, 6.3, w - 20).slice(0, 4);
    righe.forEach((r, i) => scriviRiga(p, r, x + 10, top + 32 + i * 8.5, c.f, 6.3, GRIGIO));
  }
}

/** La pagina di un canale (Instagram, LinkedIn, GBP, Brevo, campagna…). */
function paginaCanale(c: Ctx, ch: CanaleReport) {
  const p = c.doc.addPage([W, H]);
  testata(c, p);
  // «REPORT SOCIAL META» → «REPORT» / «SOCIAL META», come nei report Canva
  const nere = /^REPORT\s+/i.test(ch.titolo) ? ["REPORT", ch.titolo.replace(/^REPORT\s+/i, "")] : [ch.titolo];
  let y = titolo(c, p, nere, ch.sottotitolo, 125);
  // il riquadro in evidenza (follower) in alto a destra
  if (ch.inEvidenza) {
    const x = W - MX - 150, top = 118;
    riquadro(p, x, top, 150, 118);
    icona(c, p, ch.tipo, x + 75, top - 2, 19);
    testo(p, ch.inEvidenza.nome, x + 75, top + 26, c.f.n, 10, NERO, "centro");
    aCapo(ch.inEvidenza.descrizione ?? "", c.f, 6, 120)
      .slice(0, 2)
      .forEach((r, i) => {
        const w = r.reduce((t, z) => t + larg(z.testo, z.grassetto ? c.f.b : c.f.n, 6), 0);
        scriviRiga(p, r, x + 75 - w / 2, top + 41 + i * 7.5, c.f, 6, GRIGIO);
      });
    testoAdatta(p, ch.inEvidenza.valore || "-", x + 75, top + 62, c.f.b, 22, 130, NERO, "centro");
    testo(p, "Totale", x + 75, top + 90, c.f.n, 6.5, GRIGIO, "centro");
  } else {
    icona(c, p, ch.tipo, W - MX - 25, 140, 20);
  }
  y = Math.max(y + 18, ch.inEvidenza ? 252 : y + 18);
  // «Periodo: Settembre 2026»
  const etichetta = "Periodo: ";
  testo(p, etichetta, MX, y, c.f.n, 11);
  testo(p, ch.periodo, MX + larg(etichetta, c.f.n, 11), y, c.f.b, 11);
  y += 26;
  // la griglia dei numeri, due per riga
  const gap = 12;
  const cw = (W - 2 * MX - gap) / 2;
  const chh = 92;
  const visibili = ch.metriche.filter((m) => m.valore.trim());
  visibili.forEach((m, i) => {
    const col = i % 2;
    const row = Math.floor(i / 2);
    cartaMetrica(c, p, m, MX + col * (cw + gap), y + row * (chh + gap), cw, chh);
  });
  y += Math.ceil(visibili.length / 2) * (chh + gap);
  // demografia
  if (ch.uomini?.trim() || ch.donne?.trim()) {
    riquadro(p, MX, y, W - 2 * MX, 70);
    testo(p, "Demografia del pubblico", MX + 12, y + 10, c.f.n, 10);
    aCapo(
      "I dati demografici aggregati si basano sulle informazioni relative a età e genere che gli utenti forniscono nei propri profili Facebook e Instagram.",
      c.f, 6.3, 200,
    ).forEach((r, i) => scriviRiga(p, r, MX + 12, y + 26 + i * 8.5, c.f, 6.3));
    testo(p, `${ch.uomini || "-"}`, MX + 260, y + 20, c.f.b, 18);
    testo(p, "Uomini", MX + 260, y + 44, c.f.n, 8, GRIGIO);
    testo(p, `${ch.donne || "-"}`, MX + 370, y + 20, c.f.b, 18);
    testo(p, "Donne", MX + 370, y + 44, c.f.n, 8, GRIGIO);
    y += 82;
  }
  // Brevo: le newsletter, tre per riga, su pagine nuove se servono
  if (ch.newsletter?.length) paginaNewsletter(c, ch);
}

function paginaNewsletter(c: Ctx, ch: CanaleReport) {
  const per = 3;
  const elenco = ch.newsletter ?? [];
  for (let i = 0; i < elenco.length; i += per) {
    const p = c.doc.addPage([W, H]);
    testata(c, p);
    const y = titolo(c, p, [ch.titolo], ch.sottotitolo, 125) + 22;
    const gruppo = elenco.slice(i, i + per);
    const gap = 12;
    const cw = (W - 2 * MX - gap * (per - 1)) / per;
    gruppo.forEach((n, k) => {
      const x = MX + k * (cw + gap);
      testoAdatta(p, n.nome, x + 4, y, c.f.b, 11, cw - 8);
      n.metriche.forEach((m, j) => {
        const top = y + 20 + j * 72;
        riquadro(p, x, top, cw, 64);
        testoAdatta(p, m.nome, x + 8, top + 8, c.f.n, 9, cw - 16);
        testoAdatta(p, m.valore || "-", x + 8, top + 24, c.f.b, 17, cw - 16);
        if (m.descrizione)
          aCapo(m.descrizione, c.f, 5.8, cw - 16)
            .slice(0, 2)
            .forEach((r, z) => scriviRiga(p, r, x + 8, top + 46 + z * 7, c.f, 5.8));
      });
    });
  }
}

/** RISULTATI E IMPATTI: un riquadro per canale social + il trend verde. */
function risultati(c: Ctx) {
  const canali = canaliRisultati(c.report.dati).slice(0, 4);
  if (!canali.length) return;
  const p = c.doc.addPage([W, H]);
  testata(c, p);
  let y = titolo(c, p, ["REPORT", "RISULTATI E IMPATTI"], undefined, 125);
  y += 6;
  const etichetta = "Periodo: ";
  testo(p, etichetta, MX, y, c.f.n, 11);
  testo(p, meseReport(c.report.mese), MX + larg(etichetta, c.f.n, 11), y, c.f.b, 11);
  y += 46;
  const n = canali.length;
  const gap = 14;
  const cw = (W - 2 * MX - gap * (n - 1)) / n;
  canali.forEach((ch, i) => {
    const x = MX + i * (cw + gap);
    const voci = [ch.inEvidenza, ...ch.metriche.filter((m) => m.id !== "nuovi")].filter(
      (m): m is MetricaReport => !!m && !!m.valore.trim(),
    ).slice(0, 3);
    riquadro(p, x, y, cw, 210);
    icona(c, p, ch.tipo, x + cw / 2, y - 2, 19);
    voci.forEach((m, k) => {
      const top = y + 30 + k * 60;
      testoAdatta(p, m.nome.replace(" con i contenuti", ""), x + cw / 2, top, c.f.n, 10, cw - 12, NERO, "centro");
      testoAdatta(p, m.valore, x + cw / 2, top + 14, c.f.b, 19, cw - 12, NERO, "centro");
      testo(p, "Totale", x + cw / 2, top + 37, c.f.n, 6, GRIGIO, "centro");
    });
    // il riquadro verde
    const tr = c.report.dati.trend.find((t) => t.canaleId === ch.id);
    const righe = (tr?.righe ?? []).filter((r) => r.trim());
    if (righe.length) {
      const top = y + 226;
      const h = 58 + righe.length * 11;
      riquadro(p, x, top, cw, h, VERDE, null);
      // la freccia del trend
      p.drawSvgPath("M 0 0 L 8 -7 L 13 -2 L 22 -11 M 17 -11 L 22 -11 L 22 -6", {
        x: x + 12, y: H - top - 22, borderColor: NERO, borderWidth: 2,
      });
      testoAdatta(p, tr?.titolo || "Trend in crescita", x + 40, top + 12, c.f.b, 12, cw - 48);
      aCapo(introTrend(ch), c.f, 7.5, cw - 24)
        .slice(0, 2)
        .forEach((r, z) => scriviRiga(p, r, x + 12, top + 36 + z * 9, c.f, 7.5, NERO));
      righe.forEach((r, z) => testoAdatta(p, r, x + 12, top + 50 + z * 11, c.f.b, 8, cw - 24));
    }
  });
}

/** CONSIGLI DEGLI ESPERTI + INSIDE SCALAWEB. */
function consigli(c: Ctx, inside: PDFImage[]) {
  const p = c.doc.addPage([W, H]);
  testata(c, p);
  let y = titolo(c, p, ["CONSIGLI DEGLI ESPERTI"], undefined, 118) + 10;
  const k = c.report.dati.consiglio;
  if (k && (k.testo.trim() || k.titolo.trim())) {
    const lt = W - 2 * MX - 28;
    const righe = righeDi(k.testo, c.f, 7.8, lt);
    const ev = (k.evidenza ?? "").trim();
    const ch = (k.chiusura ?? "").trim();
    const h = 22 + (k.titolo ? 18 : 0) + righe.length * 11 + (ev ? 22 : 0) + (ch ? 16 : 0) + 6;
    riquadro(p, MX, y, W - 2 * MX, h);
    let yy = y + 14;
    if (k.titolo) {
      testoAdatta(p, k.titolo, MX + 14, yy, c.f.b, 10, lt, ROSSO);
      yy += 18;
    }
    for (const r of righe) {
      if (r) scriviRiga(p, r, MX + 14, yy, c.f, 7.8);
      yy += r ? 11 : 6;
    }
    if (ev) {
      yy += 6;
      testoAdatta(p, ev, MX + 14, yy, c.f.b, 10, lt, ROSSO);
      yy += 16;
    }
    if (ch) {
      yy += 2;
      testoAdatta(p, ch, MX + 14, yy, c.f.n, 7.8, lt, NERO);
    }
    y += h + 26;
  }
  // INSIDE SCALAWEB
  testo(p, "INSIDE SCALAWEB", MX, y, c.f.b, 23);
  y += 34;
  const hBox = 300;
  riquadro(p, MX, y, W - 2 * MX, hBox);
  const intro =
    "Il nostro obiettivo non è soltanto gestire i contenuti, ma essere un partner stabile, riconoscibile e orientato alla crescita del brand.";
  aCapo(intro, c.f, 7.8, W - 2 * MX - 28).forEach((r, i) => scriviRiga(p, r, MX + 14, y + 14 + i * 10.5, c.f, 7.8));
  const iw = (W - 2 * MX - 28 - 2 * 14) / 3;
  inside.forEach((im, i) => {
    const ih = Math.min(190, (iw * im.height) / im.width);
    const x = MX + 14 + i * (iw + 14);
    p.drawRectangle({ x: x - 1, y: H - (y + 44) - ih - 1, width: iw + 2, height: ih + 2, color: BIANCO, borderColor: BORDO, borderWidth: 0.6 });
    p.drawImage(im, { x, y: H - (y + 44) - ih, width: iw, height: ih });
  });
  const fine =
    "Sulle nostre pagine social puoi restare sempre aggiornato sul nostro approccio e sulle nuove opportunità digitali.";
  aCapo(fine, c.f, 7.8, W - 2 * MX - 28).forEach((r, i) => scriviRiga(p, r, MX + 14, y + 248 + i * 10.5, c.f, 7.8));
  testo(p, "@scalaweb_official", W / 2, y + 276, c.f.b, 8, NERO, "centro");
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
export async function generaReportMensilePdf(report: ReportMensile, opz: { bozza?: boolean } = {}): Promise<Uint8Array> {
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
  const c: Ctx = { doc, f, logo, report };

  await copertina(c, foto, logoChiaro);
  attivita(c);
  const canali = report.dati.canali.filter((ch) => ch.incluso);
  const social = canali.filter((ch) => ["instagram", "facebook", "linkedin", "tiktok"].includes(ch.tipo));
  const altri = canali.filter((ch) => !["instagram", "facebook", "linkedin", "tiktok"].includes(ch.tipo));
  for (const ch of social) paginaCanale(c, ch);
  risultati(c);
  for (const ch of altri) paginaCanale(c, ch);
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
