"use client";

import { useEffect, useState } from "react";
import {
  usePreventivo,
  pctScontoFinale,
  totaliPerRicorrenza,
  totaliPreventivo,
  imponibileRiga,
  ivaDi,
  RICORRENZE,
  RIC_LABELS,
  validitaOfferta,
} from "@/lib/preventivo-store";
import { useSconti } from "@/lib/sconti-store";
import { useArchivioPreventivi } from "@/lib/archivio-preventivi-store";
import { useRole } from "@/components/role-context";

const euro = (n: number) =>
  n.toLocaleString("it-IT", { style: "currency", currency: "EUR" });
const IVA = 1.22;

const RIC_LABEL = RIC_LABELS;
const ORDER = RICORRENZE;

export default function StampaPreventivoPage() {
  // GLI OPERATIVI (17/11/2026, richiesta dell'utente: «possano scaricare
  // solo il preventivo senza prezzo»): la stessa pagina, senza prezzi,
  // sconti, IVA, subtotali e riepilogo dei costi.
  const { role } = useRole();
  const prezzi = role !== "operativo";
  const bozza = usePreventivo();
  const sconti = useSconti();
  const archivio = useArchivioPreventivi();
  // ?inviato=<id> → stampa un preventivo GIÀ INVIATO dall'archivio
  // (dal profilo cliente); senza parametro stampa la bozza in composizione.
  const [inviatoId, setInviatoId] = useState<string | null>(null);
  useEffect(() => {
    setInviatoId(new URLSearchParams(window.location.search).get("inviato"));
  }, []);
  const inviato = inviatoId
    ? archivio.find((p) => p.id === inviatoId)
    : undefined;

  const prev = inviato
    ? { righe: inviato.righe, cliente: inviato.cliente }
    : bozza;
  /**
   * SENZA I RAGGRUPPAMENTI PER PAGAMENTO (21/09/2026, scelta di questo
   * preventivo): niente titoli «Una tantum», «Canone annuale», le voci
   * tutte di seguito nell'ordine in cui stanno nel preventivo, e in fondo
   * un totale unico invece di uno per modalità.
   */
  const senza = !!(inviato ? inviato.senzaRaggruppamenti : bozza.senzaRaggruppamenti);
  /** Le condizioni di pagamento, come sono state salvate sul preventivo. */
  const pagamentoTxt = (
    (inviato ? inviato.condizioniPagamento : bozza.condizioniPagamento) ?? ""
  ).trim();
  /** I blocchi da stampare: uno per modalità, o uno solo senza titolo. */
  const blocchi = senza
    ? [{ chiave: "tutto", titolo: "", righe: prev.righe }]
    : ORDER.map((ric) => ({
        chiave: ric,
        titolo: RIC_LABEL[ric],
        righe: prev.righe.filter((r) => r.ricorrenza === ric),
      })).filter((b) => b.righe.length > 0);
  const pct = inviato ? (inviato.scontoPct ?? 0) : pctScontoFinale(bozza, sconti);
  const pctTxt = String(pct).replace(".", ",");
  const dataDoc = inviato ? new Date(inviato.data) : new Date();
  const tot = totaliPerRicorrenza(prev.righe);

  if (prev.righe.length === 0) {
    return (
      <div style={{ padding: 40, fontFamily: "system-ui" }}>
        {inviatoId
          ? "Preventivo non trovato nell'archivio."
          : "Nessun preventivo in composizione. Torna indietro e aggiungi dei servizi."}
      </div>
    );
  }

  return (
    <div
      style={{
        maxWidth: 820,
        margin: "0 auto",
        padding: 32,
        fontFamily: "system-ui, sans-serif",
        color: "#0f172a",
      }}
    >
      <style>{`@media print { .no-print { display: none !important; } @page { margin: 16mm; } }`}</style>

      <div className="no-print" style={{ marginBottom: 16, textAlign: "right" }}>
        <button
          onClick={() => window.print()}
          style={{
            background: "#0f172a",
            color: "#fff",
            border: 0,
            borderRadius: 8,
            padding: "8px 16px",
            cursor: "pointer",
          }}
        >
          Stampa / Salva come PDF
        </button>
      </div>

      {/* Intestazione */}
      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          borderBottom: "2px solid #0f172a",
          paddingBottom: 12,
          marginBottom: 20,
        }}
      >
        <div>
          <div style={{ fontSize: 22, fontWeight: 700 }}>Scalaweb SRL</div>
          <div style={{ color: "#64748b", fontSize: 13 }}>
            Preventivo servizi{prezzi ? "" : " (copia senza prezzi)"}
          </div>
        </div>
        <div style={{ textAlign: "right", fontSize: 13, color: "#64748b" }}>
          {prev.cliente && (
            <div>
              <strong style={{ color: "#0f172a" }}>Cliente:</strong>{" "}
              {prev.cliente}
            </div>
          )}
          <div>Data: {dataDoc.toLocaleDateString("it-IT")}</div>
          {/* regola di casa (24/08/2026): ogni offerta vale 15 giorni */}
          <div>
            Offerta valida fino al{" "}
            <strong style={{ color: "#0f172a" }}>
              {validitaOfferta(dataDoc).toLocaleDateString("it-IT")}
            </strong>
          </div>
          {/* «Esecuzione lavori entro il …» tolto l'08/09/2026: al cliente
              in offerta non serve, ed è la stessa testata del PDF. La data
              resta nel preventivo e serve al CRM per calendarizzare. */}
        </div>
      </div>

      {/* Dettaglio per ricorrenza */}
      {blocchi.map(({ chiave, titolo, righe }) => {
        return (
          <div key={chiave} style={{ marginBottom: 18 }}>
            {titolo && (
              <div style={{ fontWeight: 600, marginBottom: 6 }}>{titolo}</div>
            )}
            <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 13 }}>
              <thead>
                <tr style={{ background: "#f1f5f9", textAlign: "left" }}>
                  <th style={cellH}>Servizio</th>
                  <th style={cellH}>Codice</th>
                  <th style={{ ...cellH, textAlign: "right" }}>Q.tà</th>
                  {prezzi && (
                    <>
                      <th style={{ ...cellH, textAlign: "right" }}>Prezzo netto</th>
                      <th style={{ ...cellH, textAlign: "right" }}>Sconto</th>
                      <th style={{ ...cellH, textAlign: "right" }}>IVA</th>
                      <th style={{ ...cellH, textAlign: "right" }}>Subtotale</th>
                    </>
                  )}
                </tr>
              </thead>
              <tbody>
                {righe.map((r, i) => (
                  <tr key={r.id ?? `${r.codice}-${i}`}>
                    <td style={cell}>
                      {r.nome}
                      {/* la descrizione la legge il cliente sotto la voce */}
                      {r.descrizione && (
                        <div
                          style={{
                            fontSize: 11,
                            color: "#64748b",
                            whiteSpace: "pre-wrap",
                          }}
                        >
                          {r.descrizione}
                        </div>
                      )}
                    </td>
                    <td style={{ ...cell, color: "#64748b" }}>{r.codice}</td>
                    <td style={{ ...cell, textAlign: "right" }}>{r.quantita}</td>
                    {prezzi && (
                      <>
                        <td style={{ ...cell, textAlign: "right" }}>
                          {r.prezzoNetto != null ? euro(r.prezzoNetto) : "—"}
                        </td>
                        <td
                          style={{ ...cell, textAlign: "right", color: "#059669" }}
                        >
                          {r.scontoPct ? `−${r.scontoPct}%` : "—"}
                        </td>
                        <td style={{ ...cell, textAlign: "right" }}>{ivaDi(r)}%</td>
                        <td style={{ ...cell, textAlign: "right" }}>
                          {r.prezzoNetto != null ? euro(imponibileRiga(r)) : "—"}
                        </td>
                      </>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        );
      })}

      {/* Riepilogo costi per modalità di pagamento (non nella copia senza prezzi) */}
      {prezzi && (
      <div style={{ marginTop: 24 }}>
        <div style={{ fontWeight: 700, marginBottom: 6 }}>Riepilogo costi</div>
        <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 13 }}>
          <thead>
            <tr style={{ background: "#f1f5f9" }}>
              {/* senza raggruppamenti la modalità non c'è: la colonna
                  sparisce invece di restare vuota sotto al suo nome */}
              {!senza && <th style={cellH}>Modalità</th>}
              <th style={{ ...cellH, textAlign: "right" }}>
                Imponibile{pct > 0 ? ` (sconto -${pctTxt}%)` : ""}
              </th>
              <th style={{ ...cellH, textAlign: "right" }}>IVA</th>
              <th style={{ ...cellH, textAlign: "right" }}>Totale</th>
            </tr>
          </thead>
          <tbody>
            {(senza
              ? [{ chiave: "tutto", etichetta: "", righe: prev.righe }]
              : ORDER.filter((x) => tot[x] > 0).map((ric) => ({
                  chiave: ric,
                  etichetta: RIC_LABEL[ric],
                  righe: prev.righe.filter((r) => r.ricorrenza === ric),
                }))
            ).map(({ chiave, etichetta, righe }) => {
              const t = totaliPreventivo(righe, pct);
              return (
                <tr key={chiave}>
                  {!senza && <td style={cell}>{etichetta}</td>}
                  <td style={{ ...cell, textAlign: "right" }}>
                    {euro(t.imponibile)}
                  </td>
                  <td style={{ ...cell, textAlign: "right" }}>{euro(t.iva)}</td>
                  <td style={{ ...cell, textAlign: "right", fontWeight: 700 }}>
                    {euro(t.totale)}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
        <div
          style={{
            marginTop: 10,
            textAlign: "right",
            fontSize: 15,
            fontWeight: 700,
          }}
        >
          Totale da pagare: {euro(totaliPreventivo(prev.righe, pct).totale)}
        </div>
      </div>
      )}

      {/* IL PAGAMENTO (21/09/2026): modalità, tempi e clausole, in fondo
          al documento. Il testo arriva dal preventivo, che lo ha preso
          dall'anagrafica del cliente o dallo standard di Super Admin. */}
      {pagamentoTxt && (
        <div
          style={{
            marginTop: 22,
            padding: "10px 12px",
            background: "#f8fafc",
            borderLeft: "3px solid #e2000f",
            fontSize: 12,
            lineHeight: 1.5,
            whiteSpace: "pre-wrap",
          }}
        >
          <div
            style={{
              fontSize: 10,
              letterSpacing: 1,
              textTransform: "uppercase",
              color: "#64748b",
              marginBottom: 4,
            }}
          >
            Pagamento
          </div>
          {pagamentoTxt}
        </div>
      )}

      <p style={{ marginTop: 28, fontSize: 11, color: "#94a3b8" }}>
        {prezzi
          ? "Prezzi in Euro. I canoni sono da intendersi per periodo indicato. "
          : "Copia senza prezzi, per uso interno. "}
        Preventivo generato dal CRM Scalaweb.
      </p>
    </div>
  );
}

const cellH: React.CSSProperties = {
  padding: "6px 8px",
  borderBottom: "1px solid #e2e8f0",
  fontSize: 12,
};
const cell: React.CSSProperties = {
  padding: "6px 8px",
  borderBottom: "1px solid #f1f5f9",
};
