"use client";

// RELAZIONI — la colonna fissa a destra. Mostra, per la scheda che stai
// guardando in quel momento, quante cose ci sono collegate divise per tipo.
// Cliccando una voce si apre l'elenco e da lì si entra nel singolo record.
import { useState } from "react";
import { useRouter } from "next/navigation";
import {
  Contact,
  Building2,
  LifeBuoy,
  FileText,
  FolderOpen,
  ChevronRight,
  CalendarRange,
  ArrowLeft,
  Plus,
  Trash2,
  ExternalLink,
  Link2,
  X,
  Euro,
  Sparkles,
  TrendingUp,
  FolderKanban,
} from "lucide-react";
import { useSituazioni } from "@/lib/situazioni-store";
import { useOpportunita, opportunitaDi, faseLeggibile } from "@/lib/opportunita-store";
import { useTutteInterazioni, ultimoStepFatto, TIPO_INTERAZIONE_LABELS } from "@/lib/interazioni-store";
import { cn } from "@/lib/utils";
import { useRole } from "@/components/role-context";
import { vedeEconomia } from "@/lib/roles";
import { useContesto, TIPO_CONTESTO_LABELS } from "@/lib/contesto-store";
import {
  useCosti,
  addCosto,
  removeCosto,
  TIPI_COSTO,
  TIPO_COSTO_LABELS,
  type TipoCosto,
} from "@/lib/costi-store";
import { STATO_TICKET_LABELS } from "@/lib/tickets-store";
import { STATO_PIANO_LABELS } from "@/lib/piani-store";
import { etichettaMese, titoloProgetto } from "@/lib/lavori-store";
import {
  useArchivioPreventivi,
  statoPreventivo,
  STATO_PREV_LABELS,
} from "@/lib/archivio-preventivi-store";
import { useCollegatiCliente, progettiAperti } from "@/lib/collegati-cliente";
import { useProgettoSospeso } from "@/lib/sospensioni";
import {
  useDocumenti,
  addDocumento,
  removeDocumento,
  type Documento,
} from "@/lib/documenti-store";
import { useChiSei } from "@/lib/team-store";
import { getContatto } from "@/lib/contatti-store";
import { CercaSharepoint } from "@/components/cerca-sharepoint";

type ChiaveVoce =
  | "progetti"
  | "opportunita"
  | "piani"
  | "contatti"
  | "aziende"
  | "assistenza"
  | "preventivi"
  | "documenti"
  | "costi";

const fmtData = (q: string) => new Date(q).toLocaleDateString("it-IT");

export function PannelloRelazioni() {
  const contesto = useContesto();
  const router = useRouter();
  const chiSei = useChiSei();
  const { role, capabilities } = useRole();
  // LA SITUAZIONE DEL CLIENTE (16/11/2026): il collegamento alla sua
  // analisi in Report, per Proprietà e Marketing, se c'è
  const situazioni = useSituazioni();
  const preventivi = useArchivioPreventivi();
  const documenti = useDocumenti();
  const costi = useCosti();
  const opportunita = useOpportunita();
  const interazioni = useTutteInterazioni();
  const [aperta, setAperta] = useState<ChiaveVoce | null>(null);
  const [suMobile, setSuMobile] = useState(false);
  const [collega, setCollega] = useState(false);

  // Contatti, ticket e preventivi vivono sull'AZIENDA: se sto guardando un
  // preventivo o un ticket, valgono quelli della sua azienda.
  const aziendaId = !contesto
    ? undefined
    : contesto.tipo === "azienda"
      ? contesto.id
      : contesto.aziendaId;
  // TUTTO CIÒ CHE È DELL'AZIENDA (09/12/2026, task B6): progetti,
  // contatti, comunicazioni, preventivi e piani arrivano da `collegatiA`,
  // la stessa raccolta della scheda cliente: così i numeri qui e quelli
  // delle schede sono sempre uguali (prima ogni voce aveva il suo filtro, e
  // i record legati solo per nome non si contavano).
  const collegati = useCollegatiCliente(aziendaId ?? "", false);
  const sospeso = useProgettoSospeso();

  if (!contesto) return null;

  // I COSTI sono soldi: li vede solo la Proprietà/Amministrazione, come i
  // prezzi. E vivono sulla scheda AZIENDA, dove il Rendiconto li attribuisce.
  // (10/12/2026, task I3) la regola dei soldi sta in roles.ts
  const vedeCosti = vedeEconomia(role);

  // Il nome dell'azienda = la sua cartella su «Progetti Attivi»: lo
  // sfoglia-documenti parte da lì (25/08/2026)
  const aziendaScheda = aziendaId ? getContatto(aziendaId) : undefined;
  const cartellaCliente = aziendaScheda
    ? aziendaScheda.azienda || aziendaScheda.nome
    : undefined;

  // Se sto guardando un PRODOTTO/SERVIZIO le relazioni cambiano senso: non
  // c'è un'azienda sola, ma tutti i preventivi che contengono quella voce —
  // e quindi tutte le aziende a cui è stato proposto. (Il codice del
  // servizio è anche il suo id.)
  const servizioCodice = contesto.tipo === "servizio" ? contesto.id : null;
  const preventiviDelServizio = servizioCodice
    ? preventivi.filter((p) =>
        p.righe.some((r) => r.codice === servizioCodice),
      )
    : [];
  const aziendeDelServizio = (() => {
    const m = new Map<
      string,
      { id?: string; nome: string; preventivi: number }
    >();
    preventiviDelServizio.forEach((p) => {
      const chiave = p.contattoId ?? p.cliente;
      const v = m.get(chiave) ?? {
        id: p.contattoId,
        nome: p.cliente,
        preventivi: 0,
      };
      v.preventivi += 1;
      m.set(chiave, v);
    });
    return [...m.values()].sort((a, b) => b.preventivi - a.preventivi);
  })();

  const dati = {
    // I PROGETTI APERTI dell'azienda (09/12/2026, task B6): il clic apre
    // la scheda Progetti del cliente
    progetti: aziendaId ? progettiAperti(collegati.progetti, sospeso) : [],
    // LE OPPORTUNITÀ (09/09/2026): sul contatto le sue, sull'azienda tutte
    // quelle dei suoi contatti (e le sue proprie). Il click porta alla
    // timeline nel calendario vendite.
    opportunita:
      contesto.tipo === "contatto"
        ? opportunitaDi(opportunita, { personaId: contesto.id })
        : contesto.tipo === "azienda"
          ? opportunitaDi(opportunita, { aziendaId: contesto.id })
          : [],
    contatti: collegati.persone,
    aziende: aziendeDelServizio,
    assistenza: collegati.comunicazioni,
    // Su un preventivo NON si conta se stesso: sarebbe la scheda che rimanda
    // a sé. Restano gli ALTRI preventivi della stessa azienda.
    preventivi: servizioCodice
      ? preventiviDelServizio
      : collegati.preventivi.filter(
          (p) => !(contesto.tipo === "preventivo" && p.id === contesto.id),
        ),
    // I PIANI MENSILI dell'azienda: la pagina dei piani non sta nel menù, si
    // arriva da qui (o dal giro nella sveglia). La vista di tutti i clienti
    // insieme sarà un report, non una voce di menù.
    piani: [...collegati.piani].sort((a, b) => a.mese.localeCompare(b.mese)),
    // i documenti sono di QUESTA scheda, non dell'azienda
    documenti: documenti.filter(
      (d) => d.tipo === contesto.tipo && d.contestoId === contesto.id,
    ),
    // le uscite attribuite all'azienda (fatture fornitori, varie, campagne)
    costi:
      vedeCosti && contesto.tipo === "azienda"
        ? costi
            .filter((c) => c.aziendaId === contesto.id)
            .sort((a, b) => (b.data || "").localeCompare(a.data || ""))
        : [],
  };

  type Voce = {
    key: ChiaveVoce;
    label: string;
    icon: typeof Contact;
    n: number;
    /** quando la voce ha senso per la scheda che si sta guardando */
    mostra: boolean;
  };
  const voci: Voce[] = (
    [
      {
        key: "progetti",
        label: "Progetti",
        icon: FolderKanban,
        n: dati.progetti.length,
        mostra: !!aziendaId,
      },
      {
        key: "opportunita",
        label: "Opportunità",
        icon: Sparkles,
        n: dati.opportunita.length,
        mostra: contesto.tipo === "contatto" || contesto.tipo === "azienda",
      },
      {
        key: "contatti",
        label: "Contatti",
        icon: Contact,
        n: dati.contatti.length,
        mostra: !!aziendaId,
      },
      // Sul servizio: a quante aziende è stato proposto.
      {
        key: "aziende",
        label: "Aziende",
        icon: Building2,
        n: dati.aziende.length,
        mostra: !!servizioCodice,
      },
      {
        key: "assistenza",
        label: "Comunicazioni",
        icon: LifeBuoy,
        n: dati.assistenza.length,
        mostra: !!aziendaId,
      },
      {
        key: "preventivi",
        // stando su un preventivo, gli altri sono "altri": così è chiaro che
        // quello che si sta guardando non è in conto
        label:
          contesto.tipo === "preventivo" ? "Altri preventivi" : "Preventivi",
        icon: FileText,
        n: dati.preventivi.length,
        mostra: !!aziendaId || !!servizioCodice,
      },
      {
        key: "piani",
        label: "Piani mensili",
        icon: CalendarRange,
        n: dati.piani.length,
        mostra: !!aziendaId,
      },
      {
        key: "documenti",
        label: "Documenti",
        icon: FolderOpen,
        n: dati.documenti.length,
        mostra: true,
      },
      {
        key: "costi",
        label: "Costi",
        icon: Euro,
        n: dati.costi.length,
        mostra: vedeCosti && contesto.tipo === "azienda",
      },
    ] as Voce[]
  ).filter((v) => v.mostra);

  const totale = voci.reduce((s, v) => s + v.n, 0);

  const vai = (href: string) => {
    setSuMobile(false);
    setAperta(null);
    router.push(href);
  };

  const salvaDocumento = (d: {
    link: string;
    nome: string;
    descrizione?: string;
  }) => {
    addDocumento({
      ...d,
      tipo: contesto.tipo,
      contestoId: contesto.id,
      aggiuntoDaId: chiSei?.id,
      aggiuntoDaNome: chiSei?.nome,
    });
    setCollega(false);
  };

  // ── Contenuto: elenco delle voci oppure lista della voce aperta ────────
  const contenuto = (
    <div className="flex h-full flex-col">
      <div className="border-b border-slate-200 px-3 py-2.5">
        <span className="text-[11px] font-semibold uppercase tracking-wide text-slate-400">
          Relazioni
        </span>
        <p className="truncate text-sm font-medium text-slate-800">
          {contesto.titolo || TIPO_CONTESTO_LABELS[contesto.tipo]}
        </p>
        <p className="text-[11px] text-slate-400">
          {TIPO_CONTESTO_LABELS[contesto.tipo]}
        </p>
      </div>

      {aperta === null ? (
        <nav className="flex-1 overflow-y-auto py-1">
          {voci.map(({ key, label, icon: Icon, n }) => (
            <button
              key={key}
              type="button"
              onClick={() => setAperta(key)}
              className="flex w-full items-center gap-2 px-3 py-2 text-left text-sm text-slate-700 hover:bg-slate-50"
            >
              <Icon className="h-4 w-4 shrink-0 text-slate-400" />
              <span className="min-w-0 flex-1 truncate">{label}</span>
              <span
                className={cn(
                  "shrink-0 rounded-full px-1.5 py-0.5 text-[11px] font-semibold",
                  n > 0
                    ? "bg-slate-900 text-white"
                    : "bg-slate-100 text-slate-400",
                )}
              >
                {n}
              </span>
              <ChevronRight className="h-3.5 w-3.5 shrink-0 text-slate-300" />
            </button>
          ))}
          {contesto.tipo === "azienda" &&
            (role === "admin" || capabilities.includes("marketing")) &&
            situazioni.some((x) => x.aziendaId === contesto.id) && (
              <button
                type="button"
                onClick={() => vai(`/report/situazione?azienda=${contesto.id}`)}
                className="flex w-full items-center gap-2 border-t border-slate-100 px-3 py-2 text-left text-sm text-teal-800 hover:bg-slate-50"
              >
                <TrendingUp className="h-4 w-4 shrink-0" />
                <span className="min-w-0 flex-1 truncate font-medium">Situazione del cliente</span>
                <ChevronRight className="h-3.5 w-3.5 shrink-0 text-slate-300" />
              </button>
            )}
          {totale === 0 && (
            <p className="px-3 py-3 text-xs text-slate-400">
              Ancora niente di collegato a questa scheda.
            </p>
          )}
        </nav>
      ) : (
        <div className="flex-1 overflow-y-auto">
          <button
            type="button"
            onClick={() => {
              setAperta(null);
              setCollega(false);
            }}
            className="flex w-full items-center gap-1.5 border-b border-slate-100 px-3 py-2 text-xs font-medium text-slate-500 hover:bg-slate-50"
          >
            <ArrowLeft className="h-3.5 w-3.5" /> Tutte le relazioni
          </button>

          {aperta === "progetti" && aziendaId && (
            <Elenco vuoto="Nessun progetto aperto per questa azienda.">
              {[
                <Voce
                  key="tutti"
                  titolo="Apri la scheda Progetti →"
                  sotto="Tutti i progetti del cliente, con gli step"
                  onApri={() => vai(`/vendita/${aziendaId}?scheda=progetti`)}
                />,
                ...dati.progetti.map((l) => (
                  <Voce
                    key={l.id}
                    titolo={titoloProgetto({ ...l, cliente: undefined })}
                    sotto={`${l.scadenza ? `scade ${fmtData(l.scadenza)}` : "senza scadenza"}`}
                    onApri={() => vai(`/vendita/${aziendaId}?scheda=progetti`)}
                  />
                )),
              ]}
            </Elenco>
          )}

          {aperta === "opportunita" && (
            <Elenco vuoto="Nessuna opportunità: si apre dal diario del contatto o dal calendario vendite.">
              {dati.opportunita.map((o) => {
                const ultimo = ultimoStepFatto(interazioni, { opportunitaId: o.id });
                const chi =
                  contesto.tipo === "azienda" && o.personaNome
                    ? `${o.personaNome} · `
                    : "";
                return (
                  <Voce
                    key={o.id}
                    titolo={`${o.areaNome} · ${faseLeggibile(o)}`}
                    sotto={
                      chi +
                      (ultimo
                        ? `${TIPO_INTERAZIONE_LABELS[ultimo.tipo]} ${fmtData(ultimo.data)}${ultimo.testo ? `: ${ultimo.testo}` : ""}`
                        : "nessuno step ancora")
                    }
                    onApri={() =>
                      vai(
                        o.personaId
                          ? `/vendite?contatto=${o.personaId}&opportunita=${o.id}`
                          : `/vendite?azienda=${o.aziendaId ?? ""}&opportunita=${o.id}`,
                      )
                    }
                  />
                );
              })}
            </Elenco>
          )}

          {aperta === "contatti" && (
            <Elenco vuoto="Nessun contatto per questa azienda.">
              {dati.contatti.map((p) => (
                <Voce
                  key={p.id}
                  titolo={p.nome}
                  sotto={[p.ruolo, p.email, p.telefono]
                    .filter(Boolean)
                    .join(" · ")}
                  onApri={() => vai(`/contatti?apri=${p.id}`)}
                />
              ))}
            </Elenco>
          )}

          {aperta === "assistenza" && (
            <Elenco vuoto="Nessuna notifica per questa azienda.">
              {dati.assistenza.map((t) => (
                <Voce
                  key={t.id}
                  titolo={t.titolo}
                  sotto={`${STATO_TICKET_LABELS[t.stato]} · ${fmtData(t.createdAt)}`}
                  onApri={() => vai(`/assistenza?apri=${t.id}`)}
                />
              ))}
            </Elenco>
          )}

          {/* Sul servizio: le AZIENDE a cui è stato proposto, con quanti
              preventivi lo contengono per ciascuna. */}
          {aperta === "aziende" && (
            <Elenco vuoto="Questo servizio non è ancora in nessun preventivo.">
              {dati.aziende.map((a) => (
                <Voce
                  key={a.id ?? a.nome}
                  titolo={a.nome}
                  sotto={`${a.preventivi} preventiv${a.preventivi === 1 ? "o" : "i"} con questo servizio`}
                  onApri={a.id ? () => vai(`/vendita/${a.id}`) : undefined}
                />
              ))}
            </Elenco>
          )}

          {aperta === "preventivi" && (
            <Elenco
              vuoto={
                servizioCodice
                  ? "Nessun preventivo contiene questo servizio."
                  : contesto.tipo === "preventivo"
                    ? "Nessun altro preventivo per questa azienda."
                    : "Nessun preventivo per questa azienda."
              }
            >
              {dati.preventivi.map((p) => (
                <Voce
                  key={p.id}
                  titolo={p.cliente}
                  sotto={`${STATO_PREV_LABELS[statoPreventivo(p)]} · ${p.righe.length} voci · ${fmtData(p.data)}`}
                  onApri={() => vai(`/preventivi?apri=${p.id}`)}
                />
              ))}
            </Elenco>
          )}

          {aperta === "piani" && (
            <Elenco vuoto="Nessun piano mensile per questa azienda.">
              {dati.piani.map((x) => (
                <Voce
                  key={x.id}
                  titolo={`${etichettaMese(x.mese)} · ${x.servizioNome}`}
                  sotto={`${STATO_PIANO_LABELS[x.stato]} · ${x.righe.length} righe`}
                  onApri={() => vai(`/piani?apri=${x.id}`)}
                />
              ))}
            </Elenco>
          )}

          {aperta === "costi" && (
            <PannelloCosti
              aziendaId={contesto.id}
              aziendaNome={contesto.titolo}
              costi={dati.costi}
            />
          )}

          {aperta === "documenti" && (
            <div className="space-y-2 p-2">
              {collega ? (
                <CercaSharepoint
                  onIncorpora={salvaDocumento}
                  onAnnulla={() => setCollega(false)}
                />
              ) : (
                <button
                  type="button"
                  onClick={() => setCollega(true)}
                  className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg bg-blue-600 px-3 py-2 text-sm font-medium text-white hover:bg-blue-700"
                >
                  <Plus className="h-4 w-4" /> Collega documento
                </button>
              )}
              {dati.documenti.length === 0 && !collega ? (
                <p className="px-1 py-2 text-xs text-slate-400">
                  Nessun documento collegato a questa scheda.
                </p>
              ) : (
                <ul className="space-y-1.5">
                  {dati.documenti.map((d) => (
                    <RigaDocumento key={d.id} d={d} />
                  ))}
                </ul>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );

  return (
    <>
      {/* Colonna fissa: da schermo largo in su */}
      {/* Colonna fissa: appena c'è spazio (da ~1024px), più larga sui monitor
          grandi. Sotto quella misura si apre col pulsante qui sotto. */}
      <aside className="sticky top-14 hidden h-[calc(100dvh-3.5rem)] w-48 shrink-0 overflow-hidden border-l border-slate-200 bg-white lg:block xl:w-56">
        {contenuto}
      </aside>

      {/* Su schermi stretti: pulsante che apre le relazioni a scomparsa */}
      <button
        type="button"
        onClick={() => setSuMobile(true)}
        className="fixed bottom-20 right-3 z-30 inline-flex items-center gap-1.5 rounded-full bg-slate-900 px-3 py-2 text-xs font-semibold text-white shadow-lg lg:hidden"
      >
        <Link2 className="h-4 w-4" /> Relazioni
        {totale > 0 && (
          <span className="rounded-full bg-white px-1.5 text-[11px] text-slate-900">
            {totale}
          </span>
        )}
      </button>
      {suMobile && (
        <div className="fixed inset-0 z-40 lg:hidden">
          <button
            type="button"
            aria-label="Chiudi le relazioni"
            onClick={() => setSuMobile(false)}
            className="absolute inset-0 bg-black/30"
          />
          <div className="absolute inset-y-0 right-0 flex w-80 max-w-[85vw] flex-col bg-white shadow-xl">
            <button
              type="button"
              onClick={() => setSuMobile(false)}
              aria-label="Chiudi"
              className="absolute right-2 top-2 z-10 grid h-8 w-8 place-items-center rounded-lg text-slate-400"
            >
              <X className="h-4 w-4" />
            </button>
            {contenuto}
          </div>
        </div>
      )}
    </>
  );
}

function Elenco({
  children,
  vuoto,
}: {
  children: React.ReactNode;
  vuoto: string;
}) {
  const vuota = !children || (Array.isArray(children) && children.length === 0);
  if (vuota) return <p className="px-3 py-3 text-xs text-slate-400">{vuoto}</p>;
  return <ul className="divide-y divide-slate-100">{children}</ul>;
}

function Voce({
  titolo,
  sotto,
  onApri,
}: {
  titolo: string;
  sotto?: string;
  /** senza `onApri` la voce si legge e basta (niente scheda da aprire) */
  onApri?: () => void;
}) {
  return (
    <li>
      <button
        type="button"
        onClick={onApri}
        disabled={!onApri}
        className="block w-full px-3 py-2 text-left hover:bg-slate-50 disabled:cursor-default disabled:hover:bg-transparent"
      >
        <span
          className={cn(
            "block truncate text-sm font-medium",
            onApri ? "text-blue-700" : "text-slate-700",
          )}
        >
          {titolo}
        </span>
        {sotto && (
          <span className="block truncate text-[11px] text-slate-400">
            {sotto}
          </span>
        )}
      </button>
    </li>
  );
}

// 💸 I COSTI dell'azienda: fatture fornitori, varie, budget campagne.
// Sono l'ingrediente del Rendiconto (profitto = ricavi − ore − QUESTI).
function PannelloCosti({
  aziendaId,
  aziendaNome,
  costi,
}: {
  aziendaId: string;
  aziendaNome?: string;
  costi: ReturnType<typeof useCosti>;
}) {
  const oggi = new Date().toISOString().slice(0, 10);
  const [aggiungi, setAggiungi] = useState(false);
  const [data, setData] = useState(oggi);
  const [importo, setImporto] = useState("");
  const [tipo, setTipo] = useState<TipoCosto>("fornitore");
  const [descrizione, setDescrizione] = useState("");

  const euro = (v: number) =>
    v.toLocaleString("it-IT", { style: "currency", currency: "EUR" });
  const totale = costi.reduce((s, c) => s + (c.importo || 0), 0);

  const salva = () => {
    const n = Number(importo.replace(/\./g, "").replace(",", "."));
    if (!data || !Number.isFinite(n) || n === 0) return;
    addCosto({
      aziendaId,
      aziendaNome,
      data,
      importo: n,
      tipo,
      descrizione: descrizione.trim() || undefined,
    });
    setImporto("");
    setDescrizione("");
    setAggiungi(false);
  };

  return (
    <div className="space-y-2 p-2">
      {aggiungi ? (
        <div className="space-y-1.5 rounded-lg border border-slate-200 p-2">
          <input
            type="date"
            value={data}
            onChange={(e) => setData(e.target.value)}
            className="w-full rounded-md border border-slate-300 px-2 py-1 text-xs"
          />
          <input
            value={importo}
            onChange={(e) => setImporto(e.target.value)}
            inputMode="decimal"
            placeholder="Importo € *"
            autoFocus
            className="w-full rounded-md border border-slate-300 px-2 py-1 text-xs tabular-nums"
          />
          <select
            value={tipo}
            onChange={(e) => setTipo(e.target.value as TipoCosto)}
            className="w-full rounded-md border border-slate-300 px-2 py-1 text-xs"
          >
            {TIPI_COSTO.map((t) => (
              <option key={t} value={t}>
                {TIPO_COSTO_LABELS[t]}
              </option>
            ))}
          </select>
          <input
            value={descrizione}
            onChange={(e) => setDescrizione(e.target.value)}
            placeholder="Descrizione (es. 50% ft n. 0001/2026…)"
            className="w-full rounded-md border border-slate-300 px-2 py-1 text-xs"
          />
          <div className="flex gap-1.5">
            <button
              type="button"
              onClick={salva}
              className="flex-1 rounded-md bg-slate-900 px-2 py-1.5 text-xs font-medium text-white hover:bg-slate-800"
            >
              Salva costo
            </button>
            <button
              type="button"
              onClick={() => setAggiungi(false)}
              className="rounded-md border border-slate-200 px-2 py-1.5 text-xs text-slate-500 hover:bg-slate-50"
            >
              Annulla
            </button>
          </div>
        </div>
      ) : (
        <button
          type="button"
          onClick={() => setAggiungi(true)}
          className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg bg-blue-600 px-3 py-2 text-sm font-medium text-white hover:bg-blue-700"
        >
          <Plus className="h-4 w-4" /> Aggiungi costo
        </button>
      )}

      {costi.length === 0 && !aggiungi ? (
        <p className="px-1 py-2 text-xs text-slate-400">
          Nessun costo attribuito a questa azienda.
        </p>
      ) : (
        <>
          {costi.length > 0 && (
            <p className="px-1 text-[11px] text-slate-500">
              Totale: <strong className="font-semibold">{euro(totale)}</strong>
            </p>
          )}
          <ul className="space-y-1.5">
            {costi.map((c) => (
              <li key={c.id} className="rounded-lg border border-slate-200 p-2">
                <div className="flex items-start justify-between gap-2">
                  <span className="min-w-0 flex-1 text-sm font-medium text-slate-800">
                    {euro(c.importo)}
                    <span className="ml-1.5 rounded-full bg-slate-100 px-1.5 py-0.5 text-[10px] font-medium text-slate-500">
                      {TIPO_COSTO_LABELS[c.tipo]}
                    </span>
                  </span>
                  <button
                    type="button"
                    onClick={() => removeCosto(c.id)}
                    aria-label="Elimina costo"
                    className="grid h-6 w-6 shrink-0 place-items-center rounded text-slate-400 hover:bg-red-50 hover:text-red-600"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
                {c.descrizione && (
                  <p className="mt-0.5 break-words text-[11px] text-slate-500">
                    {c.descrizione}
                  </p>
                )}
                <p className="mt-0.5 text-[10px] text-slate-400">
                  {fmtData(c.data)}
                  {c.creatoDaNome ? ` · ${c.creatoDaNome}` : ""}
                </p>
              </li>
            ))}
          </ul>
        </>
      )}
    </div>
  );
}

// Un documento: si apre su SharePoint, non è una copia dentro al CRM.
export function RigaDocumento({ d }: { d: Documento }) {
  return (
    <li className="rounded-lg border border-slate-200 p-2">
      <a
        href={d.link}
        target="_blank"
        rel="noopener noreferrer"
        className="flex items-start gap-1.5 text-sm font-medium text-blue-700 hover:underline"
      >
        <ExternalLink className="mt-0.5 h-3.5 w-3.5 shrink-0" />
        <span className="min-w-0 break-words">{d.nome}</span>
      </a>
      {d.descrizione && (
        <p className="mt-0.5 text-[11px] text-slate-500">{d.descrizione}</p>
      )}
      <div className="mt-1 flex items-center justify-between gap-2">
        <span className="truncate text-[10px] text-slate-400">
          {d.aggiuntoDaNome ? `da ${d.aggiuntoDaNome} · ` : ""}
          {fmtData(d.createdAt)}
        </span>
        <button
          type="button"
          onClick={() => removeDocumento(d.id)}
          aria-label={`Scollega ${d.nome}`}
          title="Scollega dal CRM (il file su SharePoint resta)"
          className="grid h-6 w-6 shrink-0 place-items-center rounded text-slate-400 hover:bg-red-50 hover:text-red-600"
        >
          <Trash2 className="h-3.5 w-3.5" />
        </button>
      </div>
    </li>
  );
}
