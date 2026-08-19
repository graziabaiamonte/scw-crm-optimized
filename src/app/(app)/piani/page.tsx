"use client";

// PIANI MENSILI — la tabella che gli operativi preparano ogni mese e mandano
// al cliente per l'ok. Ricalca il file Excel che usano oggi, ripulito dai
// doppioni (vedi piani-store). Ci si arriva dal giro mensile nella sveglia ⏰:
//   /piani?lavoro=<idDelGiro>   → apre il piano di quel giro (lo crea se manca)
//   /piani?apri=<idDelPiano>    → apre un piano già esistente
//   /piani                      → l'elenco di tutti i piani
import { Suspense, useEffect, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import {
  CalendarRange,
  Plus,
  Trash2,
  Send,
  Check,
  Undo2,
  ArrowLeft,
  ExternalLink,
  FileDown,
  FileSpreadsheet,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { useChiSei } from "@/lib/team-store";
import {
  usePiani,
  trovaOCreaPiano,
  addRigaPiano,
  updateRigaPiano,
  removeRigaPiano,
  updatePiano,
  segnaInviato,
  segnaDaRivedere,
  righeDaApprovare,
  pianoOk,
  ARGOMENTI,
  TIPOLOGIE_POST,
  CANALI,
  STATI_RIGA,
  STATO_RIGA_LABELS,
  STATO_RIGA_BADGE,
  STATO_PIANO_LABELS,
  STATO_PIANO_BADGE,
  type Piano,
  type RigaPiano,
} from "@/lib/piani-store";
import { useLavori, etichettaMese, type Lavoro } from "@/lib/lavori-store";
import { approvaEManda } from "@/lib/piano-calendario";

const fmt = (iso?: string) =>
  iso ? new Date(iso).toLocaleDateString("it-IT") : "—";
const perInput = (iso?: string) => (iso ? iso.slice(0, 10) : "");

export default function PaginaPiani() {
  return (
    <Suspense fallback={null}>
      <Piani />
    </Suspense>
  );
}

function Piani() {
  const params = useSearchParams();
  const piani = usePiani();
  const lavori = useLavori();
  const chiSei = useChiSei();
  const daGiro = params.get("lavoro");
  const daAprire = params.get("apri");

  // Arrivando dal giro mensile: se il piano di quel mese non c'è ancora, si
  // crea qui, con le tappe copiate dal giro.
  useEffect(() => {
    if (!daGiro) return;
    const l = lavori.find((x) => x.id === daGiro);
    if (!l?.mese) return;
    // `trovaOCrea` guarda il dato fresco: niente piani doppi se l'effetto
    // parte due volte
    trovaOCreaPiano({
      lavoroId: l.id,
      clienteId: l.clienteId,
      clienteNome: l.cliente ?? "(cliente non indicato)",
      servizioCodice: l.servizioCodice,
      servizioNome: l.titolo,
      mese: l.mese,
      scadenzaInvio: l.scadenzaInvio,
      scadenzaOk: l.scadenzaOk,
      scadenzaPiano: l.scadenzaPiano,
      creatoDaId: chiSei?.id,
      creatoDaNome: chiSei?.nome,
    });
  }, [daGiro, piani, lavori, chiSei]);

  const aperto =
    piani.find((p) => p.id === daAprire) ??
    (daGiro ? piani.find((p) => p.lavoroId === daGiro) : undefined);

  if (aperto) return <TabellaPiano piano={aperto} />;

  // ── ELENCO ────────────────────────────────────────────────────────────
  return (
    <div className="space-y-4">
      <div>
        <h1 className="flex items-center gap-2 text-2xl font-semibold text-slate-900">
          <CalendarRange className="h-6 w-6" />
          Piani mensili
        </h1>
        <p className="text-sm text-slate-500">
          I piani di lavoro mese per mese, da far approvare al cliente.
        </p>
      </div>

      {piani.length === 0 ? (
        <p className="rounded-xl border border-dashed border-slate-300 bg-white px-6 py-12 text-center text-sm text-slate-400">
          Nessun piano ancora. I piani nascono dai giri mensili: aprili dalla
          sveglia ⏰ e premi «Piano del mese».
        </p>
      ) : (
        <ul className="divide-y divide-slate-100 overflow-hidden rounded-xl border border-slate-200 bg-white">
          {/* in ordine di tempo: prima il mese più vicino, non l'ultimo creato */}
          {[...piani]
            .sort(
              (a, b) =>
                a.mese.localeCompare(b.mese) ||
                a.clienteNome.localeCompare(b.clienteNome),
            )
            .map((p) => (
            <li key={p.id}>
              <Link
                href={`/piani?apri=${p.id}`}
                className="flex flex-wrap items-center gap-2 px-3 py-2 text-xs hover:bg-slate-50"
              >
                <span className="min-w-40 flex-1 font-medium text-slate-800">
                  {p.clienteNome}
                  <span className="ml-1.5 font-normal text-slate-400">
                    {p.servizioNome}
                  </span>
                </span>
                <span className="font-medium text-slate-600">
                  {etichettaMese(p.mese)}
                </span>
                <span className="tabular-nums text-slate-400">
                  {p.righe.length} righe
                </span>
                <span
                  className={cn(
                    "rounded-full px-2 py-0.5 font-medium",
                    STATO_PIANO_BADGE[p.stato],
                  )}
                >
                  {STATO_PIANO_LABELS[p.stato]}
                </span>
              </Link>
            </li>
            ))}
        </ul>
      )}
    </div>
  );
}

// ── LA TABELLA DEL PIANO ────────────────────────────────────────────────
function TabellaPiano({ piano: p }: { piano: Piano }) {
  const lavori = useLavori();
  const giro: Lavoro | undefined = lavori.find((l) => l.id === p.lavoroId);
  const [noteCliente, setNoteCliente] = useState(p.noteCliente ?? "");
  const chiSei = useChiSei();
  // cosa è successo all'OK: quante righe sono finite in calendario
  const [esitoOk, setEsitoOk] = useState<string | null>(null);

  // L'OK DEL CLIENTE fa tutto insieme: timbra il piano, spunta da sola la
  // sezione bloccante «Piano di <mese>» del giro e manda le righe approvate
  // in calendario (vedi piano-calendario.ts).
  const arrivatoOk = () => {
    const esito = approvaEManda(p.id, p.lavoroId, {
      daId: chiSei?.id,
      daNome: chiSei?.nome,
    });
    setEsitoOk(
      [
        esito.inCalendario > 0
          ? `${esito.inCalendario} righe in calendario, ognuna nel suo giorno`
          : "nessuna riga con data da mandare in calendario",
        esito.senzaData > 0
          ? `${esito.senzaData} senza data: si programmano a mano dal giro`
          : "",
      ]
        .filter(Boolean)
        .join(" · "),
    );
  };

  const set = (rigaId: string, patch: Partial<RigaPiano>) =>
    updateRigaPiano(p.id, rigaId, patch);

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h1 className="flex flex-wrap items-center gap-2 text-xl font-semibold text-slate-900">
            <CalendarRange className="h-5 w-5" />
            Piano di {etichettaMese(p.mese)}
            <span
              className={cn(
                "rounded-full px-2 py-0.5 text-xs font-medium",
                STATO_PIANO_BADGE[p.stato],
              )}
            >
              {STATO_PIANO_LABELS[p.stato]}
            </span>
          </h1>
          <p className="text-sm text-slate-500">
            {p.clienteNome} · {p.servizioNome}
          </p>
          {/* L'OBIETTIVO (dal PED aziendale): perché si pubblica quello che
              c'è nelle righe. Si scrive una volta e resta sul piano. */}
          <input
            defaultValue={p.obiettivo ?? ""}
            onBlur={(e) =>
              updatePiano(p.id, { obiettivo: e.target.value.trim() || undefined })
            }
            placeholder="Obiettivo: lead generation, visibilità…"
            className="mt-1 w-full max-w-md rounded-md border border-slate-200 bg-white px-2 py-1 text-xs text-slate-700"
          />
        </div>
        <Link
          href="/piani"
          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-1.5 text-sm font-medium text-slate-600 hover:bg-slate-50"
        >
          <ArrowLeft className="h-4 w-4" /> Torna all&apos;elenco
        </Link>
      </div>

      {/* LE TAPPE, quelle vere del giro: si vedono sempre, così si sa quanto
          tempo resta prima di mandarlo e prima che il mese cominci. */}
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-[11px] text-amber-900">
        <span>
          Da mandare entro <strong>{fmt(p.scadenzaInvio)}</strong>
        </span>
        <span>
          OK del cliente entro <strong>{fmt(p.scadenzaOk)}</strong>
        </span>
        <span>
          Definitivo il <strong>{fmt(p.scadenzaPiano)}</strong>
        </span>
        {giro?.scadenza && (
          <span className="text-amber-700/80">
            (i lavori del mese entro {fmt(giro.scadenza)})
          </span>
        )}
      </div>

      {/* AZIONI del giro col cliente */}
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={() => addRigaPiano(p.id)}
          className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-blue-700"
        >
          <Plus className="h-3.5 w-3.5" /> Aggiungi riga
        </button>
        {/* Il PDF da mandare al cliente: stessa tabella, più le caselle da
            spuntare riga per riga e quella finale su tutto il piano. */}
        <a
          href={`/stampa-piano?id=${p.id}`}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
        >
          <FileDown className="h-3.5 w-3.5" /> Scarica PDF
        </a>
        {/* L'Excel per chi preferisce rispondere scrivendo nel file: uguale
            al PDF ma protetto, con libere solo le colonne del cliente. */}
        <ScaricaExcel piano={p} />
        <button
          type="button"
          onClick={() => segnaInviato(p.id)}
          disabled={p.righe.length === 0}
          className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-medium text-white hover:bg-slate-800 disabled:opacity-40"
        >
          <Send className="h-3.5 w-3.5" />
          {p.inviatoAt ? "Manda di nuovo" : "Manda al cliente"}
        </button>
        {p.stato !== "bozza" && (
          <>
            <button
              type="button"
              onClick={arrivatoOk}
              className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-1.5 text-xs font-medium text-emerald-700 hover:bg-emerald-100"
            >
              <Check className="h-3.5 w-3.5" /> È arrivato l&apos;OK
            </button>
            <button
              type="button"
              onClick={() => segnaDaRivedere(p.id, noteCliente || undefined)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-amber-200 bg-amber-50 px-3 py-1.5 text-xs font-medium text-amber-800 hover:bg-amber-100"
            >
              <Undo2 className="h-3.5 w-3.5" /> Chiede modifiche
            </button>
          </>
        )}
        {p.inviatoAt && (
          <span className="text-[11px] text-slate-400">
            mandato il {fmt(p.inviatoAt)}
            {p.giriDiModifiche > 0 && ` · ${p.giriDiModifiche} giri di modifiche`}
            {pianoOk(p) && p.approvatoAt && ` · approvato il ${fmt(p.approvatoAt)}`}
          </span>
        )}
      </div>
      {esitoOk && (
        <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs text-emerald-800">
          ✓ Piano approvato: la sezione «Piano» del giro si è spuntata da sola
          e {esitoOk}.
        </div>
      )}
      {/* gli indicatori che stavano in coda alla riga delle azioni */}
      <div className="flex flex-wrap items-center gap-2">
        {!pianoOk(p) && righeDaApprovare(p) > 0 && (
          <span className="text-[11px] font-medium text-amber-700">
            {righeDaApprovare(p) === 1
              ? "1 riga in attesa di ok"
              : `${righeDaApprovare(p)} righe in attesa di ok`}
          </span>
        )}
      </div>

      {/* LA TABELLA — colonne del file dell'utente, senza i doppioni. Scorre
          in orizzontale: la pagina non si allarga. */}
      <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
        <table className="w-full min-w-[900px] text-[10px]">
          <thead className="bg-slate-50 text-[9px] uppercase tracking-wide text-slate-400">
            <tr>
              <th className="w-[68px] px-1.5 py-1 text-left font-medium">Giorno</th>
              <th className="w-24 px-1.5 py-1 text-left font-medium">Argomento</th>
              <th className="px-1.5 py-1 text-left font-medium">Contenuto</th>
              <th className="w-32 px-1.5 py-1 text-left font-medium">Materiale</th>
              <th className="w-24 px-1.5 py-1 text-left font-medium">Tipologia</th>
              <th className="w-28 px-1.5 py-1 text-left font-medium">Canali</th>
              <th className="w-24 px-1.5 py-1 text-left font-medium">Stato</th>
              <th className="w-32 px-1.5 py-1 text-left font-medium">Note</th>
              <th className="w-6 px-1 py-1" />
            </tr>
          </thead>
          <tbody>
            {p.righe.length === 0 && (
              <tr>
                <td
                  colSpan={9}
                  className="px-3 py-8 text-center text-slate-400"
                >
                  Piano vuoto: aggiungi la prima riga.
                </td>
              </tr>
            )}
            {p.righe.map((r) => (
              <tr key={r.id} className="border-t border-slate-100 align-top">
                <td className="px-1.5 py-1">
                  {/* il giorno della settimana non si scrive: si ricava */}
                  <input
                    type="date"
                    value={perInput(r.data)}
                    onChange={(e) =>
                      set(r.id, {
                        data: e.target.value
                          ? new Date(e.target.value).toISOString()
                          : undefined,
                      })
                    }
                    className="input px-1 py-0.5 text-[10px]"
                  />
                  {r.data && (
                    <span className="mt-0.5 block text-[10px] uppercase text-slate-400">
                      {new Date(r.data).toLocaleDateString("it-IT", {
                        weekday: "short",
                      })}
                    </span>
                  )}
                </td>
                <td className="px-1.5 py-1">
                  <input
                    list="argomenti-piano"
                    value={r.argomento ?? ""}
                    onChange={(e) =>
                      set(r.id, { argomento: e.target.value || undefined })
                    }
                    placeholder="—"
                    className="input px-1 py-0.5 text-[10px]"
                  />
                </td>
                <td className="px-1.5 py-1">
                  {/* UN contenuto solo: le varianti per canale si aggiungono
                      solo se un canale vuole un testo suo */}
                  <textarea
                    value={r.contenuto ?? ""}
                    onChange={(e) =>
                      set(r.id, { contenuto: e.target.value || undefined })
                    }
                    rows={2}
                    placeholder="Il testo del contenuto…"
                    className="input resize-y px-1 py-0.5 text-[10px] leading-snug"
                  />
                </td>
                <td className="px-1.5 py-1">
                  {/* SOLO IL LINK: il materiale sta nelle cartelle SharePoint
                      del cliente, dentro al CRM non entra nessun file */}
                  <input
                    value={r.linkMedia ?? ""}
                    onChange={(e) =>
                      set(r.id, { linkMedia: e.target.value || undefined })
                    }
                    placeholder="Incolla il link SharePoint"
                    className="input px-1 py-0.5 text-[10px]"
                  />
                  <input
                    value={r.nomeMedia ?? ""}
                    onChange={(e) =>
                      set(r.id, { nomeMedia: e.target.value || undefined })
                    }
                    placeholder="nome del file"
                    className="input mt-1 px-1 py-0.5 text-[10px]"
                  />
                  {r.linkMedia && (
                    <a
                      href={r.linkMedia}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="mt-0.5 inline-flex items-center gap-1 text-[10px] font-medium text-blue-700 hover:underline"
                    >
                      <ExternalLink className="h-3 w-3" /> apri
                    </a>
                  )}
                </td>
                <td className="px-1.5 py-1">
                  <select
                    value={r.tipologia ?? ""}
                    onChange={(e) =>
                      set(r.id, { tipologia: e.target.value || undefined })
                    }
                    className="input px-1 py-0.5 text-[10px]"
                  >
                    <option value="">—</option>
                    {TIPOLOGIE_POST.map((t) => (
                      <option key={t} value={t}>
                        {t}
                      </option>
                    ))}
                  </select>
                </td>
                <td className="px-1.5 py-1">
                  <div className="flex flex-wrap gap-1">
                    {CANALI.map((c) => {
                      const on = (r.canali ?? []).includes(c);
                      return (
                        <button
                          key={c}
                          type="button"
                          onClick={() =>
                            set(r.id, {
                              canali: on
                                ? (r.canali ?? []).filter((x) => x !== c)
                                : [...(r.canali ?? []), c],
                            })
                          }
                          className={cn(
                            "rounded-full border px-1 py-px text-[9px] font-medium",
                            on
                              ? "border-slate-900 bg-slate-900 text-white"
                              : "border-slate-200 bg-white text-slate-500",
                          )}
                        >
                          {c}
                        </button>
                      );
                    })}
                  </div>
                </td>
                <td className="px-1.5 py-1">
                  <select
                    value={r.stato}
                    onChange={(e) =>
                      set(r.id, {
                        stato: e.target.value as RigaPiano["stato"],
                        ...(e.target.value === "pubblicato"
                          ? { pubblicatoAt: new Date().toISOString() }
                          : {}),
                        ...(e.target.value === "programmato"
                          ? { programmatoAt: new Date().toISOString() }
                          : {}),
                      })
                    }
                    className={cn(
                      "w-full rounded-full border-0 px-1.5 py-0.5 text-[9px] font-medium",
                      STATO_RIGA_BADGE[r.stato],
                    )}
                  >
                    {STATI_RIGA.map((s) => (
                      <option key={s} value={s}>
                        {STATO_RIGA_LABELS[s]}
                      </option>
                    ))}
                  </select>
                </td>
                <td className="px-1.5 py-1">
                  <input
                    value={r.note ?? ""}
                    onChange={(e) =>
                      set(r.id, { note: e.target.value || undefined })
                    }
                    placeholder="note"
                    className="input px-1 py-0.5 text-[10px]"
                  />
                  {/* Le note le scriviamo noi oppure ce le rimanda il
                      cliente: stessa colonna, il colore dice da chi arriva. */}
                  {r.noteCliente && (
                    <span className="mt-0.5 block rounded bg-amber-50 px-1 py-0.5 text-[9px] leading-snug text-amber-800">
                      Cliente: {r.noteCliente}
                    </span>
                  )}
                </td>
                <td className="px-1 py-1.5">
                  <button
                    type="button"
                    onClick={() => removeRigaPiano(p.id, r.id)}
                    aria-label="Togli la riga"
                    title="Togli la riga"
                    className="rounded p-1 text-slate-300 hover:bg-red-50 hover:text-red-600"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {/* l'elenco degli argomenti è un suggerimento, non una gabbia: si può
          scrivere un argomento nuovo */}
      <datalist id="argomenti-piano">
        {ARGOMENTI.map((a) => (
          <option key={a} value={a} />
        ))}
      </datalist>

      {/* Nota generale del cliente */}
      <label className="block">
        <span className="mb-1 block text-xs font-medium text-slate-500">
          Osservazioni del cliente su tutto il piano
        </span>
        <textarea
          value={noteCliente}
          onChange={(e) => setNoteCliente(e.target.value)}
          onBlur={() =>
            updatePiano(p.id, { noteCliente: noteCliente || undefined })
          }
          rows={2}
          placeholder="Quello che ci ha scritto rispondendo…"
          className="input resize-none text-xs"
        />
      </label>
    </div>
  );
}

// ── SALVA IN EXCEL ──────────────────────────────────────────────────────
// Il piano vive nel localStorage, quindi il file lo costruisce il server
// (exceljs, che sa proteggere le celle) partendo dal piano spedito qui.
// Del file scaricato è scrivibile SOLO quello che riguarda il cliente:
// le colonne OK e Note del cliente e il riquadro «Approvo tutto il piano».
function ScaricaExcel({ piano }: { piano: Piano }) {
  const [stato, setStato] = useState<"fermo" | "preparo" | "errore">("fermo");

  const scarica = async () => {
    setStato("preparo");
    try {
      const risposta = await fetch("/api/piani/excel", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(piano),
      });
      if (!risposta.ok) throw new Error(String(risposta.status));
      const blob = await risposta.blob();
      // il nome del file lo decide il server: si legge dall'intestazione
      const disp = risposta.headers.get("Content-Disposition") ?? "";
      const trovato = /filename\*=UTF-8''([^;]+)/.exec(disp);
      const nome = trovato
        ? decodeURIComponent(trovato[1])
        : `Piano ${piano.mese}.xlsx`;
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = nome;
      a.click();
      URL.revokeObjectURL(url);
      setStato("fermo");
    } catch {
      setStato("errore");
    }
  };

  return (
    <button
      type="button"
      onClick={scarica}
      disabled={stato === "preparo"}
      title="Foglio protetto: il cliente può scrivere solo OK e Note"
      className={cn(
        "inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium",
        stato === "errore"
          ? "border-red-200 bg-red-50 text-red-700"
          : "border-slate-300 text-slate-700 hover:bg-slate-50",
        stato === "preparo" && "opacity-60",
      )}
    >
      <FileSpreadsheet className="h-3.5 w-3.5" />
      {stato === "preparo"
        ? "Preparo…"
        : stato === "errore"
          ? "Non sono riuscito: riprova"
          : "Scarica Excel"}
    </button>
  );
}
