"use client";

// 🩹 RIPARAZIONI DEI DATI LOCALI — girano PRIMA della sincronizzazione.
// Il database cancella a cascata (utente eliminato → via i suoi report →
// via i loro widget), ma i dati rimasti nel browser da PRIMA di una cascata
// non li ripulisce nessuno: restano orfani invisibili che il database
// rifiuta a ogni spinta (violazione di chiave esterna, spia rossa fissa —
// successo il 19/08/2026 col primo utente eliminato).
// Qui si legge il localStorage nudo, senza passare dagli store: così questo
// modulo non importa nessuno e non crea giri di dipendenze.
import { leggiLocale, salvaLocale } from "@/lib/storage-sicuro";

type Record_ = Record<string, unknown>;

function leggi(chiave: string): Record_[] {
  try {
    const v = JSON.parse(leggiLocale(chiave) || "[]");
    return Array.isArray(v) ? (v as Record_[]) : [];
  } catch {
    return [];
  }
}

/**
 * 🧹 BONIFICA DI FINE COLLAUDO (~20/08/2026, una volta sola per browser).
 * L'utente ha chiuso il collaudo: aziende e preventivi di prova cancellati
 * a mano, e il database viene svuotato di progetti, piani, compiti,
 * contratti, comunicazioni, eventi, costi, interazioni, notifiche e
 * documenti (blocco SQL di pulizia). MA ogni browser tiene una copia
 * locale, e la fusione della sincronizzazione RISPINGEREBBE SU tutto
 * (l'unione non conosce le cancellazioni fatte altrove). Perciò qui,
 * PRIMA della sincronizzazione, la copia locale di quegli archivi si
 * svuota una volta: poi la fusione riscarica dal database solo ciò che
 * esiste davvero (le aziende nuove importate dalla Check-list comprese).
 * NON si toccano: team, gruppi, catalogo, sconti, report, widget,
 * newsletter, contatti-persone (coi consensi), impostazioni, cassaforte.
 */
export function bonificaFineCollaudo(): boolean {
  const FLAG = "crm-bonifica-cantiere-20260823";
  if (leggiLocale(FLAG)) return false;
  const CHIAVI = [
    "crm-lavori",
    "crm-piani",
    "crm-compiti",
    "crm-contratti",
    "crm-tickets",
    "crm-eventi",
    "crm-costi",
    "crm-interazioni",
    "crm-notifiche",
    "crm-documenti",
    "crm-contatti", // le AZIENDE di prova (le persone stanno in crm-persone)
    "crm-archivio-preventivi",
  ];
  for (const k of CHIAVI) salvaLocale(k, "[]");
  salvaLocale(FLAG, new Date().toISOString());
  return true;
}

/**
 * 🧹 BONIFICA DEI CONTATTI DI PROVA (23/08/2026, una volta sola per browser).
 * Dalla pulizia di fine collaudo erano rimasti fuori i contatti-persone:
 * nel database e nei browser c'erano ancora solo quelli di prova (PROVA
 * Giulia/Marco, test, sim…), e TRE puntavano ad aziende di prova ormai
 * cancellate — la spinta violava la chiave esterna e, siccome l'upsert va
 * in blocco, l'intera tabella contatti restava in spia rossa. Qui la copia
 * locale si svuota una volta: la fusione poi riscarica dal database solo i
 * contatti che esistono davvero (quelli di prova vengono cancellati a mano
 * dalla pagina Contatti, e la cancellazione arriva al database).
 */
export function bonificaContattiProva(): boolean {
  const FLAG = "crm-bonifica-contatti-20260823";
  if (leggiLocale(FLAG)) return false;
  salvaLocale("crm-persone", "[]");
  salvaLocale(FLAG, new Date().toISOString());
  return true;
}

/**
 * ⚰️ LE CANCELLATE PER SEMPRE (23/08/2026): la fusione della
 * sincronizzazione è un'UNIONE — una riga eliminata in un browser può
 * risorgere dalla copia locale di un altro. Per le cancellazioni volute e
 * definitive, l'id finisce qui: ogni browser la toglie dalla propria copia
 * a ogni accesso (qui sotto), e la sincronizzazione la ignora anche se
 * arrivasse dal database (ricancellandola da lì, vedi sincronizzazione.ts).
 */
export const CANCELLATE_PER_SEMPRE: Record<string, string[]> = {
  // la scheda «Spatium» doppia (creata due volte agganciando Meta il 23/08;
  // resta la gemella fca17731…, che ha anche la spunta Brevo)
  "crm-contatti": ["c57f040c-78df-4350-b857-84c4f5d7aad6"],
  // il piano di PROVA del collaudo del modulo online (24/08), col suo giro
  "crm-lavori": ["collaudo-piano-cliente-prog"],
  "crm-piani": ["collaudo-piano-cliente-piano"],
};

export function rimuoviCancellatePerSempre(): boolean {
  let riparato = false;
  for (const [chiave, ids] of Object.entries(CANCELLATE_PER_SEMPRE)) {
    const morte = new Set(ids);
    const righe = leggi(chiave);
    const vive = righe.filter((r) => !morte.has(String(r.id)));
    if (vive.length !== righe.length) {
      salvaLocale(chiave, JSON.stringify(vive));
      riparato = true;
    }
  }
  return riparato;
}

/**
 * 🩹 VIA I COLLEGAMENTI MORTI (23/08/2026, a ogni accesso): una persona o
 * una riga di cassaforte rimasta agganciata a un'azienda (o a una persona)
 * che non esiste più — cancellata da un altro browser o dal database — non
 * passerebbe mai la chiave esterna, e una sola riga avvelenata fa fallire
 * la spinta di TUTTA la sua tabella. Qui il collegamento si scioglie (id e
 * nome), come farebbe il database stesso (`on delete set null`): la persona
 * resta, perde solo l'aggancio. Si giudica solo se l'elenco di riferimento
 * non è vuoto (un browser appena nato non deve buttare collegamenti buoni).
 */
export function scollegaAziendeMorte(): boolean {
  let riparato = false;
  const idsAziende = new Set(leggi("crm-contatti").map((a) => String(a.id)));
  const idsPersone = new Set(leggi("crm-persone").map((p) => String(p.id)));

  const cura = (
    chiave: string,
    campi: [id: string, nome: string, vivi: Set<string>][],
  ) => {
    const righe = leggi(chiave);
    let toccato = false;
    const curate = righe.map((r) => {
      let riga = r;
      for (const [campoId, campoNome, vivi] of campi) {
        if (vivi.size === 0) continue; // niente elenco, niente giudizi
        const id = riga[campoId];
        if (id && !vivi.has(String(id))) {
          riga = { ...riga, [campoId]: undefined, [campoNome]: undefined };
          toccato = true;
        }
      }
      return riga;
    });
    if (toccato) {
      salvaLocale(chiave, JSON.stringify(curate));
      riparato = true;
    }
  };

  cura("crm-persone", [["aziendaId", "aziendaNome", idsAziende]]);
  cura("crm-cassaforte", [
    ["aziendaId", "aziendaNome", idsAziende],
    ["personaId", "personaNome", idsPersone],
  ]);
  return riparato;
}

/**
 * LA CACHE È DI CHI È ENTRATO (20/08/2026): se in questo browser prima ci
 * lavorava un altro (successo: i widget del capo nel browser dove poi è
 * entrata Kristal), i suoi report e widget locali NON sono di chi entra —
 * il database li rifiuterebbe a ogni spinta (RLS, spia rossa fissa). Qui si
 * tolgono dalla cache: nel database, quelli veri del proprietario restano.
 * L'amministratore li tiene tutti (lui può vederli e spingerli).
 */
export function riparaPerUtente(utenteId: string, eAdmin: boolean): boolean {
  if (eAdmin) return false;
  let riparato = false;

  const report = leggi("crm-report");
  const miei = report.filter(
    (r) =>
      r.proprietario === utenteId ||
      (Array.isArray(r.condivisoCon) &&
        (r.condivisoCon as string[]).includes(utenteId)),
  );
  if (miei.length !== report.length) {
    salvaLocale("crm-report", JSON.stringify(miei));
    riparato = true;
  }

  const widget = leggi("crm-widget");
  const mieiWidget = widget.filter((w) => w.proprietario === utenteId);
  if (mieiWidget.length !== widget.length) {
    salvaLocale("crm-widget", JSON.stringify(mieiWidget));
    riparato = true;
  }
  return riparato;
}

/**
 * Via i report di proprietari che non esistono più e i widget rimasti senza
 * report (o senza proprietario). Torna true se ha buttato qualcosa.
 */
export function riparaOrfaniReportWidget(): boolean {
  const teamIds = new Set(leggi("crm-team").map((p) => String(p.id)));
  if (teamIds.size === 0) return false; // niente team, niente giudizi

  const report = leggi("crm-report");
  const reportPuliti = report
    .filter((r) => !r.proprietario || teamIds.has(String(r.proprietario)))
    .map((r): Record_ => {
      const condivisi = Array.isArray(r.condivisoCon)
        ? (r.condivisoCon as string[]).filter((x) => teamIds.has(x))
        : [];
      return { ...r, condivisoCon: condivisi };
    });

  const idReport = new Set(reportPuliti.map((r) => String(r.id)));
  const widget = leggi("crm-widget");
  const widgetPuliti = widget.filter(
    (w) =>
      idReport.has(String(w.reportId)) &&
      (!w.proprietario || teamIds.has(String(w.proprietario))),
  );

  let riparato = false;
  if (JSON.stringify(reportPuliti) !== JSON.stringify(report)) {
    salvaLocale("crm-report", JSON.stringify(reportPuliti));
    riparato = true;
  }
  if (widgetPuliti.length !== widget.length) {
    salvaLocale("crm-widget", JSON.stringify(widgetPuliti));
    riparato = true;
  }
  return riparato;
}
