"use client";

// OPPORTUNITÀ/ASSISTENZA — NOTIFICHE: informazioni che si scrivono e si
// assegnano a qualcuno. (Il collegamento alle email arriverà in fase 2.)
import { Suspense, useState } from "react";
import { useSearchParams } from "next/navigation";
import { LifeBuoy, Plus, X, ArrowLeft } from "lucide-react";
import { ListaTabella, type Colonna } from "@/components/lista-tabella";
import { BottoneSalva, AvvisoCampo } from "@/components/bottone-salva";
import {
  useTickets,
  addTicket,
  updateTicket,
  removeTicket,
  STATO_TICKET_LABELS,
  AGENDA_LABELS,
  AMBITI,
  AMBITO_LABELS,
  AMBITO_BADGE,
  ambitoDi,
  TIPOLOGIE,
  TIPOLOGIA_LABELS,
  gruppoVenditori,
  puoVedereComunicazione,
  type Ticket,
  type StatoTicket,
  type DestinazioneAgenda,
  type AmbitoComunicazione,
  type TipologiaComunicazione,
} from "@/lib/tickets-store";
import { ScegliLavoro, type SceltaLavoro } from "@/components/scegli-lavoro";
import { mettiInAgenda, svuotaAgenda } from "@/lib/comunicazione-agenda";
import { ScegliArgomento } from "@/components/scegli-argomento";
import {
  ARGOMENTO_LABELS,
  type Argomento,
  type ArgomentoTipo,
} from "@/lib/argomenti";
import {
  AssegnatoA,
  AssegnatiTesto,
  testoAssegnati,
  avvisaAssegnati,
} from "@/components/assegnato-a";
import { useTeam, useChiSei } from "@/lib/team-store";
import { useGruppi, idGruppo, type Gruppo } from "@/lib/gruppi-store";
import type { Persona } from "@/lib/team-store";
import { useContestoAttivo } from "@/lib/contesto-store";
import { PRIORITA_LABELS, type Priorita } from "@/lib/lavori-store";
import { cn } from "@/lib/utils";

/** Una data ISO come la vuole il campo «datetime-local», in ora di casa. */
function perInput(iso: string): string {
  const d = new Date(iso);
  const due = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${due(d.getMonth() + 1)}-${due(d.getDate())}T${due(d.getHours())}:${due(d.getMinutes())}`;
}

// "Assegnato a": le notifiche vecchie avevano una persona sola.
const assegnatiDi = (t: Ticket) =>
  t.assegnatiA ?? (t.assegnatoA ? [t.assegnatoA] : []);

/** VENDITE (05/12/2026): la comunicazione va al gruppo Venditori e alla
 *  Proprietà (amministratori e accesso totale). */
function destinatariVendite(gruppi: Gruppo[], team: Persona[]): string[] {
  const v = gruppoVenditori(gruppi);
  const capi = team.filter((p) => p.ruolo === "admin" || p.accessoTotale).map((p) => p.id);
  return [...(v ? [idGruppo(v.id)] : []), ...capi];
}

const STATO_BADGE: Record<StatoTicket, string> = {
  aperto: "bg-red-100 text-red-700",
  in_lavorazione: "bg-amber-100 text-amber-700",
  chiuso: "bg-emerald-100 text-emerald-700",
};

// I parametri dell'indirizzo (?apri=…) richiedono il contorno Suspense.
export default function AssistenzaPage() {
  return (
    <Suspense fallback={null}>
      <PaginaAssistenza />
    </Suspense>
  );
}

function PaginaAssistenza() {
  const tutti = useTickets();
  const team = useTeam();
  const gruppi = useGruppi();
  const io = useChiSei();
  // le Vendite le vede solo chi deve (anche il database le nasconde agli altri)
  const visibili = tutti.filter((t) => puoVedereComunicazione(t, io, gruppi));
  const [soloAmbito, setSoloAmbito] = useState<AmbitoComunicazione | "">("");
  const tickets = soloAmbito ? visibili.filter((t) => ambitoDi(t) === soloAmbito) : visibili;
  const params = useSearchParams();
  const [formAperto, setFormAperto] = useState(false);
  // Arrivando dalle RELAZIONI (?apri=<id>) la notifica si apre già aperta.
  const [schedaId, setSchedaId] = useState<string | null>(
    () => params.get("apri"),
  );

  // Le RELAZIONI di destra seguono la notifica aperta.
  const ticketAperto = visibili.find((t) => t.id === schedaId) ?? null;
  useContestoAttivo(
    ticketAperto
      ? {
          tipo: "ticket",
          id: ticketAperto.id,
          titolo: ticketAperto.titolo,
          aziendaId: ticketAperto.aziendaId,
        }
      : null,
  );

  // La riassegnazione vive nella scheda della notifica: in elenco
  // i dati si leggono soltanto.
  const colonne: Colonna<Ticket>[] = [
    {
      key: "titolo",
      label: "Notifica",
      filtro: (r) => r.titolo,
      render: (r) => (
        <div className="min-w-0">
          <button
            type="button"
            onClick={() => setSchedaId(r.id)}
            className="text-left font-medium text-blue-700 hover:underline"
          >
            {r.titolo}
            {(r.commenti?.length ?? 0) > 0 && (
              <span className="ml-1.5 rounded-full bg-slate-100 px-1.5 text-[10px] font-medium text-slate-500">
                💬 {r.commenti!.length}
              </span>
            )}
          </button>
          {/* SI LEGGE TUTTA (21/09/2026, richiesta dell'utente): prima era
              una riga sola tagliata a metà. Ora va a capo, conserva gli
              «a capo» di chi l'ha scritta e si allarga quanto la colonna. */}
          {r.descrizione && (
            <div className="whitespace-pre-wrap text-xs leading-snug text-slate-500">
              {r.descrizione}
            </div>
          )}
          {/* quando è anche in agenda lo si vede da qui */}
          {r.quando && (
            <div className="text-[11px] font-medium text-slate-400">
              {r.agenda === "calendario"
                ? "📅 in calendario"
                : r.agenda === "compito"
                  ? "✅ compito entro"
                  : "🕑"}{" "}
              {new Date(r.quando).toLocaleString("it-IT", {
                day: "2-digit",
                month: "2-digit",
                year: "numeric",
                hour: "2-digit",
                minute: "2-digit",
              })}
            </div>
          )}
        </div>
      ),
    },
    {
      key: "ambito",
      label: "Ambito",
      filtro: (r) => `${AMBITO_LABELS[ambitoDi(r)]} ${r.tipologia ? TIPOLOGIA_LABELS[r.tipologia] : ""}`,
      render: (r) => (
        <span className="flex flex-col items-start gap-0.5">
          <span className={cn("rounded-full px-2 py-0.5 text-[11px] font-semibold", AMBITO_BADGE[ambitoDi(r)])}>
            {AMBITO_LABELS[ambitoDi(r)]}
          </span>
          {r.tipologia && (
            <span className="text-[11px] text-slate-500">{TIPOLOGIA_LABELS[r.tipologia]}</span>
          )}
        </span>
      ),
    },
    {
      key: "argomento",
      label: "Argomento",
      filtro: (r) => r.collegatoNome ?? r.aziendaNome ?? "",
      render: (r) => {
        const nome = r.collegatoNome ?? r.aziendaNome;
        if (!nome) return <span className="text-slate-300">—</span>;
        return (
          <span className="min-w-0">
            <span className="block truncate text-slate-700">{nome}</span>
            {r.stepTesto && (
              <span className="block truncate text-[11px] text-violet-700">step: {r.stepTesto}</span>
            )}
            <span className="block text-[10px] uppercase tracking-wide text-slate-400">
              {r.collegatoTipo === "voce_preventivo" && ambitoDi(r) === "produzione"
                ? "Progetto"
                : ARGOMENTO_LABELS[r.collegatoTipo ?? "azienda"]}
            </span>
          </span>
        );
      },
    },
    // In elenco si legge soltanto: stato, priorità e assegnatario si
    // cambiano aprendo la scheda (click sul titolo o matita).
    {
      key: "stato",
      label: "Stato",
      filtro: (r) => STATO_TICKET_LABELS[r.stato],
      render: (r) => (
        <span
          className={cn(
            "rounded-full px-2 py-0.5 text-xs font-medium",
            STATO_BADGE[r.stato],
          )}
        >
          {STATO_TICKET_LABELS[r.stato]}
        </span>
      ),
    },
    {
      key: "priorita",
      label: "Priorità",
      filtro: (r) => r.priorita,
      render: (r) => <span className="text-xs">{PRIORITA_LABELS[r.priorita as Priorita]}</span>,
    },
    {
      key: "assegnato",
      label: "Notifica a",
      filtro: (r) => testoAssegnati(assegnatiDi(r), team, gruppi),
      render: (r) => (
        <span className="text-xs">
          <AssegnatiTesto ids={assegnatiDi(r)} />
        </span>
      ),
    },
    {
      key: "data",
      label: "Aperto il",
      render: (r) => (
        <span className="text-xs text-slate-500">
          {new Date(r.createdAt).toLocaleDateString("it-IT")}
        </span>
      ),
    },
  ];

  const aperti = visibili.filter((t) => t.stato !== "chiuso").length;
  // Maschera a video (creazione o notifica aperta) ⇒ niente elenco sotto.
  const aperta = formAperto || ticketAperto != null;

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-2">
        <div>
          <h1 className="flex items-center gap-2 text-2xl font-semibold text-slate-900">
            <LifeBuoy className="h-6 w-6" /> Comunicazioni
            {aperti > 0 && (
              <span className="rounded-full bg-red-100 px-2 py-0.5 text-sm font-medium text-red-700">
                {aperti} aperti
              </span>
            )}
          </h1>
          <p className="text-sm text-slate-500">
            {aperta
              ? "Scheda della notifica."
              : "Le informazioni da far arrivare a qualcuno. (Il collegamento alle email arriverà in fase 2.)"}
          </p>
        </div>
        {!aperta && (
          <button
            type="button"
            onClick={() => {
              setSchedaId(null);
              setFormAperto((v) => !v);
            }}
            className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-2 text-sm font-medium text-white hover:bg-emerald-700"
          >
            {formAperto ? <X className="h-4 w-4" /> : <Plus className="h-4 w-4" />}
            {formAperto ? "Chiudi" : "Crea"}
          </button>
        )}
      </div>

      {/* O l'elenco O la maschera: aperta una notifica (o la creazione), la
          lista generale sparisce. Aperta = la STESSA maschera della creazione,
          già compilata: si modifica e si risalva. */}
      {aperta ? (
        <>
          <button
            type="button"
            onClick={() => {
              setSchedaId(null);
              setFormAperto(false);
            }}
            className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-500 hover:text-slate-800"
          >
            <ArrowLeft className="h-4 w-4" /> Torna all&apos;elenco
          </button>
          {ticketAperto ? (
            <FormNotifica
              key={ticketAperto.id}
              notifica={ticketAperto}
              onDone={() => setSchedaId(null)}
            />
          ) : (
            <FormNotifica onDone={() => setFormAperto(false)} />
          )}
        </>
      ) : (
        <>
        {/* PER AMBITO (05/12/2026): un clic e si vedono solo quelle */}
        <div className="flex flex-wrap items-center gap-1.5">
          {(["", ...AMBITI] as const).map((a) => {
            const n = a ? visibili.filter((t) => ambitoDi(t) === a).length : visibili.length;
            return (
              <button
                key={a || "tutte"}
                type="button"
                onClick={() => setSoloAmbito(a)}
                className={cn(
                  "rounded-full border px-3 py-1 text-xs font-medium",
                  soloAmbito === a
                    ? "border-slate-800 bg-slate-800 text-white"
                    : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50",
                )}
              >
                {a ? AMBITO_LABELS[a] : "Tutte"} <span className="opacity-60">{n}</span>
              </button>
            );
          })}
        </div>
        <ListaTabella
          righe={tickets}
          colonne={colonne}
          onApri={(r) => {
            setFormAperto(false);
            setSchedaId(r.id);
          }}
          onElimina={(r) => {
            // quello che aveva messo in agenda se ne va con lei
            svuotaAgenda(r.agendaIds, r.agenda);
            removeTicket(r.id);
          }}
          vuoto="Nessuna notifica. Tocca Crea per scriverne una."
        />
        </>
      )}
    </div>
  );
}

function FormNotifica({
  notifica,
  onDone,
}: {
  /** se c'è, si sta MODIFICANDO una notifica esistente */
  notifica?: Ticket;
  onDone: () => void;
}) {
  const gruppi = useGruppi();
  const team = useTeam();
  const chiSei = useChiSei();
  const inModifica = !!notifica;
  const [titolo, setTitolo] = useState(notifica?.titolo ?? "");
  // ARGOMENTO: di cosa parla la notifica (azienda, contatto, servizio,
  // preventivo o una singola voce di preventivo).
  const [argomento, setArgomento] = useState<Argomento & { tipo: ArgomentoTipo; id: string }>({
    tipo: notifica?.collegatoTipo ?? "azienda",
    id: notifica?.collegatoId ?? notifica?.aziendaId ?? "",
    collegatoTipo: notifica?.collegatoTipo,
    collegatoId: notifica?.collegatoId,
    collegatoNome: notifica?.collegatoNome,
    aziendaId: notifica?.aziendaId,
    aziendaNome: notifica?.aziendaNome,
  });
  // AMBITO e TIPO (05/12/2026)
  const [ambito, setAmbito] = useState<AmbitoComunicazione>(notifica ? ambitoDi(notifica) : "generica");
  const [tipologia, setTipologia] = useState<TipologiaComunicazione | "">(notifica?.tipologia ?? "");
  // PRODUZIONE: cliente → preventivo → progetto → step
  const [lavoro, setLavoro] = useState<SceltaLavoro>({
    aziendaId: notifica?.aziendaId,
    aziendaNome: notifica?.aziendaNome,
    preventivoId: notifica?.preventivoId,
    rigaId: notifica?.rigaId,
    stepChiave: notifica?.stepChiave,
    stepTesto: notifica?.stepTesto,
    collegatoTipo: notifica?.collegatoTipo,
    collegatoId: notifica?.collegatoId,
    collegatoNome: notifica?.collegatoNome,
  });
  const [descrizione, setDescrizione] = useState(notifica?.descrizione ?? "");
  const [priorita, setPriorita] = useState<"alta" | "media" | "bassa">(
    notifica?.priorita ?? "media",
  );
  const [stato, setStato] = useState<StatoTicket>(notifica?.stato ?? "aperto");
  const [assegnati, setAssegnati] = useState<string[]>(
    notifica ? assegnatiDi(notifica) : [],
  );
  // ── LA COMUNICAZIONE IN AGENDA (21/09/2026) ──────────────────────────
  // Oltre alla campana, la si può mettere nel calendario di chi la riceve:
  // come compito da fare entro quella data, o come appuntamento a quell'ora.
  const [quando, setQuando] = useState(
    notifica?.quando ? perInput(notifica.quando) : "",
  );
  const [agenda, setAgenda] = useState<DestinazioneAgenda | "">(
    notifica?.agenda ?? "",
  );
  const [errore, setErrore] = useState("");

  const salva = () => {
    if (!titolo.trim()) {
      setErrore("Scrivi il titolo della notifica per salvare.");
      return;
    }
    // in agenda ci va qualcosa solo se c'è una data e qualcuno che la riceva
    if (agenda && !quando) {
      setErrore("Scegli quando: senza una data non si può mettere in agenda.");
      return;
    }
    if (agenda && assegnati.length === 0) {
      setErrore(
        "Scegli a chi mandarla: la metto nel calendario di chi la riceve.",
      );
      return;
    }
    if (ambito === "produzione" && !lavoro.aziendaId) {
      setErrore("Per la Produzione scegli almeno il cliente.");
      return;
    }
    setErrore("");
    const quandoIso = quando ? new Date(quando).toISOString() : undefined;
    // a cosa si riferisce: il lavoro (Produzione) o l'argomento (le altre)
    const rif =
      ambito === "produzione"
        ? {
            collegatoTipo: lavoro.collegatoTipo,
            collegatoId: lavoro.collegatoId,
            collegatoNome: lavoro.collegatoNome,
            aziendaId: lavoro.aziendaId,
            aziendaNome: lavoro.aziendaNome,
            preventivoId: lavoro.preventivoId,
            rigaId: lavoro.rigaId,
            stepChiave: lavoro.stepChiave,
            stepTesto: lavoro.stepTesto,
          }
        : {
            collegatoTipo: argomento.collegatoTipo,
            collegatoId: argomento.collegatoId,
            collegatoNome: argomento.collegatoNome,
            aziendaId: argomento.aziendaId,
            aziendaNome: argomento.aziendaNome,
            preventivoId: undefined,
            rigaId: undefined,
            stepChiave: undefined,
            stepTesto: undefined,
          };
    // si rifà da capo: via quello che c'era, poi si ricrea con i dati di
    // adesso — così correggere una comunicazione non lascia doppioni
    svuotaAgenda(notifica?.agendaIds, notifica?.agenda);
    const agendaIds =
      agenda && quandoIso
        ? mettiInAgenda({
            titolo: titolo.trim(),
            descrizione: descrizione.trim() || undefined,
            quando: quandoIso,
            agenda,
            assegnati,
            gruppi,
            team,
            aziendaNome: rif.aziendaNome,
            aziendaId: rif.aziendaId,
            chiId: chiSei?.id,
            chiNome: chiSei?.nome,
          })
        : [];
    const dati = {
      quando: quandoIso,
      agenda: agenda || undefined,
      agendaIds: agendaIds.length > 0 ? agendaIds : undefined,
      ...rif,
      ambito,
      tipologia: tipologia || undefined,
      titolo: titolo.trim(),
      descrizione: descrizione.trim() || undefined,
      priorita,
      assegnatiA: assegnati,
    };
    // Chi era già dentro non va riavvisato: si avvisa solo chi entra ora.
    const prima = notifica ? assegnatiDi(notifica) : [];
    let id = notifica?.id;
    if (notifica) {
      updateTicket(notifica.id, {
        ...dati,
        stato,
        assegnatoA: undefined,
        assegnatoNome: undefined,
      });
    } else {
      id = addTicket({
        ...dati,
        stato: "aperto",
        creatoDaId: chiSei?.id,
        creatoDaNome: chiSei?.nome,
      }).id;
    }
    avvisaAssegnati({
      ids: assegnati.filter((x) => !prima.includes(x)),
      gruppi,
      tipo: "ticket",
      cosa: `la notifica "${titolo.trim()}"`,
      azione: "assegnato",
      // "Dettagli" deve aprire PROPRIO questa notifica, non l'elenco
      href: `/assistenza?apri=${id}`,
      daId: chiSei?.id,
      daNome: chiSei?.nome,
    });
    onDone();
  };

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        salva();
      }}
      className="grid gap-3 rounded-xl border border-slate-200 bg-white p-4 sm:grid-cols-2 lg:grid-cols-4"
    >
      {/* Intestazione: dice se stai creando o modificando */}
      <div className="flex flex-wrap items-baseline justify-between gap-2 sm:col-span-2 lg:col-span-4">
        <span className="text-sm font-semibold text-slate-800">
          {inModifica ? "Modifica notifica" : "Nuova notifica"}
        </span>
        {notifica && (
          <span className="text-xs text-slate-400">
            aperta il {new Date(notifica.createdAt).toLocaleDateString("it-IT")}
            {notifica.creatoDaNome && ` da ${notifica.creatoDaNome}`}
            {notifica.chiusoAt &&
              ` · chiusa il ${new Date(notifica.chiusoAt).toLocaleDateString("it-IT")}`}
          </span>
        )}
      </div>

      {/* AMBITO (decide a chi va e dove esce) e TIPO (05/12/2026) */}
      <div className="sm:col-span-2 lg:col-span-3">
        <span className="mb-1 block text-xs font-medium text-slate-500">Ambito *</span>
        <div className="flex flex-wrap gap-1.5">
          {AMBITI.map((a) => (
            <button
              key={a}
              type="button"
              onClick={() => {
                setAmbito(a);
                // Vendite: a Venditori e Proprietà (si può aggiungere qualcuno)
                if (a === "vendite") {
                  const d = destinatariVendite(gruppi, team);
                  setAssegnati((prima) => [...new Set([...prima, ...d])]);
                }
              }}
              className={cn(
                "rounded-lg border px-3 py-1.5 text-sm font-medium",
                ambito === a
                  ? cn("border-transparent ring-2 ring-slate-800", AMBITO_BADGE[a])
                  : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50",
              )}
            >
              {AMBITO_LABELS[a]}
            </button>
          ))}
        </div>
        <span className="mt-1 block text-[11px] text-slate-400">
          {ambito === "vendite"
            ? "Va al gruppo Venditori e alla Proprietà: le operative non la vedono."
            : ambito === "produzione"
              ? "Legata al lavoro del cliente: si ritrova sul progetto e sullo step."
              : "Resta nella campana di chi la riceve, se vuoi legata a un'azienda."}
        </span>
      </div>
      <label className="block">
        <span className="mb-1 block text-xs font-medium text-slate-500">Tipo</span>
        <select
          value={tipologia}
          onChange={(e) => setTipologia(e.target.value as TipologiaComunicazione | "")}
          className="input"
        >
          <option value="">— Scegli —</option>
          {TIPOLOGIE.map((t) => (
            <option key={t} value={t}>
              {TIPOLOGIA_LABELS[t]}
            </option>
          ))}
        </select>
      </label>
      <label className="relative block lg:col-span-2">
        <span className="mb-1 block text-xs font-medium text-slate-500">
          Notifica *
        </span>
        <input
          value={titolo}
          onChange={(e) => {
            setTitolo(e.target.value);
            if (errore) setErrore("");
          }}
          autoFocus
          placeholder="Es. Richiamare il cliente per il rinnovo"
          className={cn("input", errore && "border-red-400")}
        />
        <AvvisoCampo testo={errore} />
      </label>
      {/* A cosa si riferisce: il lavoro per la Produzione, se no l'argomento */}
      {ambito === "produzione" ? (
        <div className="sm:col-span-2 lg:col-span-4">
          <ScegliLavoro
            valore={lavoro}
            onChange={(s) => {
              setLavoro(s);
              if (errore) setErrore("");
            }}
          />
        </div>
      ) : (
        <div className="sm:col-span-2 lg:col-span-2">
          <ScegliArgomento
            tipo={argomento.tipo}
            id={argomento.id}
            onChange={setArgomento}
          />
        </div>
      )}
      <label className="block">
        <span className="mb-1 block text-xs font-medium text-slate-500">
          Priorità
        </span>
        <select
          value={priorita}
          onChange={(e) =>
            setPriorita(e.target.value as "alta" | "media" | "bassa")
          }
          className="input"
        >
          <option value="alta">🔴 Alta</option>
          <option value="media">🟡 Media</option>
          <option value="bassa">🟢 Bassa</option>
        </select>
      </label>
      {/* DESCRIZIONE SU PIÙ RIGHE (21/09/2026, richiesta dell'utente):
          era una riga sola e i testi lunghi non si leggevano. */}
      <label className="block sm:col-span-2 lg:col-span-4">
        <span className="mb-1 block text-xs font-medium text-slate-500">
          Descrizione
        </span>
        <textarea
          value={descrizione}
          onChange={(e) => setDescrizione(e.target.value)}
          rows={4}
          placeholder="Dettagli utili per chi la riceve…"
          className="input w-full"
        />
      </label>

      {/* QUANDO, E DOVE FINISCE (21/09/2026, richiesta dell'utente): la
          comunicazione va sempre nella campana; con una data può anche
          entrare nel calendario di chi la riceve — un compito da fare
          entro quel giorno, o un appuntamento a quell'ora. */}
      <label className="block sm:col-span-2">
        <span className="mb-1 block text-xs font-medium text-slate-500">
          Quando <span className="text-slate-400">· facoltativo</span>
        </span>
        <input
          type="datetime-local"
          value={quando}
          onChange={(e) => setQuando(e.target.value)}
          className="input"
        />
      </label>
      <fieldset className="block sm:col-span-2">
        <legend className="mb-1 block text-xs font-medium text-slate-500">
          Oltre alla campana
        </legend>
        <div className="flex flex-wrap items-center gap-3 rounded-lg border border-slate-200 px-2.5 py-2">
          {(
            [
              ["", "Solo notifica"],
              ["compito", AGENDA_LABELS.compito],
              ["calendario", AGENDA_LABELS.calendario],
            ] as const
          ).map(([valore, etichetta]) => (
            <label
              key={etichetta}
              className="inline-flex cursor-pointer items-center gap-1.5 text-xs text-slate-700"
            >
              <input
                type="radio"
                name="agenda"
                checked={agenda === valore}
                onChange={() => setAgenda(valore)}
                className="h-3.5 w-3.5"
              />
              {etichetta}
            </label>
          ))}
        </div>
        <span className="mt-1 block text-[11px] text-slate-400">
          Finisce nel calendario di chi è in «Manda notifica a».
        </span>
      </fieldset>
      {/* Lo stato si cambia solo su una notifica che esiste già */}
      {inModifica && (
        <label className="block">
          <span className="mb-1 block text-xs font-medium text-slate-500">
            Stato
          </span>
          <select
            value={stato}
            onChange={(e) => setStato(e.target.value as StatoTicket)}
            className="input"
          >
            {(Object.keys(STATO_TICKET_LABELS) as StatoTicket[]).map((s) => (
              <option key={s} value={s}>
                {STATO_TICKET_LABELS[s]}
              </option>
            ))}
          </select>
        </label>
      )}
      <div className="sm:col-span-2 lg:col-span-4">
        <AssegnatoA
          value={assegnati}
          onChange={setAssegnati}
          autoIo={!inModifica}
          hint="Chi è qui riceve la notifica e se la ritrova fra le sue cose da gestire. Vale anche un gruppo di lavoro."
        />
      </div>
      <div className="flex items-end justify-end gap-2 sm:col-span-2 lg:col-span-4">
        <button
          type="button"
          onClick={onDone}
          className="rounded-lg border border-slate-200 px-4 py-2 text-sm font-medium text-slate-600 hover:bg-slate-50"
        >
          Annulla
        </button>
        <BottoneSalva onSalva={salva}>Salva</BottoneSalva>
      </div>
    </form>
  );
}
