"use client";

// 🧾 I PAGAMENTI AI FORNITORI (07/11/2026, richiesta dell'utente): «vorrei
// che venisse in automatico fuori sul mio calendario pagare fornitore x e
// rif fattura».
//
// Un costo con «da pagare entro» diventa una scadenza nello scadenziario di
// Stefano (area Fornitori, una volta sola, intestata a lui): lo scadenziario
// la mette da solo come compito nel suo calendario. Le due parti si
// parlano:
//  · spuntata nello scadenziario o nel calendario → il costo risulta pagato
//    (con la data della spunta);
//  · pagato dal conto del cliente → la scadenza risulta fatta;
//  · data cambiata, fornitore o fattura cambiati → la scadenza si aggiorna;
//  · costo tolto, o «da pagare entro» tolto prima di pagare → via la
//    scadenza (e il compito ancora da fare).
// Gira SOLO nel CRM di Stefano (lo scadenziario lo legge solo lui): vedi
// motore-scadenziario.tsx.
import { updateCosto, type Costo } from "@/lib/costi-store";
import {
  STEFANO_ID,
  eliminaAttivita,
  leggiAttivitaScadenze,
  leggiEsecuzioniScadenze,
  salvaAttivitaConId,
  spuntaUnaTantum,
  togliSpuntaUnaTantum,
} from "@/lib/scadenziario";

export const PREFISSO_PAGAMENTO = "costo:";
export const idPagamento = (costoId: string) => `${PREFISSO_PAGAMENTO}${costoId}`;

/** Il titolo della scadenza: «Pagare Mario Rossi · fattura 12/2026». */
export function titoloPagamento(c: Pick<Costo, "fornitore" | "fattura">): string {
  return `Pagare ${c.fornitore?.trim() || "fornitore"}${c.fattura?.trim() ? ` · fattura ${c.fattura.trim()}` : ""}`;
}

export function allineaPagamentiFornitori(
  costi: Costo[],
  nomeAzienda: (id: string) => string,
  stefanoNome: string,
) {
  const perCosto = new Map(costi.map((c) => [c.id, c]));
  const attivita = leggiAttivitaScadenze().filter((a) => a.id.startsWith(PREFISSO_PAGAMENTO));
  const fatte = new Set(
    leggiEsecuzioniScadenze()
      .filter((e) => e.stato === "fatto" && e.attivitaId.startsWith(PREFISSO_PAGAMENTO))
      .map((e) => e.attivitaId),
  );
  const fattoIl = new Map(
    leggiEsecuzioniScadenze()
      .filter((e) => e.stato === "fatto")
      .map((e) => [e.attivitaId, e.fattoIl]),
  );

  // 1) spuntata nello scadenziario o in calendario → il costo è pagato
  for (const a of attivita) {
    const c = perCosto.get(a.id.slice(PREFISSO_PAGAMENTO.length));
    if (c && !c.pagatoIl && fatte.has(a.id)) {
      updateCosto(c.id, { pagatoIl: (fattoIl.get(a.id) ?? new Date().toISOString()).slice(0, 10) });
      perCosto.set(c.id, { ...c, pagatoIl: (fattoIl.get(a.id) ?? "").slice(0, 10) });
    }
  }

  // 2) dal costo alla scadenza
  for (const c of perCosto.values()) {
    const id = idPagamento(c.id);
    const esiste = attivita.find((a) => a.id === id);
    if (c.pagatoIl) {
      // pagato dal conto: la scadenza (se c'era) risulta fatta
      if (esiste && !fatte.has(id)) spuntaUnaTantum(esiste, `${c.pagatoIl}T12:00:00`, c.fattura);
      continue;
    }
    if (!c.pagareEntro) {
      if (esiste && !fatte.has(id)) eliminaAttivita(id);
      continue;
    }
    const cliente = nomeAzienda(c.aziendaId) || c.aziendaNome || "";
    salvaAttivitaConId({
      id,
      titolo: titoloPagamento(c),
      area: "Fornitori",
      frequenza: "una_tantum",
      data: c.pagareEntro,
      responsabileId: STEFANO_ID,
      responsabileNome: stefanoNome,
      controparte: c.fornitore?.trim() || undefined,
      aziendaId: c.aziendaId,
      aziendaNome: cliente || undefined,
      importo: Number(c.importo) || undefined,
      provaRichiesta: false,
      note: [cliente ? `Lavoro per ${cliente}` : "", c.descrizione].filter(Boolean).join(" · ") || undefined,
      attiva: true,
      dal: c.pagareEntro,
    });
  }

  // 3) costo tolto → via la scadenza ancora da fare
  for (const a of attivita)
    if (!perCosto.has(a.id.slice(PREFISSO_PAGAMENTO.length)) && !fatte.has(a.id)) eliminaAttivita(a.id);
}

/** Tolto il «pagato» dal conto: anche la scadenza torna da fare. */
export function annullaPagamentoFornitore(costoId: string) {
  togliSpuntaUnaTantum(idPagamento(costoId));
}
