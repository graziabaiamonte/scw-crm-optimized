"use client";

// 💶 SUPER ADMIN › MODALITÀ DI PAGAMENTO (25/10/2026, fase 3, decisione D6):
// i modelli (standard o su misura per un cliente) fatti di rate, i metodi
// di pagamento che la Proprietà allunga da sé, e i preventivi accettati
// ancora da collegare a una modalità (da sistemare una volta).
import { useState } from "react";
import Link from "next/link";
import { Plus, Trash2 } from "lucide-react";
import { cn } from "@/lib/utils";
import { ComboRicerca } from "@/components/combo-ricerca";
import { useContatti } from "@/lib/contatti-store";
import { useChiSei } from "@/lib/team-store";
import { leggiImpostazioni, righe, setImpostazione, useImpostazioni } from "@/lib/impostazioni-store";
import {
  statoPreventivo,
  updateInviato,
  useArchivioPreventivi,
} from "@/lib/archivio-preventivi-store";
import {
  METODI_PREDEFINITI,
  MOMENTI,
  MOMENTI_CANONE,
  NOMI_CANONE,
  TIPI_CANONE,
  modalitaPer,
  problemaRate,
  salvaModalita,
  testoModalita,
  useModalitaPagamento,
  type ModalitaPagamento,
  type MomentoRata,
  type MomentoCanone,
  type Rata,
  type RegolaCanone,
} from "@/lib/modalita-pagamento-store";

function useMetodi(): string[] {
  const imp = useImpostazioni();
  const scritti = righe(imp.metodiPagamento);
  return scritti.length ? scritti : METODI_PREDEFINITI;
}

function Editor({
  m,
  onFatto,
}: {
  m: ModalitaPagamento;
  onFatto: () => void;
}) {
  const metodi = useMetodi();
  const aziende = useContatti();
  const [b, setB] = useState<ModalitaPagamento>(m);
  const problema = !b.nome.trim() ? "Dagli un nome." : problemaRate(b.rate);
  const rata = (i: number, patch: Partial<Rata>) =>
    setB({ ...b, rate: b.rate.map((r, j) => (j === i ? { ...r, ...patch } : r)) });
  const opzioniMetodo = (attuale: string) => [...new Set([...metodi, ...(attuale ? [attuale] : [])])];
  return (
    <div className="space-y-2 rounded-lg border border-blue-200 bg-blue-50/40 p-3 text-xs">
      <div className="flex flex-wrap items-end gap-2">
        <label className="min-w-56 flex-1 space-y-0.5">
          <span className="block text-[11px] text-slate-500">Nome del modello</span>
          <input
            value={b.nome}
            onChange={(e) => setB({ ...b, nome: e.target.value })}
            placeholder="Es. 50% all'ordine + saldo a fine lavori"
            className="w-full rounded border border-slate-200 bg-white px-2 py-1"
          />
        </label>
        <label className="inline-flex items-center gap-1.5">
          <input type="checkbox" checked={!!b.standard} onChange={(e) => setB({ ...b, standard: e.target.checked || undefined })} />
          standard (proposto nei preventivi nuovi)
        </label>
        <label className="inline-flex items-center gap-1.5">
          <input type="checkbox" checked={b.attiva !== false} onChange={(e) => setB({ ...b, attiva: e.target.checked })} />
          attivo
        </label>
      </div>
      <div className="space-y-1">
        <span className="block text-[11px] text-slate-500">Le voci una tantum: le rate (devono fare 100%)</span>
        {b.rate.map((r, i) => (
          <div key={i} className="flex flex-wrap items-center gap-1.5">
            <input
              type="number"
              min={1}
              max={100}
              value={r.pct}
              onChange={(e) => rata(i, { pct: Number(e.target.value) })}
              className="w-16 rounded border border-slate-200 bg-white px-1.5 py-1 text-right"
              aria-label="Percentuale"
            />
            %
            <select
              value={r.momento}
              onChange={(e) => rata(i, { momento: e.target.value as MomentoRata })}
              className="rounded border border-slate-200 bg-white px-1.5 py-1"
              aria-label="Quando"
            >
              {Object.entries(MOMENTI).map(([k, v]) => (
                <option key={k} value={k}>{v}</option>
              ))}
            </select>
            con
            <select
              value={r.metodo}
              onChange={(e) => rata(i, { metodo: e.target.value })}
              className="rounded border border-slate-200 bg-white px-1.5 py-1"
              aria-label="Metodo"
            >
              {!r.metodo && <option value="">scegli…</option>}
              {opzioniMetodo(r.metodo).map((x) => (
                <option key={x} value={x}>{x}</option>
              ))}
            </select>
            {b.rate.length > 1 && (
              <button type="button" onClick={() => setB({ ...b, rate: b.rate.filter((_, j) => j !== i) })} className="text-slate-400 hover:text-red-600" aria-label="Togli la rata">
                <Trash2 className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
        ))}
        <button
          type="button"
          onClick={() => setB({ ...b, rate: [...b.rate, { pct: 0, momento: "fine_lavori", metodo: metodi[0] ?? "" }] })}
          className="inline-flex items-center gap-1 text-blue-700 hover:underline"
        >
          <Plus className="h-3.5 w-3.5" /> aggiungi una rata
        </button>
      </div>
      {/* I CANONI, UNO PER TIPO (27/10/2026): quando e con cosa */}
      <div className="space-y-1">
        <span className="block text-[11px] text-slate-500">
          I canoni (nel testo finiscono solo quelli che il preventivo ha davvero)
        </span>
        {TIPI_CANONE.map((t) => {
          const r = b.canoni?.[t];
          const imposta = (nuova: RegolaCanone | undefined) => {
            const canoni = { ...(b.canoni ?? {}) };
            if (nuova) canoni[t] = nuova;
            else delete canoni[t];
            setB({ ...b, canoni, metodoCanoni: undefined });
          };
          return (
            <div key={t} className="flex flex-wrap items-center gap-1.5">
              <span className="w-32 text-slate-600">{NOMI_CANONE[t]}</span>
              <select
                value={r?.momento ?? ""}
                onChange={(e) =>
                  imposta(
                    e.target.value
                      ? { momento: e.target.value as MomentoCanone, metodo: r?.metodo || metodi[0] || "" }
                      : undefined,
                  )
                }
                className="rounded border border-slate-200 bg-white px-1.5 py-1"
                aria-label={`Quando, ${NOMI_CANONE[t]}`}
              >
                <option value="">— non previsti —</option>
                {Object.entries(MOMENTI_CANONE).map(([k, v]) => (
                  <option key={k} value={k}>{v}</option>
                ))}
              </select>
              {r && (
                <>
                  con
                  <select
                    value={r.metodo}
                    onChange={(e) => imposta({ ...r, metodo: e.target.value })}
                    className="rounded border border-slate-200 bg-white px-1.5 py-1"
                    aria-label={`Metodo, ${NOMI_CANONE[t]}`}
                  >
                    {opzioniMetodo(r.metodo).map((x) => (
                      <option key={x} value={x}>{x}</option>
                    ))}
                  </select>
                </>
              )}
            </div>
          );
        })}
        {!b.canoni && b.metodoCanoni && (
          <p className="text-[11px] text-amber-700">
            Prima: «Canoni con {b.metodoCanoni}» per tutti. Scegli qui sopra tipo per tipo.
          </p>
        )}
      </div>
      <div className="flex flex-wrap items-end gap-2">
        <label className="min-w-48 flex-1 space-y-0.5">
          <span className="block text-[11px] text-slate-500">Riga in fondo (facoltativa)</span>
          <input
            value={b.nota ?? ""}
            onChange={(e) => setB({ ...b, nota: e.target.value || undefined })}
            placeholder="Es. Prezzi Iva Esclusa."
            className="w-full rounded border border-slate-200 bg-white px-2 py-1"
          />
        </label>
        <div className="min-w-56 space-y-0.5">
          <span className="block text-[11px] text-slate-500">Su misura per un cliente (facoltativo)</span>
          <ComboRicerca
            ariaLabel="Cliente"
            valore={b.clienteId ?? ""}
            opzioni={aziende.map((c) => ({ id: c.id, label: c.azienda || c.nome }))}
            onChange={(id) => setB({ ...b, clienteId: id || undefined })}
            etichettaVuoto="— per tutti —"
          />
        </div>
      </div>
      <p className="rounded bg-white px-2 py-1.5 text-slate-700">
        <span className="text-[11px] text-slate-400">Nel preventivo: </span>
        {testoModalita(b)}
      </p>
      {problema && <p className="font-medium text-red-600">{problema}</p>}
      <div className="flex gap-2">
        <button
          type="button"
          disabled={!!problema}
          onClick={() => {
            salvaModalita({ ...b, nome: b.nome.trim() });
            onFatto();
          }}
          className="rounded-lg bg-slate-900 px-3 py-1.5 font-medium text-white hover:bg-slate-800 disabled:opacity-40"
        >
          Salva il modello
        </button>
        <button type="button" onClick={onFatto} className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-slate-600 hover:bg-slate-50">
          Annulla
        </button>
      </div>
    </div>
  );
}

export function PannelloModalitaPagamento() {
  const tutte = useModalitaPagamento();
  const metodi = useMetodi();
  const aziende = useContatti();
  const preventivi = useArchivioPreventivi();
  const chiSei = useChiSei();
  const [apri, setApri] = useState<ModalitaPagamento | null>(null);
  const nomeAzienda = (id?: string) => aziende.find((a) => a.id === id)?.azienda || aziende.find((a) => a.id === id)?.nome || "";
  const daCollegare = preventivi.filter((p) => statoPreventivo(p) === "accettato" && !p.modalitaId);
  const nuova = (): ModalitaPagamento => ({
    id: crypto.randomUUID(),
    nome: "",
    rate: [{ pct: 100, momento: "ordine", metodo: metodi[0] ?? "" }],
    attiva: true,
    creatoDaId: chiSei?.id,
    creatoDaNome: chiSei?.nome,
    createdAt: new Date().toISOString(),
  });

  return (
    <div className="space-y-4">
      <p className="text-sm text-slate-600">
        I modelli di pagamento: nel preventivo si sceglie solo dalla tendina e il testo del
        documento lo scrive il modello. Le rate dicono anche come si divide l&apos;incasso delle
        voci una tantum (Report › Redditività › Incassi). I giorni si contano dalla data
        dell&apos;ordine.
      </p>

      {/* i modelli */}
      <section className="space-y-2">
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-semibold text-slate-800">I modelli</h3>
          {!apri && (
            <button type="button" onClick={() => setApri(nuova())} className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50">
              <Plus className="h-3.5 w-3.5" /> Nuovo modello
            </button>
          )}
        </div>
        {apri && !tutte.some((x) => x.id === apri.id) && <Editor m={apri} onFatto={() => setApri(null)} />}
        <ul className="space-y-1.5">
          {[...modalitaPer(tutte), ...tutte.filter((m) => m.attiva === false || m.clienteId)].filter((m, i, a) => a.findIndex((x) => x.id === m.id) === i).map((m) =>
            apri?.id === m.id ? (
              <li key={m.id}><Editor m={apri} onFatto={() => setApri(null)} /></li>
            ) : (
              <li key={m.id} className={cn("rounded-lg border border-slate-200 bg-white p-2.5 text-xs", m.attiva === false && "opacity-50")}>
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-semibold text-slate-800">{m.nome}</span>
                  {m.standard && <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-[11px] text-emerald-700">standard</span>}
                  {m.clienteId && <span className="rounded-full bg-violet-100 px-2 py-0.5 text-[11px] text-violet-700">su misura: {nomeAzienda(m.clienteId) || "cliente"}</span>}
                  {m.attiva === false && <span className="text-[11px] text-slate-400">non attivo</span>}
                  <button type="button" onClick={() => setApri(m)} className="ml-auto text-blue-700 hover:underline">modifica</button>
                </div>
                <p className="mt-0.5 text-slate-600">{testoModalita(m)}</p>
              </li>
            ),
          )}
        </ul>
        {tutte.length === 0 && <p className="text-xs text-slate-400">Nessun modello ancora.</p>}
      </section>

      {/* i metodi */}
      <section className="space-y-1.5">
        <h3 className="text-sm font-semibold text-slate-800">I metodi di pagamento</h3>
        <p className="text-xs text-slate-500">Uno per riga: quelli nuovi compaiono subito nelle tendine dei modelli.</p>
        <textarea
          key={metodi.join("|")}
          defaultValue={metodi.join("\n")}
          onBlur={(e) => {
            const nuovi = e.target.value.split("\n").map((x) => x.trim()).filter(Boolean);
            if (nuovi.join("\n") !== righe(leggiImpostazioni().metodiPagamento).join("\n"))
              setImpostazione("metodiPagamento", nuovi.join("\n"));
          }}
          rows={4}
          className="w-full max-w-sm rounded-md border border-slate-200 px-2 py-1.5 text-sm"
        />
      </section>

      {/* i preventivi accettati ancora senza modalità */}
      <section className="space-y-1.5">
        <h3 className="flex items-center gap-2 text-sm font-semibold text-slate-800">
          <span className={cn("rounded-full px-2 py-0.5 text-xs", daCollegare.length ? "bg-amber-100 text-amber-800" : "bg-emerald-100 text-emerald-700")}>
            {daCollegare.length || "✓"}
          </span>
          Preventivi accettati senza modalità
        </h3>
        <p className="text-xs text-slate-500">
          Da sistemare una volta: si sceglie il modello giusto. Il testo già stampato nel
          preventivo non cambia; cambiano le rate degli incassi.
        </p>
        <ul className="space-y-1.5">
          {daCollegare.map((p) => (
            <li key={p.id} className="flex flex-wrap items-center gap-2 rounded-lg border border-slate-200 bg-white p-2.5 text-xs">
              <Link href={`/preventivi?apri=${p.id}`} className="font-medium text-blue-700 hover:underline">{p.cliente}</Link>
              <span className="min-w-40 flex-1 text-slate-500">«{p.condizioniPagamento?.trim() || "nessun testo"}»</span>
              <select
                value=""
                onChange={(e) => e.target.value && updateInviato(p.id, { modalitaId: e.target.value })}
                aria-label={`Modalità di ${p.cliente}`}
                className="rounded border border-slate-200 bg-white px-1.5 py-1"
              >
                <option value="">Scegli la modalità…</option>
                {modalitaPer(tutte, p.contattoId).map((m) => (
                  <option key={m.id} value={m.id}>{m.nome}</option>
                ))}
              </select>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
