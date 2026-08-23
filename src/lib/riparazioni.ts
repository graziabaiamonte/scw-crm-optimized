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
