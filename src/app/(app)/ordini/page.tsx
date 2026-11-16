"use client";

// 📦 ORDINI FORNITORI (14/11/2026, richiesta dell'utente: «una zona che serve
// a me per creare le richieste ordine del fornitore»).
//
// L'elenco degli ordini «FSW» e, entrando, la scheda dell'ordine: fornitore
// (un'azienda dell'anagrafica), per quale cliente serve, le voci con data,
// consegna e importo, IVA, pagamento, nota, ProFast, stato. Il PDF esce in
// due vesti (blocco 134): «Richiesta d'offerta» (prezzi in bianco o proposti
// da Scalaweb) e «Conferma d'ordine»; quella giusta per il momento è già
// evidenziata. «Scarica PDF»
// lo impagina come il modello cartaceo, con timbro e firma di Scalaweb
// (si caricano in Super Admin › Ordini fornitori, con i testi fissi).
//
// L'ORDINE NASCE DAL PREVENTIVO (stesso giorno): «Nuovo ordine» chiede
// prima a quale preventivo mandato al cliente è legato (o «senza
// preventivo»); la scheda mostra il preventivo, la sua voce e quanto resta
// del preventivo tolti gli ordini ai fornitori. Il costo dell'ordine entra
// da solo nei report economici (vedi `allineaCostoOrdine`).
//
// Regole di casa: scheda aperta = elenco nascosto; si salva col pulsante;
// niente finestre di conferma del browser.
import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  ClipboardList,
  Download,
  Plus,
  Trash2,
  TriangleAlert,
} from "lucide-react";
import { useRole } from "@/components/role-context";
import { ListaTabella, type Colonna } from "@/components/lista-tabella";
import { ComboAzienda } from "@/components/combo-azienda";
import { ComboRicerca } from "@/components/combo-ricerca";
import {
  STATO_PREV_LABELS,
  statoPreventivo,
  useArchivioPreventivi,
  type PreventivoInviato,
} from "@/lib/archivio-preventivi-store";
import { imponibileRiga, totaliPreventivo } from "@/lib/preventivo-store";
import { formattaCodice, useNumeri } from "@/lib/progressivi-store";
import { BottoneSalva } from "@/components/bottone-salva";
import {
  relazioneDi,
  spostaInZona,
  useContatti,
  type Contatto,
} from "@/lib/contatti-store";
import {
  MAX_RATE,
  PAGAMENTI,
  PAGAMENTO_LABEL,
  numeroRate,
  piuMesi,
  problemaRateOrdine,
  rateDellOrdine,
  rateUguali,
  METODO_DI_BASE,
  QUANDO_CANONE,
  QUANDO_RATA,
  QUANDO_RATE,
  RATE_PRONTE,
  type QuandoRata,
  type RataOrdine,
  pianoPagamenti,
  testoPagamento,
  valoreOrdine,
  vociDelPreventivo,
  STATI_ORDINE,
  STATO_ORDINE_COLORE,
  STATO_ORDINE_LABEL,
  statoDi,
  codiceOrdine,
  condizionato,
  cosaOrdine,
  creaOrdine,
  imponibileOrdine,
  ivaOrdine,
  nuovaVoce,
  ordineAttivo,
  preventivoRifiutato,
  salvaOrdine,
  testiModello,
  togliOrdine,
  totaleOrdine,
  useModelloOrdine,
  useOrdini,
  type Ordine,
  type Pagamento,
  type StatoOrdine,
  type DocumentoOrdine,
  type VoceOrdine,
} from "@/lib/ordini-store";
import { useImpostazioni } from "@/lib/impostazioni-store";
import { METODI_PREDEFINITI } from "@/lib/modalita-pagamento-store";
import { cn } from "@/lib/utils";

const eur = (n: number) =>
  `${n.toLocaleString("it-IT", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} €`;

/** "2026-11-14" → "14/11/2026" */
const dataIt = (g?: string) => (g ? g.split("-").reverse().join("/") : "");

const nomeDi = (a?: Contatto) => (a ? a.azienda || a.nome : "");

/** L'indirizzo di fatturazione: la sede legale, se no l'indirizzo operativo. */
function indirizzoDi(a: Contatto): string {
  const citta = [a.sedeCap, a.sedeCitta].filter(Boolean).join(" ");
  const sede = [a.sedeVia, citta, a.sedeProvincia ? `(${a.sedeProvincia})` : ""]
    .filter(Boolean)
    .join(" ");
  if (sede.trim()) return sede;
  if (a.indirizzo?.trim()) return a.indirizzo;
  return [a.via, [a.cap, a.citta].filter(Boolean).join(" "), a.provincia ? `(${a.provincia})` : ""]
    .filter(Boolean)
    .join(" ");
}

/** Cosa manca sulla scheda del fornitore per un ordine completo. */
function datiMancanti(a: Contatto): string[] {
  const out: string[] = [];
  if (!a.partitaIva && !a.codiceFiscale) out.push("partita IVA o codice fiscale");
  if (!indirizzoDi(a)) out.push("indirizzo di fatturazione");
  if (!a.pecFatturazione && !a.email) out.push("email o PEC");
  if (!a.iban) out.push("IBAN");
  return out;
}

const STATI_CONSEGNATI: StatoOrdine[] = ["consegnato", "fatturato", "pagato"];

const imponibilePrev = (p: PreventivoInviato) => totaliPreventivo(p.righe, p.scontoPct ?? 0).imponibile;

/** I preventivi a cui legare un ordine, col loro numero (PREV-0012). */
function usePreventiviOrdine() {
  const preventivi = useArchivioPreventivi();
  const perNumeri = useMemo(
    () => preventivi.map((p) => ({ id: p.id, createdAt: p.data })),
    [preventivi],
  );
  const numeri = useNumeri("preventivi", perNumeri);
  const codice = (p?: PreventivoInviato) =>
    p ? formattaCodice("preventivi", numeri[p.id]) + (p.numeroVecchio ? ` (${p.numeroVecchio})` : "") : "";
  // anche quelli da finire: l'offerta del fornitore serve proprio a
  // sistemare le cifre prima di mandare il preventivo (14/11/2026)
  const opzioni = [...preventivi]
    .sort((a, b) => (b.data || "").localeCompare(a.data || ""))
    .map((p) => ({
      id: p.id,
      label: `${codice(p)} · ${p.cliente || "senza cliente"} · ${eur(imponibilePrev(p))} · ${STATO_PREV_LABELS[statoPreventivo(p)]}`,
    }));
  const trova = (id?: string) => (id ? preventivi.find((p) => p.id === id) : undefined);
  return { preventivi, opzioni, codice, trova };
}
type PreventiviOrdine = ReturnType<typeof usePreventiviOrdine>;

export default function OrdiniPage() {
  const { role } = useRole();
  const ordini = useOrdini();
  const contatti = useContatti();
  const [apertoId, setApertoId] = useState<string | null>(null);
  const aperto = ordini.find((o) => o.id === apertoId) ?? null;

  const inFila = useMemo(() => [...ordini].sort((a, b) => b.numero - a.numero), [ordini]);
  const azienda = (id?: string) => contatti.find((c) => c.id === id);
  const prev = usePreventiviOrdine();
  // la scelta del preventivo prima di creare l'ordine: null = chiusa
  const [scelta, setScelta] = useState<string | null>(null);

  // dal preventivo (?nuovo=<id>) si arriva con la scelta già fatta; dai
  // costi della commessa (?apri=<id>) si apre l'ordine
  useEffect(() => {
    const t = setTimeout(() => {
      const q = new URLSearchParams(window.location.search);
      const apri = q.get("apri");
      const nuovoPer = q.get("nuovo");
      if (apri) setApertoId(apri);
      else if (nuovoPer) setScelta(nuovoPer);
      if (apri || nuovoPer) window.history.replaceState(null, "", "/ordini");
    }, 0);
    return () => clearTimeout(t);
  }, []);

  if (role !== "admin") {
    return (
      <div className="rounded-xl border border-dashed border-slate-200 px-4 py-12 text-center text-sm text-slate-400">
        Gli ordini ai fornitori li vede solo la Proprietà.
      </div>
    );
  }

  const nuovo = () => setScelta("");

  /** Crea l'ordine legato al preventivo scelto (o a nessuno). */
  const creaDa = (preventivoId?: string) => {
    const p = prev.trova(preventivoId);
    const o = creaOrdine(
      p ? { preventivoId: p.id, aziendaId: p.contattoId, aziendaNome: p.cliente } : {},
    );
    setScelta(null);
    setApertoId(o.id);
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const colonne: Colonna<Ordine>[] = [
    {
      key: "numero",
      label: "N.",
      larghezza: "w-28",
      filtro: (o) => codiceOrdine(o),
      ordina: (o) => o.numero,
      render: (o) => (
        <button
          type="button"
          onClick={() => setApertoId(o.id)}
          className="font-medium text-blue-700 hover:underline"
        >
          {codiceOrdine(o)}
        </button>
      ),
    },
    {
      key: "data",
      label: "Data",
      larghezza: "w-28",
      ordina: (o) => o.data,
      render: (o) => dataIt(o.data),
    },
    {
      key: "fornitore",
      label: "Fornitore",
      filtro: (o) => nomeDi(azienda(o.fornitoreId)) || o.fornitoreNome || "",
      render: (o) => nomeDi(azienda(o.fornitoreId)) || o.fornitoreNome || <span className="text-slate-400">—</span>,
    },
    {
      key: "cosa",
      label: "Cosa",
      filtro: (o) => cosaOrdine(o),
      render: (o) => <span className="line-clamp-1 text-slate-600">{cosaOrdine(o) || "—"}</span>,
    },
    {
      key: "preventivo",
      label: "Preventivo",
      larghezza: "w-28",
      filtro: (o) => prev.codice(prev.trova(o.preventivoId)),
      render: (o) => prev.codice(prev.trova(o.preventivoId)) || <span className="text-slate-400">—</span>,
    },
    {
      key: "cliente",
      label: "Per il cliente",
      filtro: (o) => nomeDi(azienda(o.aziendaId)) || o.aziendaNome || "",
      render: (o) => nomeDi(azienda(o.aziendaId)) || o.aziendaNome || <span className="text-slate-400">—</span>,
    },
    {
      key: "importo",
      label: "Importo + IVA",
      larghezza: "w-44",
      ordina: (o) => imponibileOrdine(o),
      render: (o) => (
        <span className="tabular-nums">
          {eur(imponibileOrdine(o))}
          {o.pagamento === "mensile" ? (
            <span className="text-xs text-slate-500"> al mese × {numeroRate(o)}</span>
          ) : o.pagamento === "rate" ? (
            <span className="text-xs text-slate-500"> in {numeroRate(o)} rate</span>
          ) : null}
        </span>
      ),
    },
    {
      key: "stato",
      label: "Stato",
      larghezza: "w-28",
      filtro: (o) => STATO_ORDINE_LABEL[statoDi(o)],
      render: (o) => (
        <span className={cn("rounded-full px-2 py-0.5 text-xs font-medium", STATO_ORDINE_COLORE[o.stato])}>
          {STATO_ORDINE_LABEL[o.stato]}
        </span>
      ),
    },
  ];

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="flex items-center gap-2 text-2xl font-semibold text-slate-900">
            <ClipboardList className="h-6 w-6" /> Ordini fornitori
          </h1>
          <p className="text-sm text-slate-500">
            {aperto
              ? `Ordine ${codiceOrdine(aperto)}`
              : "Le richieste d'ordine ai fornitori, col PDF da firmare e mandare."}
          </p>
        </div>
        {!aperto && scelta === null && (
          <button
            type="button"
            onClick={nuovo}
            className="inline-flex items-center gap-1.5 rounded-md bg-slate-900 px-3 py-2 text-sm font-medium text-white hover:bg-slate-700"
          >
            <Plus className="h-4 w-4" /> Nuovo ordine
          </button>
        )}
      </div>

      {aperto ? (
        <SchedaOrdine
          key={aperto.id}
          ordine={aperto}
          ordini={ordini}
          contatti={contatti}
          prev={prev}
          onChiudi={() => setApertoId(null)}
        />
      ) : scelta !== null ? (
        <SceltaPreventivo
          prev={prev}
          iniziale={scelta}
          onCrea={creaDa}
          onAnnulla={() => setScelta(null)}
        />
      ) : (
        <ListaTabella
          righe={inFila}
          colonne={colonne}
          onApri={(o) => setApertoId(o.id)}
          vuoto="Nessun ordine ancora: «Nuovo ordine» crea il FSW 0045/2026."
        />
      )}
    </div>
  );
}

/** «A quale preventivo è legato?»: la domanda prima di creare l'ordine. */
function SceltaPreventivo({
  prev,
  iniziale,
  onCrea,
  onAnnulla,
}: {
  prev: PreventiviOrdine;
  iniziale: string;
  onCrea: (preventivoId?: string) => void;
  onAnnulla: () => void;
}) {
  const [id, setId] = useState(iniziale);
  const p = prev.trova(id);
  return (
    <div className="max-w-2xl space-y-3 rounded-lg border border-slate-200 bg-white p-4">
      <div>
        <h2 className="text-base font-semibold text-slate-900">A quale preventivo è legato questo ordine?</h2>
        <p className="mt-1 text-xs text-slate-500">
          Scegli il preventivo del cliente per cui serve il lavoro del fornitore, anche se non è
          ancora accettato o è ancora da finire. Così ordine e preventivo restano collegati e,
          quando il cliente accetta, l&apos;importo dell&apos;ordine entra da solo fra i costi di quel
          preventivo (margine della commessa, Redditività, conto del cliente).
        </p>
      </div>
      <ComboRicerca
        ariaLabel="Preventivo"
        valore={id}
        opzioni={prev.opzioni}
        onChange={setId}
        placeholder="Scrivi il numero o il cliente…"
        etichettaVuoto="— scegli il preventivo —"
      />
      {p && (
        <p className="text-xs text-slate-600">
          Cliente: <b>{p.cliente || "—"}</b> · imponibile del preventivo <b>{eur(imponibilePrev(p))}</b>
        </p>
      )}
      {p && statoPreventivo(p) !== "accettato" && (
        <p className="rounded-md bg-amber-50 px-2 py-1.5 text-xs text-amber-800">
          Il preventivo non è ancora accettato: l&apos;ordine sarà <b>condizionato</b>. Nel PDF
          comparirà che Scalaweb lo accetta e lo mette in produzione solo se il cliente accetta il
          preventivo, e il costo entrerà nei report solo dopo l&apos;accettazione.
        </p>
      )}
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          disabled={!p}
          onClick={() => onCrea(id)}
          className="rounded-md bg-slate-900 px-3 py-1.5 text-sm font-medium text-white hover:bg-slate-700 disabled:opacity-40"
        >
          Crea l&apos;ordine per questo preventivo
        </button>
        <button
          type="button"
          onClick={() => onCrea(undefined)}
          className="rounded-md border border-slate-300 px-3 py-1.5 text-sm text-slate-700 hover:bg-slate-50"
        >
          Senza preventivo
        </button>
        <button type="button" onClick={onAnnulla} className="text-sm text-slate-500 hover:underline">
          Annulla
        </button>
      </div>
      <p className="text-xs text-slate-400">
        «Senza preventivo»: per un acquisto interno di Scalaweb. Il preventivo si può sempre
        aggiungere o cambiare dalla scheda dell&apos;ordine.
      </p>
    </div>
  );
}

/** Il preventivo e quanto ne resta tolti gli ordini ai fornitori legati. */
function RiepilogoPreventivo({
  p,
  codice,
  ordini,
  questo,
}: {
  p: PreventivoInviato;
  codice: string;
  ordini: Ordine[];
  questo: Ordine;
}) {
  // l'ordine aperto conta con le modifiche non ancora salvate
  const legati = ordini
    .filter((o) => o.id !== questo.id)
    .concat(questo)
    .filter((o) => o.preventivoId === p.id && ordineAttivo(o));
  const venduto = imponibilePrev(p);
  const ordinato = legati.reduce((t, o) => t + imponibileOrdine(o), 0);
  const resta = venduto - ordinato;
  const pct = venduto > 0 ? Math.round((resta / venduto) * 100) : null;
  const accettato = statoPreventivo(p) === "accettato";
  return (
    <div className="rounded-lg border border-slate-200 bg-slate-50 p-3 text-sm">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="font-medium text-slate-800">
          {codice} · {p.cliente} · {STATO_PREV_LABELS[statoPreventivo(p)]}
        </span>
        <Link href={`/preventivi?apri=${p.id}`} className="text-xs text-blue-700 hover:underline">
          Apri il preventivo
        </Link>
      </div>
      <div className="mt-2 grid grid-cols-3 gap-2">
        <div>
          <p className="text-[10px] uppercase tracking-wide text-slate-500">Preventivo (netto)</p>
          <p className="font-semibold tabular-nums">{eur(venduto)}</p>
        </div>
        <div>
          <p className="text-[10px] uppercase tracking-wide text-slate-500">
            Ordini ai fornitori ({legati.length})
          </p>
          <p className="font-semibold tabular-nums text-amber-800">− {eur(ordinato)}</p>
        </div>
        <div>
          <p className="text-[10px] uppercase tracking-wide text-slate-500">
            {accettato ? "Resta, prima delle ore" : "Margine previsto"}
          </p>
          <p className={cn("font-semibold tabular-nums", resta < 0 ? "text-red-700" : "text-emerald-800")}>
            {eur(resta)}
            {pct != null ? ` (${pct}%)` : ""}
          </p>
        </div>
      </div>
      {!accettato && (
        <p className="mt-2 text-[11px] text-slate-500">
          Preventivo non ancora accettato: gli ordini sono condizionati e il loro costo entra nei
          report solo quando il cliente accetta. Se cambi le cifre del preventivo, il margine qui
          si aggiorna.
        </p>
      )}
      {legati.some((o) => o.pagamento === "mensile") && (
        <p className="mt-1 text-[11px] text-slate-500">
          Gli ordini a pagamento mensile contano qui per un mese, come i prezzi mensili del
          preventivo. Nei report entrano mese per mese.
        </p>
      )}
    </div>
  );
}

/**
 * LE VOCI DEL PREVENTIVO CHE FA IL FORNITORE (16/11/2026, richiesta
 * dell'utente: «una selezione multipla di voci sul preventivo in modo che un
 * fornitore possa fare tutto o solo alcuni servizi»). Una casella per voce:
 * spuntarla porta la voce fra «Cosa si ordina» (col nome, l'importo lo si
 * scrive: è il prezzo del fornitore, non quello del cliente); toglierla la
 * leva da lì se l'importo è ancora a zero. Accanto a ogni voce il suo prezzo
 * nel preventivo e gli altri ordini che già la coprono.
 */
function VociDelPreventivoScelte({
  p,
  c,
  ordini,
  onCambia,
}: {
  p: PreventivoInviato;
  c: Ordine;
  ordini: Ordine[];
  onCambia: (rigaIds: string[], voci: VoceOrdine[]) => void;
}) {
  const righe = p.righe.filter((r): r is typeof r & { id: string } => !!r.id);
  const scelte = new Set(vociDelPreventivo(c));
  const fattore = 1 - (p.scontoPct ?? 0) / 100;
  const prezzo = (r: (typeof righe)[number]) => imponibileRiga(r) * fattore;
  // gli altri ordini attivi su questo preventivo, voce per voce
  const altri = ordini.filter((o) => o.id !== c.id && o.preventivoId === p.id && ordineAttivo(o));
  const giaIn = (id: string) => altri.filter((o) => vociDelPreventivo(o).includes(id)).map(codiceOrdine);

  const cambia = (nuove: Set<string>) => {
    let voci = [...c.voci];
    for (const r of righe) {
      const dentro = voci.some((v) => v.rigaId === r.id);
      if (nuove.has(r.id) && !dentro) {
        const nuova: VoceOrdine = { ...nuovaVoce(), descrizione: r.nome, rigaId: r.id };
        // la voce vuota di partenza si riusa
        const vuota = voci.findIndex((v) => !v.rigaId && !v.descrizione.trim() && !v.importo);
        if (vuota >= 0) voci[vuota] = { ...nuova, data: voci[vuota].data };
        else voci.push(nuova);
      } else if (!nuove.has(r.id) && dentro) {
        // a zero si toglie, con un importo resta (si stacca solo dalla voce)
        voci = voci.flatMap((v) =>
          v.rigaId !== r.id ? [v] : v.importo ? [{ ...v, rigaId: undefined }] : [],
        );
      }
    }
    if (voci.length === 0) voci = [nuovaVoce()];
    onCambia(
      righe.filter((r) => nuove.has(r.id)).map((r) => r.id),
      voci,
    );
  };
  const tocca = (id: string) => {
    const n = new Set(scelte);
    if (n.has(id)) n.delete(id);
    else n.add(id);
    cambia(n);
  };

  const venduto = righe.filter((r) => scelte.has(r.id)).reduce((t, r) => t + prezzo(r), 0);
  const questo = imponibileOrdine(c);

  return (
    <div className="space-y-1 rounded-md border border-slate-200 p-2">
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-xs font-medium text-slate-600">Quali voci del preventivo fa il fornitore</span>
        <span className="flex-1" />
        <button
          type="button"
          onClick={() => cambia(new Set(righe.map((r) => r.id)))}
          className="text-xs text-blue-700 hover:underline"
        >
          Tutte
        </button>
        <button type="button" onClick={() => cambia(new Set())} className="text-xs text-slate-500 hover:underline">
          Nessuna
        </button>
      </div>
      {righe.length === 0 ? (
        <p className="text-xs text-slate-400">Il preventivo non ha voci.</p>
      ) : (
        <ul className="max-h-56 space-y-0.5 overflow-y-auto">
          {righe.map((r) => {
            const gia = giaIn(r.id);
            return (
              <li key={r.id}>
                <label className="flex cursor-pointer items-start gap-2 rounded px-1 py-0.5 text-sm hover:bg-slate-50">
                  <input type="checkbox" checked={scelte.has(r.id)} onChange={() => tocca(r.id)} className="mt-1" />
                  <span className="min-w-0 flex-1">
                    <span className="text-slate-800">{r.nome}</span>
                    {gia.length > 0 && (
                      <span className="ml-1.5 rounded bg-amber-50 px-1 text-[11px] text-amber-800">
                        già in {gia.join(", ")}
                      </span>
                    )}
                  </span>
                  <span className="shrink-0 text-xs tabular-nums text-slate-500">{eur(prezzo(r))}</span>
                </label>
              </li>
            );
          })}
        </ul>
      )}
      <p className="text-xs text-slate-500">
        {scelte.size === 0 ? (
          "Nessuna voce spuntata: l'ordine vale per tutta la commessa."
        ) : (
          <>
            {scelte.size === righe.length ? "Tutte le voci" : `${scelte.size} ${scelte.size === 1 ? "voce" : "voci"} su ${righe.length}`}
            : <b>{eur(venduto)}</b> nel preventivo · questo ordine <b>{eur(questo)}</b>
            {c.pagamento === "mensile" ? " al mese" : ""} ·{" "}
            <span className={venduto - questo < 0 ? "text-red-700" : "text-emerald-800"}>
              resta {eur(venduto - questo)}
            </span>
          </>
        )}
      </p>
    </div>
  );
}

/** I metodi di pagamento: quelli di partenza più quelli scritti in Super
 *  Admin (lo stesso elenco delle modalità dei preventivi). */
function useMetodiPagamento(): string[] {
  const imp = useImpostazioni();
  const scritti = (imp.metodiPagamento ?? "")
    .split("\n")
    .map((x) => x.trim())
    .filter(Boolean);
  return [...new Set([...METODI_PREDEFINITI, ...scritti])];
}

/** Una rata: (percentuale), quando, (giorni o data), metodo, importo. */
function RigaRata({
  n,
  r,
  quandi,
  metodi,
  importo,
  dataStimata,
  conPct,
  onCambia,
  onTogli,
}: {
  n?: number;
  r: RataOrdine;
  quandi: QuandoRata[];
  metodi: string[];
  importo?: number;
  dataStimata?: string;
  conPct: boolean;
  onCambia: (patch: Partial<RataOrdine>) => void;
  onTogli?: () => void;
}) {
  const piccolo = "rounded-md border border-slate-300 px-1.5 py-1 text-sm";
  const elenco = metodi.includes(r.metodo) || !r.metodo ? metodi : [...metodi, r.metodo];
  return (
    <div className="flex flex-wrap items-center gap-1.5">
      {n != null && <span className="w-6 text-right text-xs font-medium text-slate-500">{n}ª</span>}
      {conPct && (
        <label className="flex items-center gap-0.5">
          <input
            type="number"
            min={0}
            max={100}
            step="0.01"
            value={Number.isFinite(r.pct) ? r.pct : 0}
            onChange={(e) => onCambia({ pct: Number(e.target.value) || 0 })}
            aria-label="Percentuale della rata"
            className={cn(piccolo, "w-20 text-right tabular-nums")}
          />
          <span className="text-sm text-slate-500">%</span>
        </label>
      )}
      <select
        value={r.quando}
        onChange={(e) => {
          const quando = e.target.value as QuandoRata;
          onCambia({
            quando,
            ...(quando === "giorni_fattura" && !r.giorni ? { giorni: 30 } : {}),
            ...(quando === "data" && !r.data && dataStimata ? { data: dataStimata } : {}),
          });
        }}
        aria-label="Quando si paga"
        className={piccolo}
      >
        {quandi.map((q) => (
          <option key={q} value={q}>
            {q === "giorni_fattura" ? "a giorni data fattura" : QUANDO_RATA[q]}
          </option>
        ))}
      </select>
      {r.quando === "giorni_fattura" && (
        <label className="flex items-center gap-1 text-sm text-slate-600">
          a
          <input
            type="number"
            min={0}
            step="1"
            list="giorni-fattura"
            value={r.giorni ?? 30}
            onChange={(e) => onCambia({ giorni: Math.max(0, Math.round(Number(e.target.value) || 0)) })}
            aria-label="Giorni dalla fattura"
            className={cn(piccolo, "w-16 text-right tabular-nums")}
          />
          giorni
        </label>
      )}
      {r.quando === "data" && (
        <input
          type="date"
          value={r.data ?? ""}
          onChange={(e) => onCambia({ data: e.target.value || undefined })}
          aria-label="Data della rata"
          className={piccolo}
        />
      )}
      <span className="text-sm text-slate-500">con</span>
      <select
        value={r.metodo}
        onChange={(e) => onCambia({ metodo: e.target.value })}
        aria-label="Metodo di pagamento"
        className={piccolo}
      >
        {elenco.map((m) => (
          <option key={m} value={m}>
            {m}
          </option>
        ))}
      </select>
      {importo != null && (
        <span className="ml-auto text-sm tabular-nums text-slate-700">
          {eur(importo)}
          {dataStimata && r.quando !== "data" && (
            <span className="ml-1 text-xs text-slate-400">≈ {dataIt(dataStimata)}</span>
          )}
        </span>
      )}
      {onTogli && (
        <button
          type="button"
          onClick={onTogli}
          title="Togli questa rata"
          className="rounded p-1 text-slate-400 hover:bg-red-50 hover:text-red-600"
        >
          <Trash2 className="h-4 w-4" />
        </button>
      )}
    </div>
  );
}

/**
 * IL PAGAMENTO (16/11/2026, richieste dell'utente): una tantum, a rate o
 * mensile rinnovabile (1–24 mesi). Ogni rata ha la sua percentuale, il
 * momento (all'ordine, a inizio lavori, alla consegna, a N giorni data
 * fattura, in una data precisa) e il metodo. Le divisioni più usate sono a
 * un clic, e «in N rate uguali» le scrive tutte una al mese.
 */
function PagamentoOrdine({
  c,
  patch,
  campo,
  etichetta,
}: {
  c: Ordine;
  patch: (p: Partial<Ordine>) => void;
  campo: string;
  etichetta: string;
}) {
  const metodi = useMetodiPagamento();
  const rate = rateDellOrdine(c);
  const piano = pianoPagamenti(c);
  const problema = problemaRateOrdine(c);
  const metodo = rate[0]?.metodo || METODO_DI_BASE;
  const dal = c.pagamentoDal || c.data;
  const scelte = PAGAMENTI.includes(c.pagamento) ? PAGAMENTI : [...PAGAMENTI, c.pagamento];
  const [aperto, setAperto] = useState(false);
  const id = () => crypto.randomUUID();

  const cambiaTipo = (p: Pagamento) => {
    if (p === "rate") patch({ pagamento: p, pianoRate: rateUguali(2, dal, metodo), rate: 2 });
    else if (p === "mensile")
      patch({
        pagamento: p,
        pianoRate: [{ id: id(), pct: 100, quando: "inizio_mese", metodo }],
        rate: c.pagamento === "mensile" ? c.rate : 12,
      });
    else patch({ pagamento: p, pianoRate: [{ id: id(), pct: 100, quando: "consegna", metodo }], rate: undefined });
  };
  /** a rate: le rate nuove (e quante sono) */
  const metti = (nuove: RataOrdine[]) => patch({ pianoRate: nuove, rate: nuove.length });
  const cambiaRata = (i: number, p: Partial<RataOrdine>) => {
    const nuove = rate.map((r, j) => (j === i ? { ...r, ...p } : r));
    if (c.pagamento === "rate") metti(nuove);
    else patch({ pianoRate: nuove });
  };
  const somma = Math.round(rate.reduce((t, r) => t + (Number(r.pct) || 0), 0) * 100) / 100;

  return (
    <div className="space-y-2 sm:col-span-2">
      <div className="grid gap-3 sm:grid-cols-3">
        <label className="block">
          <span className={etichetta}>Pagamento</span>
          <select
            value={c.pagamento}
            onChange={(e) => cambiaTipo(e.target.value as Pagamento)}
            className={cn(campo, "mt-1")}
          >
            {scelte.map((p) => (
              <option key={p} value={p}>
                {PAGAMENTO_LABEL[p]}
              </option>
            ))}
          </select>
        </label>
        {c.pagamento === "mensile" && (
          <>
            <label className="block">
              <span className={etichetta}>Per quanti mesi</span>
              <select
                value={numeroRate(c)}
                onChange={(e) => patch({ rate: Number(e.target.value) })}
                className={cn(campo, "mt-1")}
              >
                {Array.from({ length: MAX_RATE }, (_, i) => i + 1).map((k) => (
                  <option key={k} value={k}>
                    {k} {k === 1 ? "mese" : "mesi"}
                  </option>
                ))}
              </select>
            </label>
            <label className="block">
              <span className={etichetta}>Primo mese dal</span>
              <input
                type="date"
                value={dal}
                onChange={(e) => patch({ pagamentoDal: e.target.value || undefined })}
                className={cn(campo, "mt-1")}
              />
            </label>
          </>
        )}
        {c.pagamento === "rate" && (
          <>
            <label className="block">
              <span className={etichetta}>Dividi in rate uguali, una al mese</span>
              <select
                value={rate.length}
                onChange={(e) => metti(rateUguali(Number(e.target.value), dal, metodo))}
                className={cn(campo, "mt-1")}
              >
                {Array.from({ length: MAX_RATE - 1 }, (_, i) => i + 2).map((k) => (
                  <option key={k} value={k}>
                    {k} rate
                  </option>
                ))}
              </select>
            </label>
            <label className="block">
              <span className={etichetta}>Rate con la data: dal</span>
              <input
                type="date"
                value={dal}
                onChange={(e) => {
                  const nuovo = e.target.value;
                  if (!nuovo) return;
                  // le rate «in una data precisa» si spostano una al mese
                  patch({
                    pagamentoDal: nuovo,
                    pianoRate: rate.map((r, i) => (r.quando === "data" ? { ...r, data: piuMesi(nuovo, i) } : r)),
                    rate: rate.length,
                  });
                }}
                className={cn(campo, "mt-1")}
              />
            </label>
          </>
        )}
      </div>

      {c.pagamento === "rate" && (
        <div className="flex flex-wrap items-center gap-1.5 text-xs">
          <span className="text-slate-500">Pronte:</span>
          {RATE_PRONTE.map((p) => (
            <button
              key={p.nome}
              type="button"
              onClick={() => metti(p.rate.map((r) => ({ ...r, id: id(), metodo })))}
              className="rounded-full border border-slate-300 px-2 py-0.5 text-slate-700 hover:bg-slate-50"
            >
              {p.nome}
            </button>
          ))}
        </div>
      )}

      <div className="space-y-1.5 rounded-md border border-slate-200 p-2">
        {c.pagamento === "rate" ? (
          <>
            {rate.map((r, i) => (
              <RigaRata
                key={i}
                n={i + 1}
                r={r}
                quandi={QUANDO_RATE}
                metodi={metodi}
                conPct
                importo={piano[i]?.importo}
                dataStimata={piano[i]?.data}
                onCambia={(p) => cambiaRata(i, p)}
                onTogli={rate.length > 2 ? () => metti(rate.filter((_, j) => j !== i)) : undefined}
              />
            ))}
            <div className="flex flex-wrap items-center gap-3 pt-1 text-xs">
              {rate.length < MAX_RATE && (
                <button
                  type="button"
                  onClick={() =>
                    metti([
                      ...rate,
                      { id: id(), pct: Math.max(0, Math.round((100 - somma) * 100) / 100), quando: "consegna", metodo },
                    ])
                  }
                  className="inline-flex items-center gap-1 text-blue-700 hover:underline"
                >
                  <Plus className="h-3.5 w-3.5" /> Aggiungi una rata
                </button>
              )}
              <span className={cn("font-medium", somma === 100 ? "text-emerald-700" : "text-red-700")}>
                Totale {somma.toLocaleString("it-IT")}%
              </span>
            </div>
          </>
        ) : (
          rate[0] && (
            <RigaRata
              r={rate[0]}
              quandi={c.pagamento === "mensile" ? QUANDO_CANONE : QUANDO_RATE}
              metodi={metodi}
              conPct={false}
              importo={c.pagamento === "mensile" ? undefined : piano[0]?.importo}
              dataStimata={c.pagamento === "mensile" ? undefined : piano[0]?.data}
              onCambia={(p) => cambiaRata(0, p)}
            />
          )
        )}
        {problema && <p className="text-xs font-medium text-red-700">{problema}</p>}
      </div>

      <div className="rounded-md bg-slate-50 px-2 py-1.5 text-xs text-slate-700">
        <p className="whitespace-pre-line">{testoPagamento(c)}</p>
        {c.pagamento === "mensile" && (
          <p className="mt-0.5 text-slate-500">
            Con «Mensile» gli importi delle voci sono <b>al mese</b>.
          </p>
        )}
        <p className="mt-0.5 text-slate-500">
          «Alla consegna» e «a giorni data fattura» prendono la data di consegna più lontana delle
          voci (o quella vera, quando è consegnato): nei report il costo cade lì.
        </p>
        {piano.length > 1 && (
          <button type="button" onClick={() => setAperto((x) => !x)} className="mt-0.5 text-blue-700 hover:underline">
            {aperto ? "Nascondi le scadenze" : `Vedi le ${piano.length} scadenze`}
          </button>
        )}
        {aperto && piano.length > 1 && (
          <ul className="mt-1 grid gap-x-4 sm:grid-cols-3">
            {piano.map((r, i) => (
              <li key={i} className="flex justify-between gap-2 tabular-nums">
                <span>
                  {i + 1}. {dataIt(r.data)}
                </span>
                <span>{eur(r.importo)}</span>
              </li>
            ))}
          </ul>
        )}
      </div>
      <datalist id="giorni-fattura">
        <option value="30" />
        <option value="60" />
        <option value="90" />
      </datalist>
    </div>
  );
}

/**
 * I DUE DOCUMENTI DA MANDARE AL FORNITORE: la richiesta d'offerta (prezzi in
 * bianco o proposti) e la conferma d'ordine. Quello giusto per il momento è
 * già evidenziato: si chiede l'offerta finché l'ordine è in bozza o in
 * attesa dell'offerta, o finché il cliente non ha accettato il preventivo;
 * poi si conferma. Scaricato un documento, si propone di far avanzare lo
 * stato con un clic.
 */
function DocumentiDaMandare({
  c,
  haFornitore,
  inCorso,
  scaricato,
  onScarica,
  onPrezzi,
  onEntro,
  onAvanza,
}: {
  c: Ordine;
  haFornitore: boolean;
  inCorso: boolean;
  scaricato: DocumentoOrdine | null;
  onScarica: (tipo: DocumentoOrdine) => void;
  onPrezzi: (con: boolean) => void;
  onEntro: (data: string) => void;
  onAvanza: (stato: StatoOrdine) => void;
}) {
  const stato = statoDi(c);
  const prima = stato === "bozza" || stato === "offerta_richiesta";
  const consigliato: DocumentoOrdine = prima || condizionato(c) ? "richiesta" : "conferma";
  const pulsante = (tipo: DocumentoOrdine, testo: string) => (
    <button
      type="button"
      onClick={() => onScarica(tipo)}
      disabled={!haFornitore || inCorso}
      className={cn(
        "inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-sm font-medium disabled:opacity-50",
        consigliato === tipo
          ? "bg-slate-900 text-white hover:bg-slate-700"
          : "border border-slate-300 text-slate-800 hover:bg-slate-50",
      )}
    >
      <Download className="h-4 w-4" /> {testo}
    </button>
  );
  // dopo lo scarico: lo stato che viene dopo, se è ancora indietro
  const avanti: StatoOrdine | null =
    scaricato === "richiesta" && stato === "bozza"
      ? "offerta_richiesta"
      : scaricato === "conferma" && ["bozza", "offerta_richiesta", "offerta_ricevuta"].includes(stato)
        ? "confermato"
        : null;

  return (
    <div className="space-y-3 rounded-lg border border-slate-200 bg-slate-50 p-3">
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-sm font-semibold text-slate-800">Documenti da mandare al fornitore</span>
        <span className="text-xs text-slate-500">
          {inCorso ? "Preparo il PDF…" : `consigliato ora: ${consigliato === "richiesta" ? "la richiesta d'offerta" : "la conferma d'ordine"}`}
        </span>
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        <div className="space-y-2 rounded-md border border-slate-200 bg-white p-2.5">
          {pulsante("richiesta", "Richiesta d'offerta")}
          <div className="space-y-1 text-xs text-slate-700">
            <label className="flex items-center gap-1.5">
              <input type="radio" checked={!c.rdoConPrezzi} onChange={() => onPrezzi(false)} />
              Prezzi in bianco: li scrive il fornitore
            </label>
            <label className="flex items-center gap-1.5">
              <input type="radio" checked={!!c.rdoConPrezzi} onChange={() => onPrezzi(true)} />
              Con i miei prezzi: «prezzo proposto», il fornitore lo accetta firmando
            </label>
            <label className="flex flex-wrap items-center gap-1.5 pt-1">
              Offerta da mandare entro il
              <input
                type="date"
                value={c.offertaEntro ?? ""}
                onChange={(e) => onEntro(e.target.value)}
                className="rounded border border-slate-300 px-1.5 py-0.5"
              />
            </label>
          </div>
        </div>
        <div className="space-y-2 rounded-md border border-slate-200 bg-white p-2.5">
          {pulsante("conferma", "Conferma d'ordine")}
          <p className="text-xs text-slate-600">
            Con prezzo, termini{c.proFast ? ", ProFast" : ""}, timbro e firma: dà il via alla produzione.
          </p>
          {condizionato(c) && (
            <p className="text-xs text-amber-700">
              Il cliente non ha ancora accettato il preventivo: la conferma uscirebbe con la
              clausola «solo se il cliente finale accetta».
            </p>
          )}
        </div>
      </div>
      {!haFornitore && <p className="text-xs text-slate-400">Per i documenti serve il fornitore.</p>}
      {avanti && (
        <p className="flex flex-wrap items-center gap-2 text-xs text-slate-700">
          Scaricato. Quando l&apos;hai mandato al fornitore:
          <button
            type="button"
            onClick={() => onAvanza(avanti)}
            className="rounded-md bg-sky-700 px-2 py-1 font-medium text-white hover:bg-sky-800"
          >
            Segna «{STATO_ORDINE_LABEL[avanti]}»
          </button>
        </p>
      )}
    </div>
  );
}

function SchedaOrdine({
  ordine,
  ordini,
  contatti,
  prev,
  onChiudi,
}: {
  ordine: Ordine;
  ordini: Ordine[];
  contatti: Contatto[];
  prev: PreventiviOrdine;
  onChiudi: () => void;
}) {
  const modello = useModelloOrdine();
  const [bozza, setBozza] = useState<Partial<Ordine>>({});
  const [fatto, setFatto] = useState(false);
  const [pdf, setPdf] = useState<"fermo" | "lavoro" | "errore">("fermo");
  // il documento appena scaricato: propone di far avanzare lo stato
  const [scaricato, setScaricato] = useState<DocumentoOrdine | null>(null);
  const [eliminando, setEliminando] = useState(false);
  const c: Ordine = { ...ordine, ...bozza };
  const cambiato = Object.keys(bozza).length > 0;
  const set = <K extends keyof Ordine>(k: K, v: Ordine[K]) => setBozza((b) => ({ ...b, [k]: v }));
  const setVoce = (id: string, patch: Partial<VoceOrdine>) =>
    set("voci", c.voci.map((v) => (v.id === id ? { ...v, ...patch } : v)));

  const fornitore = contatti.find((x) => x.id === c.fornitoreId);
  const preventivo = prev.trova(c.preventivoId);
  const mancano = fornitore ? datiMancanti(fornitore) : [];
  const testi = testiModello(modello);

  // i fornitori in cima alla tendina, poi tutte le altre aziende
  const opzioniFornitori = useMemo(
    () =>
      [...contatti]
        .sort((a, b) => {
          const fa = relazioneDi(a) === "fornitore" ? 0 : 1;
          const fb = relazioneDi(b) === "fornitore" ? 0 : 1;
          return fa - fb || nomeDi(a).localeCompare(nomeDi(b));
        })
        .map((a) => ({
          id: a.id,
          label: relazioneDi(a) === "fornitore" ? `${nomeDi(a)} · fornitore` : nomeDi(a),
        })),
    [contatti],
  );

  const salva = () => {
    salvaOrdine(c);
    setBozza({});
    setFatto(true);
    window.setTimeout(() => setFatto(false), 1800);
  };

  const scaricaPdf = async (tipo: DocumentoOrdine) => {
    if (!fornitore) return;
    setPdf("lavoro");
    setScaricato(null);
    try {
      const { generaOrdinePdf, nomeFileOrdine } = await import("@/lib/ordine-pdf");
      const codice = codiceOrdine(c);
      const byte = await generaOrdinePdf({
        tipo,
        prezziInBianco: !c.rdoConPrezzi,
        richiesta: testi.richiesta,
        offertaEntroTxt: c.offertaEntro ? dataIt(c.offertaEntro) : undefined,
        codice,
        dataTxt: dataIt(c.data),
        fornitore: {
          ragioneSociale: nomeDi(fornitore),
          piva: fornitore.partitaIva || fornitore.codiceFiscale,
          emailPec: fornitore.pecFatturazione || fornitore.email,
          indirizzo: indirizzoDi(fornitore),
          iban: fornitore.iban,
        },
        voci: c.voci.map((v) => ({
          data: dataIt(v.data) || "—",
          descrizione: v.descrizione,
          consegna: v.consegna ? `Entro il ${dataIt(v.consegna)}` : "—",
          importo: eur(Number(v.importo) || 0),
        })),
        nota: c.note?.trim() || testi.nota,
        pagamentoTxt: testoPagamento(c, !(tipo === "richiesta" && !c.rdoConPrezzi)),
        mensile: c.pagamento === "mensile",
        imponibileTxt: eur(imponibileOrdine(c)),
        ivaEtichetta: `IVA ${c.iva}%`,
        ivaTxt: eur(ivaOrdine(c)),
        totaleTxt: eur(totaleOrdine(c)),
        termini: testi.termini,
        condizione: condizionato(c) ? testi.condizione : undefined,
        proFast: c.proFast ? testi.proFast : undefined,
        timbro: modello.timbro,
      });
      const blob = new Blob([byte as BlobPart], { type: "application/pdf" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = nomeFileOrdine(codice, nomeDi(fornitore), tipo);
      a.click();
      URL.revokeObjectURL(url);
      setPdf("fermo");
      setScaricato(tipo);
    } catch {
      setPdf("errore");
    }
  };

  const campo = "w-full rounded-md border border-slate-300 px-2 py-1.5 text-sm";
  const etichetta = "block text-xs font-medium text-slate-600";

  return (
    <div className="space-y-4">
      <button
        type="button"
        onClick={onChiudi}
        className="inline-flex items-center gap-1 text-sm text-slate-600 hover:text-slate-900"
      >
        <ArrowLeft className="h-4 w-4" /> Torna all&apos;elenco
      </button>

      <div className="space-y-4 rounded-lg border border-slate-200 bg-white p-4">
        <div className="grid gap-3 sm:grid-cols-4">
          <div>
            <span className={etichetta}>Numero</span>
            <div className="mt-1 rounded-md bg-slate-50 px-2 py-1.5 text-sm font-semibold text-slate-900">
              {codiceOrdine(c)}
            </div>
          </div>
          <label className="block">
            <span className={etichetta}>Data dell&apos;ordine</span>
            <input
              type="date"
              value={c.data}
              onChange={(e) => e.target.value && set("data", e.target.value)}
              className={cn(campo, "mt-1")}
            />
          </label>
          <label className="block">
            <span className={etichetta}>Stato</span>
            <select
              value={statoDi(c)}
              onChange={(e) => {
                const s = e.target.value as StatoOrdine;
                setBozza((b) => ({
                  ...b,
                  stato: s,
                  // consegnato: di partenza oggi, si corregge a mano
                  ...(STATI_CONSEGNATI.includes(s) && !c.consegnatoIl
                    ? { consegnatoIl: new Date().toISOString().slice(0, 10) }
                    : {}),
                }));
              }}
              className={cn(campo, "mt-1")}
            >
              {STATI_ORDINE.map((s) => (
                <option key={s} value={s}>
                  {STATO_ORDINE_LABEL[s]}
                </option>
              ))}
            </select>
          </label>
          {STATI_CONSEGNATI.includes(c.stato) && (
            <label className="block">
              <span className={etichetta}>Consegnato il</span>
              <input
                type="date"
                value={c.consegnatoIl ?? ""}
                onChange={(e) => set("consegnatoIl", e.target.value || undefined)}
                className={cn(campo, "mt-1")}
              />
            </label>
          )}
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          <div className="space-y-1">
            <span className={etichetta}>Fornitore</span>
            <ComboAzienda
              ariaLabel="Fornitore"
              valore={c.fornitoreId ?? ""}
              opzioni={opzioniFornitori}
              dove="nell'ordine"
              onChange={(id, nome) =>
                setBozza((b) => ({
                  ...b,
                  fornitoreId: id || undefined,
                  fornitoreNome: nome.replace(/ · fornitore$/, "") || undefined,
                }))
              }
            />
            {fornitore && relazioneDi(fornitore) === "contatto" && (
              <button
                type="button"
                onClick={() => spostaInZona(fornitore.id, "fornitore")}
                className="text-xs text-blue-700 hover:underline"
              >
                Segna {nomeDi(fornitore)} come fornitore in anagrafica
              </button>
            )}
            {fornitore && mancano.length > 0 && (
              <p className="flex items-start gap-1.5 rounded-md bg-amber-50 px-2 py-1.5 text-xs text-amber-800">
                <TriangleAlert className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                <span>
                  Sulla scheda di {nomeDi(fornitore)} mancano: {mancano.join(", ")}. Nel PDF
                  quei campi restano vuoti.{" "}
                  <Link
                    href={`/vendita/${fornitore.id}?ritorno=/ordini`}
                    className="font-medium underline"
                  >
                    Completa la scheda
                  </Link>
                </span>
              </p>
            )}
          </div>
          <div className="space-y-1">
            <span className={etichetta}>Preventivo del cliente</span>
            <ComboRicerca
              ariaLabel="Preventivo del cliente"
              valore={c.preventivoId ?? ""}
              opzioni={prev.opzioni}
              onChange={(id) => {
                const p = prev.trova(id);
                setBozza((b) => ({
                  ...b,
                  preventivoId: p?.id,
                  rigaId: undefined,
                  rigaIds: [],
                  // le voci venute dal preventivo di prima non sono più sue
                  voci: c.voci.map((v) => (v.rigaId ? { ...v, rigaId: undefined } : v)),
                  // il cliente è quello del preventivo
                  ...(p ? { aziendaId: p.contattoId, aziendaNome: p.cliente } : {}),
                }));
              }}
              placeholder="Scrivi il numero o il cliente…"
              etichettaVuoto="— nessun preventivo —"
            />
            {preventivo ? (
              <VociDelPreventivoScelte
                p={preventivo}
                c={c}
                ordini={ordini}
                onCambia={(rigaIds, voci) =>
                  setBozza((b) => ({ ...b, rigaIds, rigaId: undefined, voci }))
                }
              />
            ) : (
              <div className="space-y-1">
                <span className="text-xs text-slate-500">Per il cliente (facoltativo)</span>
                <ComboAzienda
                  ariaLabel="Per il cliente"
                  valore={c.aziendaId ?? ""}
                  dove="nell'ordine"
                  onChange={(id, nome) =>
                    setBozza((b) => ({ ...b, aziendaId: id || undefined, aziendaNome: nome || undefined }))
                  }
                />
              </div>
            )}
            <p className="text-xs text-slate-400">
              {c.aziendaId
                ? "L'importo dell'ordine entra da solo fra i costi del cliente e del preventivo. Nel PDF non compare."
                : "Senza preventivo né cliente l'ordine non entra nei report economici."}
            </p>
          </div>
        </div>

        {preventivo && (
          <RiepilogoPreventivo p={preventivo} codice={prev.codice(preventivo)} ordini={ordini} questo={c} />
        )}
        {preventivoRifiutato(c) && ordineAttivo(c) ? (
          <p className="flex items-start gap-1.5 rounded-md bg-red-50 px-2 py-1.5 text-xs text-red-800">
            <TriangleAlert className="mt-0.5 h-3.5 w-3.5 shrink-0" />
            <span>
              Il cliente ha <b>rifiutato</b> il preventivo: questo ordine non va in produzione. Se
              l&apos;avevi già mandato al fornitore, avvisalo e metti lo stato «Annullato».
            </span>
          </p>
        ) : (
          condizionato(c) && (
            <p className="flex items-start gap-1.5 rounded-md bg-amber-50 px-2 py-1.5 text-xs text-amber-800">
              <TriangleAlert className="mt-0.5 h-3.5 w-3.5 shrink-0" />
              <span>
                <b>Ordine condizionato</b>: il preventivo del cliente non è ancora accettato. Nel PDF
                c&apos;è la clausola «sarà accettato da Scalaweb e messo in produzione solo se il
                cliente finale accetta il preventivo»; il costo entra nei report quando il cliente
                accetta. Il testo si cambia in Super Admin › Ordini fornitori.
              </span>
            </p>
          )
        )}

        {/* LE VOCI */}
        <div className="space-y-2">
          <h2 className="text-sm font-semibold text-slate-800">Cosa si ordina</h2>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[640px] text-sm">
              <thead>
                <tr className="text-left text-xs text-slate-500">
                  <th className="w-36 pb-1 font-medium">Data</th>
                  <th className="pb-1 font-medium">Tipo (cosa si chiede)</th>
                  <th className="w-36 pb-1 font-medium">Consegna entro</th>
                  <th className="w-32 pb-1 text-right font-medium">
                    {c.pagamento === "mensile" ? "Importo al mese (netto)" : "Importo (netto)"}
                  </th>
                  <th className="w-8" />
                </tr>
              </thead>
              <tbody>
                {c.voci.map((v) => (
                  <tr key={v.id} className="align-top">
                    <td className="py-1 pr-2">
                      <input
                        type="date"
                        value={v.data ?? ""}
                        onChange={(e) => setVoce(v.id, { data: e.target.value || undefined })}
                        className={campo}
                      />
                    </td>
                    <td className="py-1 pr-2">
                      <textarea
                        rows={2}
                        value={v.descrizione}
                        placeholder="Es. Servizio Foto + Video (Quattordio)"
                        onChange={(e) => setVoce(v.id, { descrizione: e.target.value })}
                        className={campo}
                      />
                      {v.rigaId && preventivo && (
                        <span className="text-[11px] text-slate-400">
                          dalla voce del preventivo «{preventivo.righe.find((r) => r.id === v.rigaId)?.nome ?? "—"}»
                        </span>
                      )}
                    </td>
                    <td className="py-1 pr-2">
                      <input
                        type="date"
                        value={v.consegna ?? ""}
                        onChange={(e) => setVoce(v.id, { consegna: e.target.value || undefined })}
                        className={campo}
                      />
                    </td>
                    <td className="py-1 pr-2">
                      <input
                        type="number"
                        min={0}
                        step="0.01"
                        value={Number.isFinite(v.importo) ? v.importo : 0}
                        onChange={(e) => setVoce(v.id, { importo: Number(e.target.value) || 0 })}
                        className={cn(campo, "text-right tabular-nums")}
                      />
                    </td>
                    <td className="py-1">
                      {c.voci.length > 1 && (
                        <button
                          type="button"
                          onClick={() => {
                            const voci = c.voci.filter((x) => x.id !== v.id);
                            // tolta l'ultima voce venuta da una voce del preventivo: si toglie anche la spunta
                            const resta = v.rigaId && voci.some((x) => x.rigaId === v.rigaId);
                            setBozza((b) => ({
                              ...b,
                              voci,
                              ...(v.rigaId && !resta
                                ? { rigaIds: vociDelPreventivo(c).filter((id) => id !== v.rigaId), rigaId: undefined }
                                : {}),
                            }));
                          }}
                          title="Togli questa voce"
                          className="rounded p-1.5 text-slate-400 hover:bg-red-50 hover:text-red-600"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <button
            type="button"
            onClick={() => set("voci", [...c.voci, nuovaVoce()])}
            className="inline-flex items-center gap-1 text-sm text-blue-700 hover:underline"
          >
            <Plus className="h-4 w-4" /> Aggiungi una voce
          </button>
        </div>

        <div className="grid gap-4 sm:grid-cols-[1fr_auto]">
          <div className="grid gap-3 sm:grid-cols-2">
            <PagamentoOrdine
              c={c}
              patch={(p) => setBozza((b) => ({ ...b, ...p }))}
              campo={campo}
              etichetta={etichetta}
            />
            <label className="block">
              <span className={etichetta}>IVA %</span>
              <input
                type="number"
                min={0}
                step="1"
                value={c.iva}
                onChange={(e) => set("iva", Number(e.target.value) || 0)}
                className={cn(campo, "mt-1")}
              />
            </label>
            <label className="block sm:col-span-2">
              <span className={etichetta}>Nota sotto le voci</span>
              <textarea
                rows={2}
                value={c.note ?? ""}
                placeholder={testi.nota}
                onChange={(e) => set("note", e.target.value || undefined)}
                className={cn(campo, "mt-1")}
              />
              <span className="text-xs text-slate-400">Vuota = quella del modello (Super Admin › Ordini fornitori).</span>
            </label>
            <label className="flex items-start gap-2 sm:col-span-2">
              <input
                type="checkbox"
                checked={c.proFast}
                onChange={(e) => set("proFast", e.target.checked)}
                className="mt-0.5"
              />
              <span className="text-sm text-slate-700">
                Allega il programma <b>ProFast</b> (premio per le consegne in anticipo, pagina 2 del PDF)
              </span>
            </label>
          </div>
          <div className="min-w-56 space-y-1 self-start rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-900">
            {c.pagamento === "mensile" && (
              <p className="text-[11px] font-medium uppercase tracking-wide text-emerald-700">Al mese</p>
            )}
            <div className="flex justify-between gap-6">
              <span>Imponibile</span>
              <span className="tabular-nums">{eur(imponibileOrdine(c))}</span>
            </div>
            <div className="flex justify-between gap-6">
              <span>IVA {c.iva}%</span>
              <span className="tabular-nums">{eur(ivaOrdine(c))}</span>
            </div>
            <div className="flex justify-between gap-6 border-t border-emerald-200 pt-1 font-semibold">
              <span>Totale</span>
              <span className="tabular-nums">{eur(totaleOrdine(c))}</span>
            </div>
            {c.pagamento === "mensile" && (
              <div className="flex justify-between gap-6 border-t border-emerald-200 pt-1 text-xs">
                <span>
                  Per {numeroRate(c)} {numeroRate(c) === 1 ? "mese" : "mesi"} (netto)
                </span>
                <span className="tabular-nums">{eur(valoreOrdine(c))}</span>
              </div>
            )}
            {c.pagamento === "rate" && (
              <div className="flex justify-between gap-6 border-t border-emerald-200 pt-1 text-xs">
                <span>In {numeroRate(c)} rate, la 1ª (netto)</span>
                <span className="tabular-nums">{eur(pianoPagamenti(c)[0]?.importo ?? 0)}</span>
              </div>
            )}
          </div>
        </div>

        <DocumentiDaMandare
          c={c}
          haFornitore={!!fornitore}
          inCorso={pdf === "lavoro"}
          scaricato={scaricato}
          onScarica={scaricaPdf}
          onPrezzi={(con) => set("rdoConPrezzi", con)}
          onEntro={(d) => set("offertaEntro", d || undefined)}
          onAvanza={(stato) => {
            salvaOrdine({ ...c, stato });
            setBozza({});
            setScaricato(null);
          }}
        />

        <div className="flex flex-wrap items-center gap-3 border-t border-slate-100 pt-3">
          <BottoneSalva onSalva={salva} disabled={!cambiato}>
            Salva l&apos;ordine
          </BottoneSalva>
          <span className="text-xs text-slate-500">
            {fatto ? "Salvato." : cambiato ? "Ci sono modifiche da salvare" : "Nessuna modifica in sospeso"}
          </span>
          {pdf === "errore" && <span className="text-xs text-red-600">Il PDF non è riuscito: riprova.</span>}
          {!modello.timbro && (
            <span className="text-xs text-amber-700">
              Timbro e firma non ancora caricati:{" "}
              <Link href="/super-admin?tab=ordini" className="underline">
                Super Admin › Ordini fornitori
              </Link>
            </span>
          )}
          <span className="flex-1" />
          {eliminando ? (
            <span className="flex items-center gap-2 text-xs">
              <span className="text-red-700">Eliminare {codiceOrdine(c)}? Non si torna indietro.</span>
              <button
                type="button"
                onClick={() => {
                  togliOrdine(ordine.id);
                  onChiudi();
                }}
                className="rounded-md bg-red-600 px-2 py-1 font-medium text-white hover:bg-red-700"
              >
                Sì, elimina
              </button>
              <button type="button" onClick={() => setEliminando(false)} className="text-slate-500 hover:underline">
                No
              </button>
            </span>
          ) : (
            <button
              type="button"
              onClick={() => setEliminando(true)}
              className="inline-flex items-center gap-1 text-xs text-slate-400 hover:text-red-600"
            >
              <Trash2 className="h-3.5 w-3.5" /> Elimina l&apos;ordine
            </button>
          )}
        </div>
        {cambiato && (
          <p className="text-xs text-slate-400">
            Il PDF usa quello che vedi, anche le modifiche non ancora salvate: ricordati di salvare.
          </p>
        )}
      </div>
    </div>
  );
}
