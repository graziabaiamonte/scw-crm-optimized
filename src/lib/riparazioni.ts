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
