"use client";

// CONTATTI — persone/referenti collegati alle Aziende (stile vtenext).
import { Suspense, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Contact, Plus, X, KeyRound } from "lucide-react";
import { ListaTabella, type Colonna } from "@/components/lista-tabella";
import { BottoneSalva, AvvisoCampo } from "@/components/bottone-salva";
import { ComboRicerca } from "@/components/combo-ricerca";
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
  TIPI_RICORRENZA,
  TIPO_RICORRENZA_LABELS,
  type TipoRicorrenza,
  type PersonaContatto,
} from "@/lib/persone-store";
import { useContatti, relazioneDi, zoneVisibili } from "@/lib/contatti-store";
import {
  useAreeOperative,
  addAreaOperativa,
  nomiAree,
} from "@/lib/aree-operative-store";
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
  const zone = zoneVisibili(role);
  const [formAperto, setFormAperto] = useState(false);
  // Arrivando dalle RELAZIONI (?apri=<id>) la scheda si apre già aperta.
  const [apertaId, setApertaId] = useState<string | null>(
    () => params.get("apri"),
  );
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
    {
      key: "assegnati",
      label: "Assegnato a",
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
        )}
      </div>

      {aperta ? (
        <FormPersona
          persona={inModifica}
          aziende={aziendeVisibili.map((a) => ({
            id: a.id,
            nome: a.azienda || a.nome,
          }))}
          onDone={() => {
            setFormAperto(false);
            setInModifica(null);
          }}
        />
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
  aziende: { id: string; nome: string }[];
  onDone: () => void;
}) {
  const [nome, setNome] = useState(persona?.nome ?? "");
  const [aziendaId, setAziendaId] = useState(persona?.aziendaId ?? "");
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
  const [consenso, setConsenso] = useState<"" | ConsensoNewsletter>(
    persona?.consensoNewsletter ?? "",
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
  // a cui il contatto è interessato — mirano le newsletter
  const areeElenco = useAreeOperative();
  const [aree, setAree] = useState<string[]>(persona?.areeOperative ?? []);
  const [nuovaArea, setNuovaArea] = useState("");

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
        <ComboRicerca
          ariaLabel="Azienda"
          className="[&_button]:py-2 [&_input]:py-2"
          valore={aziendaId}
          opzioni={aziende.map((a) => ({ id: a.id, label: a.nome }))}
          onChange={setAziendaId}
          etichettaVuoto="— Nessuna —"
          placeholder="Scrivi per cercare…"
        />
      </div>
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
          Servono a MIRARE le newsletter; i nomi si gestiscono qui (nuova)
          e dalla pagina Newsletter (rinomina/elimina). */}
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
          <input
            value={nuovaArea}
            onChange={(e) => setNuovaArea(e.target.value)}
            onKeyDown={(e) => {
              if (e.key !== "Enter") return;
              e.preventDefault();
              const creata = addAreaOperativa(nuovaArea);
              if (creata && !aree.includes(creata.id))
                setAree([...aree, creata.id]);
              setNuovaArea("");
            }}
            placeholder="+ nuova area (Invio)"
            className="input max-w-[11rem] px-2 py-0.5 text-xs"
          />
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
