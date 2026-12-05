"use client";

// IL LAVORO DI UNA COMUNICAZIONE DI PRODUZIONE (05/12/2026, richiesta della
// Proprietà): si sceglie a cascata il CLIENTE, il PREVENTIVO accettato, il
// PROGETTO (una voce del preventivo) ed eventualmente lo STEP.
// · Il progetto si ricorda con la voce (`rigaId`), non con l'id del progetto:
//   vale anche per i progetti che non sono ancora nati e per tutti i mesi di
//   un lavoro mensile.
// · Lo step si ricorda con la chiave «sezione::testo», come le note viola:
//   se gli step si rifanno, la comunicazione non si stacca.
import { ComboAzienda } from "@/components/combo-azienda";
import { ComboRicerca } from "@/components/combo-ricerca";
import {
  useArchivioPreventivi,
  statoPreventivo,
  type PreventivoInviato,
} from "@/lib/archivio-preventivi-store";
import { useLavori, chiaveStep, progettoChiuso } from "@/lib/lavori-store";
import { getServizioByCodice, sezioniDi } from "@/lib/servizi-store";
import type { ArgomentoTipo } from "@/lib/argomenti";

export type SceltaLavoro = {
  aziendaId?: string;
  aziendaNome?: string;
  preventivoId?: string;
  rigaId?: string;
  stepChiave?: string;
  stepTesto?: string;
  /** per l'elenco, la scheda del cliente e la ricerca: come l'Argomento */
  collegatoTipo?: ArgomentoTipo;
  collegatoId?: string;
  collegatoNome?: string;
};

const dataIt = (iso?: string) => (iso ? new Date(iso).toLocaleDateString("it-IT") : "");
const nomePreventivo = (p: PreventivoInviato) =>
  `${p.cliente} · ${dataIt(p.accettatoAt ?? p.data)} · ${p.righe.length} voci`;

export function ScegliLavoro({
  valore,
  onChange,
}: {
  valore: SceltaLavoro;
  onChange: (s: SceltaLavoro) => void;
}) {
  const preventivi = useArchivioPreventivi();
  const lavori = useLavori();

  // i preventivi ACCETTATI del cliente (anche quelli che aspettano la produzione)
  const delCliente = preventivi
    .filter((p) => !!valore.aziendaId && p.contattoId === valore.aziendaId)
    .filter((p) => statoPreventivo(p) === "accettato")
    .sort((a, b) => String(b.accettatoAt ?? b.data).localeCompare(String(a.accettatoAt ?? a.data)));
  const prev = delCliente.find((p) => p.id === valore.preventivoId);
  const riga = prev?.righe.find((r) => r.id === valore.rigaId);

  // gli step: quelli del progetto se è già nato (un mese aperto, se è
  // mensile), se no quelli del prodotto
  const progetto = riga
    ? (lavori.find((l) => l.preventivoId === prev!.id && l.rigaId === riga.id && !progettoChiuso(l)) ??
      lavori.find((l) => l.preventivoId === prev!.id && l.rigaId === riga.id))
    : undefined;
  const sezioni: { nome: string; step: string[] }[] = progetto
    ? (progetto.sezioni ?? []).map((s) => ({
        nome: s.nome,
        step: s.step.filter((x) => !x.rigaPianoId && !x.duplicatoDa).map((x) => x.testo),
      }))
    : riga
      ? (() => {
          const s = getServizioByCodice(riga.codice);
          return s ? sezioniDi(s).map((z) => ({ nome: z.nome, step: z.step })) : [];
        })()
      : [];
  const opzioniStep = sezioni.flatMap((z) =>
    z.step.map((t) => ({ id: chiaveStep(z.nome, t), label: `${z.nome} · ${t}` })),
  );

  // ogni scelta riparte da lì: cambiare cliente azzera preventivo, progetto e step
  const manda = (s: SceltaLavoro) => {
    const p = delCliente.find((x) => x.id === s.preventivoId) ?? preventivi.find((x) => x.id === s.preventivoId);
    const r = p?.righe.find((x) => x.id === s.rigaId);
    const collegato: Pick<SceltaLavoro, "collegatoTipo" | "collegatoId" | "collegatoNome"> = r && p
      ? { collegatoTipo: "voce_preventivo", collegatoId: `${p.id}:${r.codice}`, collegatoNome: `${p.cliente} · ${r.nome}` }
      : p
        ? { collegatoTipo: "preventivo", collegatoId: p.id, collegatoNome: nomePreventivo(p) }
        : s.aziendaId
          ? { collegatoTipo: "azienda", collegatoId: s.aziendaId, collegatoNome: s.aziendaNome }
          : { collegatoTipo: undefined, collegatoId: undefined, collegatoNome: undefined };
    onChange({ ...s, ...collegato });
  };

  return (
    <div className="grid gap-2 sm:grid-cols-2">
      <div className="block">
        <span className="mb-1 block text-xs font-medium text-slate-500">Cliente *</span>
        <ComboAzienda
          ariaLabel="Cliente"
          className="[&_button]:py-2 [&_input]:py-2"
          valore={valore.aziendaId ?? ""}
          onChange={(id, nome) => manda({ aziendaId: id || undefined, aziendaNome: id ? nome : undefined })}
          etichettaVuoto="— Scegli il cliente —"
          dove="nella comunicazione"
        />
      </div>
      <div className="block">
        <span className="mb-1 block text-xs font-medium text-slate-500">Preventivo accettato</span>
        {valore.aziendaId && delCliente.length === 0 ? (
          <p className="rounded-lg border border-dashed border-slate-200 px-2.5 py-2 text-xs text-slate-400">
            Questo cliente non ha preventivi accettati: la comunicazione resta legata al cliente.
          </p>
        ) : (
          <ComboRicerca
            ariaLabel="Preventivo"
            className="[&_button]:py-2 [&_input]:py-2"
            valore={valore.preventivoId ?? ""}
            opzioni={delCliente.map((p) => ({ id: p.id, label: nomePreventivo(p) }))}
            onChange={(id) =>
              manda({ aziendaId: valore.aziendaId, aziendaNome: valore.aziendaNome, preventivoId: id || undefined })
            }
            etichettaVuoto={valore.aziendaId ? "— Tutto il cliente —" : "— Prima il cliente —"}
            placeholder="Scrivi per cercare…"
          />
        )}
      </div>
      {prev && (
        <div className="block">
          <span className="mb-1 block text-xs font-medium text-slate-500">Progetto (voce del preventivo)</span>
          <ComboRicerca
            ariaLabel="Progetto"
            className="[&_button]:py-2 [&_input]:py-2"
            valore={valore.rigaId ?? ""}
            opzioni={prev.righe.filter((r) => r.id).map((r) => ({ id: r.id!, label: r.nome || r.codice }))}
            onChange={(id) =>
              manda({
                aziendaId: valore.aziendaId,
                aziendaNome: valore.aziendaNome,
                preventivoId: prev.id,
                rigaId: id || undefined,
              })
            }
            etichettaVuoto="— Tutto il preventivo —"
            placeholder="Scrivi per cercare…"
          />
        </div>
      )}
      {riga && (
        <div className="block">
          <span className="mb-1 block text-xs font-medium text-slate-500">
            Step <span className="text-slate-400">(facoltativo)</span>
          </span>
          <ComboRicerca
            ariaLabel="Step"
            className="[&_button]:py-2 [&_input]:py-2"
            valore={valore.stepChiave ?? ""}
            opzioni={opzioniStep}
            onChange={(id) => {
              const o = opzioniStep.find((x) => x.id === id);
              manda({
                aziendaId: valore.aziendaId,
                aziendaNome: valore.aziendaNome,
                preventivoId: prev!.id,
                rigaId: riga.id,
                stepChiave: id || undefined,
                stepTesto: o ? o.label : undefined,
              });
            }}
            etichettaVuoto="— Tutto il progetto —"
            placeholder="Scrivi per cercare…"
          />
        </div>
      )}
    </div>
  );
}
