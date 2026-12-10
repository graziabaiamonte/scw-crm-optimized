"use client";

// AZIENDE — lista tabellare stile vtenext sull'anagrafica aziende
// (il record è il Contatto attuale; la classificazione è la "relazione").
import { useMemo, useState } from "react";
import Link from "next/link";
import { Building2, Plus, X, ArrowLeft, ArrowUpRight } from "lucide-react";
import { useRole } from "@/components/role-context";
import { ListaTabella, type Colonna } from "@/components/lista-tabella";
import { SchedaAzienda } from "@/components/scheda-azienda";
import { MultiScelta } from "@/components/multi-scelta";
import {
  AssegnatoA,
  AssegnatiTesto,
  testoAssegnati,
  useAssegnatoIniziale,
  avvisaAssegnati,
} from "@/components/assegnato-a";
import { colonnaNumero } from "@/components/numero-progressivo";
import {
  useTutteInterazioni,
  ultimoStepFatto,
  TIPO_INTERAZIONE_LABELS,
} from "@/lib/interazioni-store";
import { useOpportunita, opportunitaDi, faseLeggibile } from "@/lib/opportunita-store";
import { useNumeri } from "@/lib/progressivi-store";
import { useContestoAttivo } from "@/lib/contesto-store";
import { useChiSei, useTeam } from "@/lib/team-store";
import { useGruppi } from "@/lib/gruppi-store";
import { BottoneSalva, AvvisoCampo } from "@/components/bottone-salva";
import { ComboRicerca } from "@/components/combo-ricerca";
import { BadgeTipo, SceltaTipo, ETICHETTA_TIPO } from "@/components/tipo-relazione";
import { cn } from "@/lib/utils";
import { SceltaAree, erroreAree } from "@/components/scelta-aree";
import { useLavori } from "@/lib/lavori-store";
import { useCompiti } from "@/lib/compiti-store";
import { useTickets } from "@/lib/tickets-store";
import { useProgettoSospeso } from "@/lib/sospensioni";
import { attivitaApertePerAzienda } from "@/lib/collegati-cliente";
import {
  AvvisoAziendeSimili,
  useControlloDoppioni,
} from "@/components/avviso-aziende-simili";
import {
  useContatti,
  addContatto,
  removeContatto,
  relazioneDi,
  zoneVisibili,
  madreDi,
  settoriDi,
  settoriDisponibili,
  type Contatto,
  type Relazione,
} from "@/lib/contatti-store";

export default function AziendePage() {
  const { role } = useRole();
  const contatti = useContatti();
  const team = useTeam();
  const gruppi = useGruppi();
  const [creaAperto, setCreaAperto] = useState(false);
  // per la colonna «Ultimo step» (09/09/2026)
  const interazioni = useTutteInterazioni();
  const opportunita = useOpportunita();
  // Azienda aperta in scheda SOPRA l'elenco (come per i Contatti).
  const [apertaId, setApertaId] = useState<string | null>(null);
  const aperta = contatti.find((c) => c.id === apertaId) ?? null;
  // Le RELAZIONI di destra seguono l'azienda aperta in scheda.
  useContestoAttivo(
    aperta
      ? { tipo: "azienda", id: aperta.id, titolo: aperta.azienda || aperta.nome }
      : null,
  );

  // Fornitori visibili solo a referente + capo (regola confermata).
  const zone = zoneVisibili(role);
  // I FILTRI RAPIDI (09/12/2026, task B7, mock 6): «Solo clienti»,
  // «Fornitori», «Partner». Uno alla volta; un secondo clic lo toglie. Il
  // chip Fornitori c'è solo per chi vede quella zona.
  const [soloZona, setSoloZona] = useState<Relazione | null>(null);
  const righe = contatti.filter(
    (c) =>
      zone.includes(relazioneDi(c)) && (!soloZona || relazioneDi(c) === soloZona),
  );
  const chipZone = (
    [
      ["cliente", "Solo clienti"],
      ["fornitore", "Fornitori"],
      ["partner", "Partner"],
    ] as [Relazione, string][]
  ).filter(([z]) => zone.includes(z));

  // LE ATTIVITÀ APERTE per azienda (09/12/2026, task B7): progetti, compiti
  // e comunicazioni non in «Fatto», con le regole della Bacheca. Si
  // calcolano UNA volta per tutte le aziende, scorrendo ogni archivio una
  // volta sola (vedi `attivitaApertePerAzienda`), non riga per riga.
  const lavori = useLavori();
  const compiti = useCompiti();
  const tickets = useTickets();
  const sospeso = useProgettoSospeso();
  const aperte = useMemo(
    () => attivitaApertePerAzienda({ lavori, compiti, tickets }, contatti, sospeso),
    [lavori, compiti, tickets, contatti, sospeso],
  );
  const massimoAperte = Math.max(1, ...righe.map((r) => aperte.get(r.id) ?? 0));
  // Numero progressivo: assegnato su TUTTE le aziende (non solo su quelle che
  // questo ruolo vede), così il numero di un'azienda è sempre lo stesso.
  const numeri = useNumeri("aziende", contatti);

  // Apre la scheda dell'azienda: l'elenco resta visibile sotto.
  const apriScheda = (r: Contatto) => {
    setCreaAperto(false);
    setApertaId(r.id);
    if (typeof window !== "undefined")
      window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const colonne: Colonna<Contatto>[] = [
    colonnaNumero<Contatto>("aziende", numeri),
    {
      key: "nome",
      label: "Nome Azienda",
      filtro: (r) => r.azienda || r.nome,
      render: (r) => (
        <button
          type="button"
          onClick={() => apriScheda(r)}
          title="Apri la scheda dell'azienda"
          className="font-medium text-blue-700 hover:underline"
        >
          {r.azienda || r.nome}
        </button>
      ),
    },
    {
      key: "aperte",
      label: "Attività aperte",
      // ordinando, chi ha più lavoro aperto sale in cima
      ordina: (r) => aperte.get(r.id) ?? 0,
      render: (r) => {
        const n = aperte.get(r.id) ?? 0;
        if (n === 0) return <span className="text-slate-300">0</span>;
        return (
          <span
            className="inline-flex items-center gap-2"
            title="Progetti, compiti e comunicazioni non ancora in «Fatto»"
          >
            <b className="w-7 text-right text-sm font-semibold tabular-nums text-slate-800">
              {n}
            </b>
            <span
              className="h-1.5 rounded-full bg-teal-600"
              style={{ width: `${Math.max(4, Math.round((n / massimoAperte) * 96))}px` }}
            />
          </span>
        );
      },
    },
    // IL TIPO (10/10/2026, richiesta dell'utente): cliente, fornitore,
    // partner o prospect, a colpo d'occhio
    {
      key: "tipo",
      label: "Tipo",
      filtro: (r) => ETICHETTA_TIPO[relazioneDi(r)],
      render: (r) => <BadgeTipo tipo={relazioneDi(r)} />,
    },
    {
      key: "membroDi",
      label: "Membro di",
      filtro: (r) => {
        const m = madreDi(contatti, r);
        return m ? m.azienda || m.nome : "";
      },
      // In elenco si LEGGE soltanto: la modifica si fa entrando nella scheda
      // dell'azienda (regola valida per tutte le liste anagrafiche).
      render: (r) => {
        const m = madreDi(contatti, r);
        return m ? (
          <span className="text-slate-700">{m.azienda || m.nome}</span>
        ) : (
          <span className="text-slate-300">—</span>
        );
      },
    },
    // La colonna "Pipeline" resta tolta (richiesta dell'utente): lo stadio
    // si gestisce dal profilo dell'azienda.
    {
      key: "email",
      label: "Email",
      filtro: (r) => r.email ?? "",
      render: (r) =>
        r.email ? (
          <a href={`mailto:${r.email}`} className="text-blue-600 hover:underline">
            {r.email}
          </a>
        ) : (
          <span className="text-slate-300">—</span>
        ),
    },
    {
      key: "telefono",
      label: "Telefono",
      filtro: (r) => r.telefono ?? "",
      render: (r) => r.telefono ?? <span className="text-slate-300">—</span>,
    },
    {
      key: "settore",
      label: "Settore",
      filtro: (r) => settoriDi(r).join(" "),
      render: (r) => {
        const s = settoriDi(r);
        return s.length ? (
          <span className="flex flex-wrap gap-1">
            {s.map((x) => (
              <span
                key={x}
                className="rounded-full bg-slate-100 px-2 py-0.5 text-xs text-slate-600"
              >
                {x}
              </span>
            ))}
          </span>
        ) : (
          <span className="text-slate-300">—</span>
        );
      },
    },
    // «ULTIMO STEP» (09/09/2026): l'ultima cosa fatta dai venditori con
    // questa azienda (o coi suoi contatti) e le opportunità aperte
    {
      key: "ultimoStep",
      label: "Ultimo step",
      // ordinando, conta QUANDO: in cima le aziende sentite più di recente
      ordina: (r) => {
        const u = ultimoStepFatto(interazioni, { aziendaId: r.id });
        return u ? new Date(u.data) : null;
      },
      filtro: (r) => {
        const u = ultimoStepFatto(interazioni, { aziendaId: r.id });
        return u ? `${TIPO_INTERAZIONE_LABELS[u.tipo]} ${u.testo ?? ""}` : "";
      },
      render: (r) => {
        const u = ultimoStepFatto(interazioni, { aziendaId: r.id });
        const aperte = opportunitaDi(opportunita, { aziendaId: r.id }).filter(
          (o) => o.stato === "aperta",
        );
        if (!u && aperte.length === 0)
          return <span className="text-slate-300">—</span>;
        return (
          <span className="block max-w-[16rem] truncate text-xs text-slate-600">
            {u
              ? `${TIPO_INTERAZIONE_LABELS[u.tipo]} ${new Date(u.data).toLocaleDateString("it-IT", { day: "2-digit", month: "2-digit" })}${u.testo ? `: ${u.testo}` : ""}`
              : "nessuno step"}
            {aperte.length > 0 && (
              <span className="ml-1 rounded-full bg-blue-100 px-1.5 text-[10px] font-medium text-blue-700">
                {aperte.map((o) => `${o.areaNome} · ${faseLeggibile(o)}`).join(", ")}
              </span>
            )}
          </span>
        );
      },
    },
    {
      key: "assegnati",
      label: "Notifica a",
      filtro: (r) => testoAssegnati(r.assegnatiA, team, gruppi),
      // Sola lettura: si cambia entrando nella scheda.
      render: (r) => <AssegnatiTesto ids={r.assegnatiA} />,
    },
  ];

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-2">
        <div>
          <h1 className="flex items-center gap-2 text-2xl font-semibold text-slate-900">
            <Building2 className="h-6 w-6" /> Aziende
          </h1>
          <p className="text-sm text-slate-500">
            {aperta
              ? "Scheda dell'azienda."
              : `Tutte le ragioni sociali: prospect, clienti, partner${
                  zone.includes("fornitore") ? ", fornitori" : ""
                }.`}
          </p>
        </div>
        {/* Il pulsante Password sta DENTRO la scheda della singola azienda */}
        {!aperta && (
          <button
            type="button"
            onClick={() => {
              setApertaId(null);
              setCreaAperto((v) => !v);
            }}
            className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-2 text-sm font-medium text-white hover:bg-emerald-700"
          >
            {creaAperto ? <X className="h-4 w-4" /> : <Plus className="h-4 w-4" />}
            {creaAperto ? "Chiudi" : "Crea"}
          </button>
        )}
      </div>

      {creaAperto && !aperta && (
        <CreaAzienda
          aziende={righe}
          onDone={() => setCreaAperto(false)}
          onApri={apriScheda}
        />
      )}

      {/* O l'elenco O la scheda: aperta un'azienda, la lista generale sparisce. */}
      {aperta ? (
        <>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <button
              type="button"
              onClick={() => setApertaId(null)}
              className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-500 hover:text-slate-800"
            >
              <ArrowLeft className="h-4 w-4" /> Torna all&apos;elenco
            </button>
            {/* la scheda cliente «tutto in uno» (09/12/2026, Fase B) */}
            <Link
              href={`/vendita/${aperta.id}?ritorno=/aziende`}
              className="inline-flex items-center gap-1 text-sm font-medium text-blue-700 hover:underline"
            >
              Apri la scheda completa <ArrowUpRight className="h-4 w-4" />
            </Link>
          </div>
          <SchedaAzienda
            contatto={aperta}
            tutte={contatti}
            onChiudi={() => setApertaId(null)}
          />
        </>
      ) : (
        <>
        <div className="flex flex-wrap items-center gap-2">
          {chipZone.map(([z, etichetta]) => (
            <button
              key={z}
              type="button"
              onClick={() => setSoloZona((v) => (v === z ? null : z))}
              aria-pressed={soloZona === z}
              className={cn(
                "rounded-full border px-3 py-1 text-xs font-medium",
                soloZona === z
                  ? "border-slate-900 bg-slate-900 text-white"
                  : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50",
              )}
            >
              {etichetta}
            </button>
          ))}
        </div>
        <ListaTabella
          righe={righe}
          colonne={colonne}
          onApri={apriScheda}
          onElimina={(r) => removeContatto(r.id)}
          vuoto="Nessuna azienda. Tocca Crea o importa da Excel dalla pagina Vendita."
        />
        </>
      )}
    </div>
  );
}

function CreaAzienda({
  aziende,
  onDone,
  onApri,
}: {
  aziende: Contatto[];
  onDone: () => void;
  /** «Apri quella»: l'azienda simile che c'è già */
  onApri: (a: Contatto) => void;
}) {
  const [ragione, setRagione] = useState("");
  const gruppi = useGruppi();
  // Il TIPO si sceglie già qui (10/10/2026): di base nasce prospect.
  const [classificazione, setClassificazione] = useState<Relazione>("contatto");
  const [telefono, setTelefono] = useState("");
  const [email, setEmail] = useState("");
  const [settori, setSettori] = useState<string[]>([]);
  const [membroDiId, setMembroDiId] = useState("");
  const [errore, setErrore] = useState("");
  // le aree operative: almeno una (25/11/2026)
  const [aree, setAree] = useState<string[]>([]);
  const [provato, setProvato] = useState(false);
  // Chi va informato di questo inserimento (parte con l'utente corrente)
  const chiSei = useChiSei();
  const [assegnati, setAssegnati] = useState<string[]>(
    useAssegnatoIniziale(),
  );
  // ESISTE GIÀ? (13/10/2026, il caso Canobbio)
  const doppioni = useControlloDoppioni({ nome: ragione, telefono, email });
  const [insistito, setInsistito] = useState(false);

  const salva = () => {
    // Senza ragione sociale non si salva: prima non succedeva nulla e
    // sembrava che il pulsante fosse rotto.
    if (!ragione.trim()) {
      setErrore("Scrivi la ragione sociale per salvare.");
      return;
    }
    if (erroreAree(aree)) {
      setProvato(true);
      return;
    }
    setErrore("");
    if (doppioni.daControllare) {
      setInsistito(true);
      return;
    }
    const creata = addContatto({
      tipo: classificazione === "contatto" ? "lead" : "da_fare",
      relazione: classificazione,
      nome: "",
      azienda: ragione.trim(),
      telefono: telefono.trim() || undefined,
      email: email.trim() || undefined,
      settori: settori.length ? settori : undefined,
      membroDiId: membroDiId || undefined,
      areeOperative: aree,
      assegnatiA: assegnati,
      stage: classificazione === "contatto" ? "nuovo" : undefined,
      clienteDal:
        classificazione === "cliente" ? new Date().toISOString() : undefined,
    });
    // creata dopo «è un'altra»: lo sa la Proprietà (13/10/2026)
    doppioni.avvisaSeCreata(ragione);
    // Avvisa negli Alert chi è stato messo in "Assegnato a"
    avvisaAssegnati({
      ids: assegnati,
      gruppi,
      tipo: "azienda",
      cosa: ragione.trim(),
      azione: "creato",
      href: creata ? `/vendita/${creata.id}` : "/aziende",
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
      className="grid gap-3 rounded-xl border border-slate-200 bg-white p-4 sm:grid-cols-2 lg:grid-cols-5"
    >
      <label className="relative block lg:col-span-2">
        <span className="mb-1 block text-xs font-medium text-slate-500">
          Ragione sociale *
        </span>
        <input
          value={ragione}
          onChange={(e) => {
            setRagione(e.target.value);
            if (errore) setErrore("");
          }}
          autoFocus
          placeholder="Es. Rossi SRL"
          className={cn("input", errore && "border-red-400")}
        />
        <AvvisoCampo testo={errore} />
      </label>
      {doppioni.simili.length > 0 && (
        <div className="sm:col-span-2 lg:col-span-5">
          <AvvisoAziendeSimili
            simili={doppioni.simili}
            daControllare={doppioni.daControllare}
            onConferma={doppioni.conferma}
            onScegli={onApri}
            insistito={insistito}
          />
        </div>
      )}
      <label className="block">
        <span className="mb-1 block text-xs font-medium text-slate-500">
          Telefono
        </span>
        <input
          value={telefono}
          onChange={(e) => setTelefono(e.target.value)}
          className="input"
        />
      </label>
      <label className="block">
        <span className="mb-1 block text-xs font-medium text-slate-500">
          Email
        </span>
        <input
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          className="input"
        />
      </label>
      <div className="block">
        <span className="mb-1 block text-xs font-medium text-slate-500">
          Settore <span className="text-slate-400">(uno o più)</span>
        </span>
        <MultiScelta
          ariaLabel="Settore"
          valori={settori}
          opzioni={settoriDisponibili(aziende)}
          onChange={setSettori}
        />
      </div>
      <label className="block">
        <span className="mb-1 block text-xs font-medium text-slate-500">
          Tipo
        </span>
        <SceltaTipo
          value={classificazione}
          onChange={(v) => setClassificazione((v || "contatto") as Relazione)}
        />
      </label>
      {/* Gruppo aziendale: se questa azienda fa capo a un'altra del CRM
          (es. è cliente di un nostro cliente), la si collega qui. */}
      <div className="block lg:col-span-2">
        <span className="mb-1 block text-xs font-medium text-slate-500">
          Membro di (azienda madre)
        </span>
        <ComboRicerca
          ariaLabel="Membro di"
          className="[&_button]:py-2 [&_input]:py-2"
          valore={membroDiId}
          opzioni={aziende.map((a) => ({
            id: a.id,
            label: a.azienda || a.nome,
          }))}
          onChange={setMembroDiId}
          etichettaVuoto="— nessuna: azienda indipendente —"
          placeholder="Scrivi il nome per cercare…"
        />
      </div>
      {/* le aree operative, obbligatorie (25/11/2026) */}
      <div className="sm:col-span-2 lg:col-span-5">
        <SceltaAree value={aree} onChange={setAree} mostraErrore={provato} />
      </div>
      {/* Chi va informato di questo inserimento */}
      <div className="sm:col-span-2 lg:col-span-5">
        <AssegnatoA value={assegnati} onChange={setAssegnati} />
      </div>

      <div className="flex items-end justify-end gap-2 lg:col-span-5">
        <button
          type="button"
          onClick={onDone}
          className="rounded-lg border border-slate-200 px-4 py-2 text-sm font-medium text-slate-600 hover:bg-slate-50"
        >
          Annulla
        </button>
        <BottoneSalva onSalva={salva}>Salva azienda</BottoneSalva>
      </div>
    </form>
  );
}
