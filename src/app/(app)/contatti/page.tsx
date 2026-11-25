"use client";

// CONTATTI — persone/referenti collegati alle Aziende (stile vtenext).
import { Suspense, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Contact, Plus, X, KeyRound, BellRing } from "lucide-react";
import {
  DiarioContatto,
  fmtGiorno,
  testoGiorni,
} from "@/components/diario-contatto";
import {
  useTutteInterazioni,
  ultimoStepFatto,
  TIPO_INTERAZIONE_LABELS,
} from "@/lib/interazioni-store";
import { useOpportunita, opportunitaDi, faseLeggibile } from "@/lib/opportunita-store";
import { ListaTabella, type Colonna } from "@/components/lista-tabella";
import { BottoneSalva, AvvisoCampo } from "@/components/bottone-salva";
import { ComboRicerca } from "@/components/combo-ricerca";
import { ComboAzienda } from "@/components/combo-azienda";
import {
  AssegnatoA,
  AssegnatiTesto,
  testoAssegnati,
  useAssegnatoIniziale,
  avvisaAssegnati,
  avvisaCambioAssegnati,
} from "@/components/assegnato-a";
import { colonnaNumero, BadgeNumero } from "@/components/numero-progressivo";
import { useNumeri, numeroDi } from "@/lib/progressivi-store";
import { useContestoAttivo } from "@/lib/contesto-store";
import { useChiSei, useTeam } from "@/lib/team-store";
import { useGruppi } from "@/lib/gruppi-store";
import { cn } from "@/lib/utils";
import {
  usePersone,
  addPersonaContatto,
  updatePersonaContatto,
  removePersonaContatto,
  giorniAlRisentire,
  TIPI_RICORRENZA,
  TIPO_RICORRENZA_LABELS,
  type TipoRicorrenza,
  type PersonaContatto,
} from "@/lib/persone-store";
import { useContatti, relazioneDi, zoneVisibili, type Relazione } from "@/lib/contatti-store";
import {
  BadgeTipo,
  SceltaTipo,
  ETICHETTA_TIPO,
  tipoPersona,
} from "@/components/tipo-relazione";
import { useAreeOperative, nomiAree } from "@/lib/aree-operative-store";
import {
  CONSENSI_NEWSLETTER,
  CONSENSO_LABELS,
  ORIGINE_CONSENSO_LABELS,
  newsletterRicevute,
  type ConsensoNewsletter,
  type OrigineConsenso,
} from "@/lib/newsletter-store";
import { useRole } from "@/components/role-context";

// I parametri dell'indirizzo (?apri=…) richiedono il contorno Suspense.
export default function ContattiPage() {
  return (
    <Suspense fallback={null}>
      <PaginaContatti />
    </Suspense>
  );
}

function PaginaContatti() {
  const router = useRouter();
  const params = useSearchParams();
  const { role } = useRole();
  const persone = usePersone();
  const aziende = useContatti();
  const team = useTeam();
  const gruppi = useGruppi();
  // sottoscrizione alle aree: la colonna «Aree» si ridisegna se cambiano
  useAreeOperative();
  // per la colonna «Ultimo step» (09/09/2026)
  const interazioni = useTutteInterazioni();
  const opportunita = useOpportunita();
  const zone = zoneVisibili(role);
  const [formAperto, setFormAperto] = useState(false);
  // Arrivando dalle RELAZIONI (?apri=<id>) la scheda si apre già aperta.
  const [apertaId, setApertaId] = useState<string | null>(
    () => params.get("apri"),
  );
  // …e se il ?apri= cambia mentre si è già qui (dal «contatto al volo»
  // o dalla Dashboard) la scheda giusta si apre lo stesso (09/09/2026).
  const apriParam = params.get("apri");
  const [ultimoApri, setUltimoApri] = useState(apriParam);
  if (apriParam !== ultimoApri) {
    // stato derivato dall'indirizzo: si aggiusta durante il disegno,
    // senza passare da un effetto (regola di React)
    setUltimoApri(apriParam);
    if (apriParam) {
      setApertaId(apriParam);
      setFormAperto(false);
    }
  }
  const inModifica = persone.find((p) => p.id === apertaId) ?? null;
  const setInModifica = (p: PersonaContatto | null) => setApertaId(p?.id ?? null);
  const numeri = useNumeri("contatti", persone);

  // Le RELAZIONI di destra seguono la persona aperta.
  useContestoAttivo(
    inModifica
      ? {
          tipo: "contatto",
          id: inModifica.id,
          titolo: inModifica.nome,
          aziendaId: inModifica.aziendaId,
        }
      : null,
  );

  // Aziende selezionabili (rispettando il gating fornitori).
  const aziendeVisibili = aziende
    .filter((a) => zone.includes(relazioneDi(a)))
    .sort((a, b) => (a.azienda || a.nome).localeCompare(b.azienda || b.nome));

  // Apre la scheda della persona (la STESSA della creazione, precompilata).
  const apriScheda = (r: PersonaContatto) => {
    setFormAperto(false);
    setInModifica(r);
    if (typeof window !== "undefined")
      window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const colonne: Colonna<PersonaContatto>[] = [
    colonnaNumero<PersonaContatto>("contatti", numeri),
    {
      key: "nome",
      label: "Nome",
      filtro: (r) => r.nome,
      // Il nome è cliccabile: apre la scheda con tutti i campi modificabili.
      render: (r) => (
        <button
          type="button"
          onClick={() => apriScheda(r)}
          title="Apri la scheda del contatto"
          className="text-left font-medium text-blue-700 hover:underline"
        >
          {r.nome}
        </button>
      ),
    },
    {
      key: "azienda",
      label: "Azienda",
      filtro: (r) => r.aziendaNome ?? "",
      render: (r) =>
        r.aziendaId ? (
          <button
            type="button"
            onClick={() => router.push(`/vendita/${r.aziendaId}`)}
            className="text-blue-700 hover:underline"
          >
            {r.aziendaNome}
          </button>
        ) : (
          <span className="text-slate-300">—</span>
        ),
    },
    // IL TIPO (10/10/2026): il suo, o quello della sua azienda
    {
      key: "tipo",
      label: "Tipo",
      filtro: (r) => {
        const t = tipoPersona(r, aziende).tipo;
        return t ? ETICHETTA_TIPO[t] : "";
      },
      render: (r) => <BadgeTipo {...tipoPersona(r, aziende)} />,
    },
    {
      key: "ruolo",
      label: "Ruolo",
      filtro: (r) => r.ruolo ?? "",
      render: (r) => r.ruolo ?? <span className="text-slate-300">—</span>,
    },
    // Le AREE OPERATIVE del contatto (25/08/2026): filtrabili per nome
    {
      key: "aree",
      label: "Aree",
      filtro: (r) => nomiAree(r.areeOperative).join(", "),
      render: (r) => {
        const nomi = nomiAree(r.areeOperative);
        return nomi.length > 0 ? (
          <span className="text-xs text-slate-600">{nomi.join(", ")}</span>
        ) : (
          <span className="text-slate-300">—</span>
        );
      },
    },
    {
      key: "telefono",
      label: "Telefono",
      filtro: (r) => r.telefono ?? "",
      render: (r) =>
        r.telefono ? (
          <a href={`tel:${r.telefono}`} className="text-blue-600 hover:underline">
            {r.telefono}
          </a>
        ) : (
          <span className="text-slate-300">—</span>
        ),
    },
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
    // «RISENTIRE IL…» (09/09/2026): il prossimo contatto deciso nel diario
    {
      key: "risentire",
      label: "Da risentire",
      // per DATA, non per come è scritta; chi non va risentito sta in fondo
      ordina: (r) => (r.risentireIl ? new Date(r.risentireIl) : null),
      filtro: (r) => r.risentireIl ?? "",
      render: (r) => {
        const g = giorniAlRisentire(r);
        if (g === null) return <span className="text-slate-300">—</span>;
        return (
          <span
            className={cn(
              "inline-flex items-center gap-1 whitespace-nowrap rounded-full px-1.5 py-0.5 text-[11px] font-medium tabular-nums",
              g < 0
                ? "bg-red-100 text-red-700"
                : g === 0
                  ? "bg-amber-100 text-amber-800"
                  : "bg-slate-100 text-slate-600",
            )}
          >
            <BellRing className="h-3 w-3" />
            {fmtGiorno(r.risentireIl)} · {testoGiorni(g)}
          </span>
        );
      },
    },
    // «ULTIMO STEP» (09/09/2026): l'ultima cosa fatta col contatto e su
    // quante opportunità aperte si sta muovendo
    {
      key: "ultimoStep",
      label: "Ultimo step",
      // ordinando, conta QUANDO: in cima i contatti sentiti più di recente
      // (o, al contrario, quelli fermi da più tempo)
      ordina: (r) => {
        const u = ultimoStepFatto(interazioni, { personaId: r.id });
        return u ? new Date(u.data) : null;
      },
      filtro: (r) => {
        const u = ultimoStepFatto(interazioni, { personaId: r.id });
        return u ? `${TIPO_INTERAZIONE_LABELS[u.tipo]} ${u.testo ?? ""}` : "";
      },
      render: (r) => {
        const u = ultimoStepFatto(interazioni, { personaId: r.id });
        const aperte = opportunitaDi(opportunita, { personaId: r.id }).filter(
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
      render: (r) => <AssegnatiTesto ids={r.assegnatiA} />,
    },
  ];

  // SCHEDA APERTA ⇒ L'ELENCO SPARISCE (regola di casa, 14/08/2026: «se poi
  // ci entro dentro devo vedere tutti i suoi dati ma non più la lista»).
  // Contatti era rimasta l'ultima con la maschera sovrapposta: allineata
  // il 19/08/2026 su segnalazione dell'utente.
  const aperta = formAperto || !!inModifica;

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-2">
        <div>
          <h1 className="flex items-center gap-2 text-2xl font-semibold text-slate-900">
            <Contact className="h-6 w-6" /> Contatti
          </h1>
          <p className="text-sm text-slate-500">
            {inModifica
              ? "Scheda del contatto."
              : formAperto
                ? "Nuovo contatto."
                : "Le persone: referenti e interlocutori collegati alle aziende."}
          </p>
        </div>
        {/* Il pulsante Password sta DENTRO la scheda del singolo contatto;
            con una scheda aperta il Crea si nasconde (si torna con la X). */}
        {!aperta && (
          <div className="flex items-center gap-2">
            {/* Il calendario dei venditori è uscito da qui (11/09/2026,
                richiesta dell'utente): ha una voce di menù sua, «Vendite».
                Nei Contatti resta il contatto e la sua storia. */}
            <button
              type="button"
              onClick={() => {
                setInModifica(null);
                setFormAperto(true);
              }}
              className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-2 text-sm font-medium text-white hover:bg-emerald-700"
            >
              <Plus className="h-4 w-4" /> Crea
            </button>
          </div>
        )}
      </div>

      {aperta ? (
        <>
          <FormPersona
            persona={inModifica}
            aziende={aziendeVisibili.map((a) => ({
              id: a.id,
              nome: a.azienda || a.nome,
              relazione: relazioneDi(a),
            }))}
            onDone={() => {
              setFormAperto(false);
              setInModifica(null);
            }}
          />
          {/* IL DIARIO «COSA ABBIAMO FATTO» (09/09/2026): sotto la scheda,
              solo per un contatto già salvato. Non è una relazione ma la
              storia del contatto stesso, per questo sta qui e non a destra. */}
          {inModifica && <DiarioContatto persona={inModifica} />}
        </>
      ) : (
        <ListaTabella
          righe={persone}
          colonne={colonne}
          onApri={apriScheda}
          onElimina={(r) => removePersonaContatto(r.id)}
          vuoto="Nessun contatto ancora. Tocca Crea per aggiungere una persona."
        />
      )}
    </div>
  );
}

function FormPersona({
  persona,
  aziende,
  onDone,
}: {
  persona: PersonaContatto | null;
  aziende: { id: string; nome: string; relazione: Relazione }[];
  onDone: () => void;
}) {
  const [nome, setNome] = useState(persona?.nome ?? "");
  const [aziendaId, setAziendaId] = useState(persona?.aziendaId ?? "");
  // vuoto = come la sua azienda
  const [tipo, setTipo] = useState<Relazione | "">(persona?.relazione ?? "");
  const tipoAzienda = aziende.find((a) => a.id === aziendaId)?.relazione;
  const [ruolo, setRuolo] = useState(persona?.ruolo ?? "");
  const [telefono, setTelefono] = useState(persona?.telefono ?? "");
  const [email, setEmail] = useState(persona?.email ?? "");
  const [note, setNote] = useState(persona?.note ?? "");
  // La ricorrenza commerciale: una data cara al contatto, ricordata ogni anno
  const [ricorrenzaData, setRicorrenzaData] = useState(
    persona?.ricorrenzaData?.slice(0, 10) ?? "",
  );
  const [ricorrenzaTipo, setRicorrenzaTipo] = useState<TipoRicorrenza>(
    persona?.ricorrenzaTipo ?? "compleanno",
  );
  // Il consenso newsletter (21/08/2026): riceve solo chi è «Iscritto».
  // un contatto NUOVO parte già «Iscritto» (25/11/2026): si può cambiare
  const [consenso, setConsenso] = useState<"" | ConsensoNewsletter>(
    persona ? (persona.consensoNewsletter ?? "") : "si",
  );
  const [consensoOrigine, setConsensoOrigine] = useState<OrigineConsenso>(
    persona?.consensoOrigine ?? "manuale",
  );
  const [errore, setErrore] = useState("");
  const chiSei = useChiSei();
  const gruppi = useGruppi();
  const inizialiAssegnati = useAssegnatoIniziale();
  const [assegnati, setAssegnati] = useState<string[]>(
    persona?.assegnatiA ?? inizialiAssegnati,
  );
  // Le AREE OPERATIVE (25/08/2026): le nostre aree (Privacy, Siti Web…)
  // a cui il contatto è interessato — mirano le newsletter. L'anagrafica
  // delle aree si governa in Super Admin: qui si sceglie soltanto.
  const areeElenco = useAreeOperative();
  const [aree, setAree] = useState<string[]>(persona?.areeOperative ?? []);

  const salva = () => {
    if (!nome.trim()) {
      setErrore("Scrivi nome e cognome per salvare.");
      return;
    }
    setErrore("");
    const az = aziende.find((a) => a.id === aziendaId);
    const dati = {
      nome: nome.trim(),
      aziendaId: az?.id,
      aziendaNome: az?.nome,
      ruolo: ruolo.trim() || undefined,
      relazione: tipo || undefined,
      telefono: telefono.trim() || undefined,
      email: email.trim() || undefined,
      note: note.trim() || undefined,
      ricorrenzaData: ricorrenzaData || undefined,
      ricorrenzaTipo: ricorrenzaData ? ricorrenzaTipo : undefined,
      // il consenso: la data si aggiorna solo quando lo stato cambia
      consensoNewsletter: consenso || undefined,
      consensoData: !consenso
        ? undefined
        : consenso === persona?.consensoNewsletter
          ? persona?.consensoData
          : new Date().toISOString(),
      consensoOrigine: consenso ? consensoOrigine : undefined,
      areeOperative: aree,
      assegnatiA: assegnati,
    };
    const prima = persona?.assegnatiA ?? [];
    let id = persona?.id;
    if (persona) updatePersonaContatto(persona.id, dati);
    else id = addPersonaContatto(dati).id;
    // "Dettagli" nella campana deve aprire PROPRIO questo contatto
    const href = `/contatti?apri=${id}`;
    // UNA notifica sola per persona: alla creazione "creato" a tutti gli
    // assegnati; modificando, "ti ha assegnato" a chi entra ora e
    // "ha modificato" solo a chi c'era già.
    if (!persona) {
      avvisaAssegnati({
        ids: assegnati,
        gruppi,
        tipo: "contatto",
        cosa: nome.trim(),
        azione: "creato",
        href,
        daId: chiSei?.id,
        daNome: chiSei?.nome,
      });
    } else {
      avvisaCambioAssegnati({
        prima,
        dopo: assegnati,
        gruppi,
        tipo: "contatto",
        cosa: nome.trim(),
        href,
        daId: chiSei?.id,
        daNome: chiSei?.nome,
      });
      avvisaAssegnati({
        ids: assegnati.filter((x) => prima.includes(x)),
        gruppi,
        tipo: "contatto",
        cosa: nome.trim(),
        azione: "modificato",
        href,
        daId: chiSei?.id,
        daNome: chiSei?.nome,
      });
    }
    onDone();
  };

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        salva();
      }}
      className="grid gap-3 rounded-xl border border-slate-200 bg-white p-4 sm:grid-cols-2 lg:grid-cols-3"
    >
      {/* Intestazione: dice se stai creando o modificando una persona */}
      <div className="flex items-center justify-between gap-2 sm:col-span-2 lg:col-span-3">
        <span className="flex items-center gap-2 text-sm font-semibold text-slate-800">
          {persona ? `Scheda contatto — ${persona.nome}` : "Nuovo contatto"}
          {persona && (
            <BadgeNumero registro="contatti" n={numeroDi("contatti", persona.id)} />
          )}
        </span>
        <div className="flex items-center gap-2">
          {/* Credenziali di QUESTO contatto (pagina protetta da PIN) */}
          {persona && (
            <Link
              href={`/password?persona=${persona.id}`}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-1.5 text-sm font-medium text-slate-600 hover:bg-slate-50"
            >
              <KeyRound className="h-4 w-4" /> Password
            </Link>
          )}
          <button
            type="button"
            onClick={onDone}
            aria-label="Chiudi scheda"
            className="grid h-8 w-8 place-items-center rounded-lg text-slate-400 hover:bg-slate-100"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      </div>
      <label className="relative block">
        <span className="mb-1 block text-xs font-medium text-slate-500">
          Nome e cognome *
        </span>
        <input
          value={nome}
          onChange={(e) => {
            setNome(e.target.value);
            if (errore) setErrore("");
          }}
          autoFocus
          placeholder="Es. Mario Rossi"
          className={cn("input", errore && "border-red-400")}
        />
        <AvvisoCampo testo={errore} />
      </label>
      <div className="block">
        <span className="mb-1 block text-xs font-medium text-slate-500">
          Azienda
        </span>
        {/* Si può scrivere per cercare, oltre a scorrere l'elenco */}
        {/* se l'azienda non c'è, si crea qui (27/10/2026) */}
        <ComboAzienda
          ariaLabel="Azienda"
          className="[&_button]:py-2 [&_input]:py-2"
          valore={aziendaId}
          opzioni={aziende.map((a) => ({ id: a.id, label: a.nome }))}
          onChange={(id) => setAziendaId(id)}
          etichettaVuoto="— Nessuna —"
          dove="nel contatto"
        />
      </div>
      <label className="block">
        <span className="mb-1 block text-xs font-medium text-slate-500">
          Tipo
        </span>
        <SceltaTipo
          value={tipo}
          onChange={setTipo}
          vuoto={
            tipoAzienda
              ? `Come l'azienda (${ETICHETTA_TIPO[tipoAzienda]})`
              : "— non indicato —"
          }
        />
      </label>
      <label className="block">
        <span className="mb-1 block text-xs font-medium text-slate-500">
          Ruolo in azienda
        </span>
        <input
          value={ruolo}
          onChange={(e) => setRuolo(e.target.value)}
          placeholder="Es. Titolare, Resp. marketing"
          className="input"
        />
      </label>
      <label className="block">
        <span className="mb-1 block text-xs font-medium text-slate-500">
          Telefono
        </span>
        <input value={telefono} onChange={(e) => setTelefono(e.target.value)} className="input" />
      </label>
      <label className="block">
        <span className="mb-1 block text-xs font-medium text-slate-500">
          Email
        </span>
        <input value={email} onChange={(e) => setEmail(e.target.value)} className="input" />
      </label>
      <label className="block">
        <span className="mb-1 block text-xs font-medium text-slate-500">
          Note
        </span>
        <input value={note} onChange={(e) => setNote(e.target.value)} className="input" />
      </label>
      {/* LA RICORRENZA (19/08/2026): data + tipo. Quando si avvicina, la
          campanella la ricorda ogni anno: un augurio tiene legato il cliente. */}
      <div className="flex flex-wrap items-end gap-2">
        <label className="block min-w-0 flex-1">
          <span className="mb-1 block text-xs font-medium text-slate-500">
            Data di ricordo
          </span>
          <input
            type="date"
            value={ricorrenzaData}
            onChange={(e) => setRicorrenzaData(e.target.value)}
            className="input"
          />
        </label>
        <label className="block min-w-0 flex-1">
          <span className="mb-1 block text-xs font-medium text-slate-500">
            Tipo di ricorrenza
          </span>
          <select
            value={ricorrenzaTipo}
            onChange={(e) =>
              setRicorrenzaTipo(e.target.value as TipoRicorrenza)
            }
            className="input"
          >
            {TIPI_RICORRENZA.map((t) => (
              <option key={t} value={t}>
                {TIPO_RICORRENZA_LABELS[t]}
              </option>
            ))}
          </select>
        </label>
      </div>
      {/* LA NEWSLETTER (21/08/2026): riceve solo chi è «Iscritto». La data
          si aggiorna da sola quando lo stato cambia; le disiscrizioni
          arrivano anche da Brevo e non vanno riaccese senza nuovo consenso. */}
      <div className="flex flex-wrap items-end gap-2">
        <label className="block min-w-0 flex-1">
          <span className="mb-1 block text-xs font-medium text-slate-500">
            Newsletter
          </span>
          <select
            value={consenso}
            onChange={(e) =>
              setConsenso(e.target.value as "" | ConsensoNewsletter)
            }
            className="input"
          >
            <option value="">— mai chiesto —</option>
            {CONSENSI_NEWSLETTER.map((c) => (
              <option key={c} value={c}>
                {CONSENSO_LABELS[c]}
              </option>
            ))}
          </select>
        </label>
        {consenso && (
          <label className="block min-w-0 flex-1">
            <span className="mb-1 block text-xs font-medium text-slate-500">
              Origine del consenso
            </span>
            <select
              value={consensoOrigine}
              onChange={(e) =>
                setConsensoOrigine(e.target.value as OrigineConsenso)
              }
              className="input"
            >
              {(Object.keys(ORIGINE_CONSENSO_LABELS) as OrigineConsenso[]).map(
                (o) => (
                  <option key={o} value={o}>
                    {ORIGINE_CONSENSO_LABELS[o]}
                  </option>
                ),
              )}
            </select>
          </label>
        )}
      </div>
      {persona && (persona.consensoData || newsletterRicevute(email) > 0) && (
        <p className="self-end pb-2 text-[11px] text-slate-400">
          {persona.consensoData &&
            `Consenso ${persona.consensoNewsletter === "si" ? "dato" : "aggiornato"} il ${new Date(persona.consensoData).toLocaleDateString("it-IT")}` +
              (persona.consensoOrigine
                ? ` (${ORIGINE_CONSENSO_LABELS[persona.consensoOrigine]})`
                : "") +
              ". "}
          {newsletterRicevute(email) > 0 &&
            `Newsletter ricevute: ${newsletterRicevute(email)}.`}
        </p>
      )}

      {/* LE AREE OPERATIVE (25/08/2026): le nostre aree (Privacy, Siti
          Web, Grafica…) a cui il contatto è interessato. Spunta = dentro.
          Servono a MIRARE le newsletter. L'ANAGRAFICA delle aree (nuove,
          rinomina, elimina) sta in Super Admin → Aree operative: qui si
          sceglie soltanto (decisione dell'utente, 25/08). */}
      <div className="sm:col-span-2 lg:col-span-3">
        <span className="mb-1 block text-xs font-medium text-slate-500">
          Aree operative{" "}
          <span className="text-slate-400">
            (per le newsletter mirate: es. Privacy, Siti Web…)
          </span>
        </span>
        <div className="flex flex-wrap items-center gap-1">
          {areeElenco.map((a) => {
            const attiva = aree.includes(a.id);
            return (
              <button
                key={a.id}
                type="button"
                onClick={() =>
                  setAree(
                    attiva
                      ? aree.filter((x) => x !== a.id)
                      : [...aree, a.id],
                  )
                }
                className={cn(
                  "rounded-full border px-2.5 py-0.5 text-xs font-medium",
                  attiva
                    ? "border-blue-700 bg-blue-700 text-white"
                    : "border-slate-200 bg-white text-slate-600 hover:border-slate-400",
                )}
              >
                {a.nome}
              </button>
            );
          })}
          {areeElenco.length === 0 && (
            <span className="text-[11px] text-slate-400">
              Nessuna area ancora: si creano in Super Admin → Aree operative.
            </span>
          )}
        </div>
      </div>

      {/* Chi va informato di questo contatto */}
      <div className="sm:col-span-2 lg:col-span-3">
        <AssegnatoA value={assegnati} onChange={setAssegnati} />
      </div>

      <div className="flex items-end justify-end gap-2 lg:col-span-3">
        <button
          type="button"
          onClick={onDone}
          className="rounded-lg border border-slate-200 px-4 py-2 text-sm font-medium text-slate-600 hover:bg-slate-50"
        >
          Annulla
        </button>
        <BottoneSalva onSalva={salva}>
          {persona ? "Salva modifiche" : "Salva contatto"}
        </BottoneSalva>
      </div>
    </form>
  );
}
