"use client";

// PASSWORD — cassaforte delle credenziali dei clienti.
// Doppio controllo per entrare: (1) bisogna essere un utente del CRM
// (impostato in "Chi sei"), (2) serve il PIN riservato. Le voci sono cifrate:
// senza PIN non si legge nulla, nemmeno guardando dentro il browser.
import { Suspense, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import {
  KeyRound,
  Lock,
  Unlock,
  Eye,
  EyeOff,
  Copy,
  Check,
  Plus,
  X,
  ExternalLink,
  ShieldAlert,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { useRole } from "@/components/role-context";
import { useChiSei, useTeam } from "@/lib/team-store";
import { useGruppi } from "@/lib/gruppi-store";
import { useContatti } from "@/lib/contatti-store";
import { usePersone } from "@/lib/persone-store";
import { ListaTabella, type Colonna } from "@/components/lista-tabella";
import { ComboRicerca } from "@/components/combo-ricerca";
import { ComboAzienda } from "@/components/combo-azienda";
import { BottoneSalva, AvvisoCampo } from "@/components/bottone-salva";
import {
  AssegnatoA,
  useAssegnatoIniziale,
  avvisaAssegnati,
} from "@/components/assegnato-a";
import {
  useCredenziali,
  useSbloccata,
  comeAprire,
  aggiornaCassaforte,
  apriVecchiaCassaforte,
  useStatoCassaforte,
  type ComeAprire,
  creaCassaforte,
  sbloccaCassaforte,
  bloccaCassaforte,
  addCredenziale,
  updateCredenziale,
  removeCredenziale,
  cambiaPin,
  type Credenziale,
} from "@/lib/password-store";

// I parametri dell'indirizzo (?azienda=…) richiedono il contorno Suspense.
export default function PasswordPage() {
  return (
    <Suspense fallback={null}>
      <PaginaPassword />
    </Suspense>
  );
}

function PaginaPassword() {
  const chiSei = useChiSei();
  const team = useTeam();
  const sbloccata = useSbloccata();
  const credenziali = useCredenziali();
  const { role } = useRole();
  const proprieta = role === "admin";
  const params = useSearchParams();
  const aziendaFiltro = params.get("azienda") ?? "";
  const personaFiltro = params.get("persona") ?? "";

  const [scheda, setScheda] = useState<Credenziale | null>(null);
  const [creaAperto, setCreaAperto] = useState(false);
  const [soloCollegate, setSoloCollegate] = useState(
    !!aziendaFiltro || !!personaFiltro,
  );

  // Per sicurezza la cassaforte si richiude uscendo dalla pagina.
  useEffect(() => () => bloccaCassaforte(), []);

  // La cassaforte è dell'ufficio: le password dei colleghi arrivano
  // tornando sulla pagina e comunque ogni minuto.
  useEffect(() => {
    if (!sbloccata) return;
    const vai = () => void aggiornaCassaforte();
    const t = window.setInterval(vai, 60_000);
    window.addEventListener("focus", vai);
    return () => {
      window.clearInterval(t);
      window.removeEventListener("focus", vai);
    };
  }, [sbloccata]);

  // (1) Primo controllo: deve essere un utente del CRM.
  if (!chiSei) {
    return (
      <Riquadro
        icona={ShieldAlert}
        titolo="Accesso riservato agli utenti del CRM"
      >
        <p>
          Per aprire la cassaforte delle password devi prima dire chi sei:
          scegli il tuo nome in <strong>“Chi sei”</strong> nel menu a sinistra.
          {team.length === 0 && " (Nessuna persona nel team: aggiungila in Team.)"}
        </p>
      </Riquadro>
    );
  }

  // (2) Secondo controllo: il PIN riservato.
  if (!sbloccata) return <Sblocco nome={chiSei.nome} proprieta={proprieta} />;

  const visibili = credenziali.filter((c) => {
    if (!soloCollegate) return true;
    if (aziendaFiltro) return c.aziendaId === aziendaFiltro;
    if (personaFiltro) return c.personaId === personaFiltro;
    return true;
  });

  const colonne: Colonna<Credenziale>[] = [
    {
      key: "piattaforma",
      label: "Piattaforma",
      filtro: (r) => r.piattaforma,
      render: (r) => (
        <button
          type="button"
          onClick={() => setScheda(r)}
          title="Apri la scheda"
          className="text-left font-medium text-blue-700 hover:underline"
        >
          {r.piattaforma}
        </button>
      ),
    },
    {
      key: "riferimento",
      label: "Cliente / contatto",
      filtro: (r) => `${r.aziendaNome ?? ""} ${r.personaNome ?? ""}`,
      render: (r) =>
        r.aziendaNome || r.personaNome ? (
          <span className="text-slate-700">
            {r.aziendaNome}
            {r.aziendaNome && r.personaNome ? " · " : ""}
            {r.personaNome}
          </span>
        ) : (
          <span className="text-slate-300">—</span>
        ),
    },
    {
      key: "link",
      label: "Link",
      filtro: (r) => r.link ?? "",
      render: (r) =>
        r.link ? (
          <a
            href={r.link.startsWith("http") ? r.link : `https://${r.link}`}
            target="_blank"
            rel="noopener noreferrer"
            onClick={(e) => e.stopPropagation()}
            className="inline-flex items-center gap-1 text-blue-600 hover:underline"
          >
            <ExternalLink className="h-3.5 w-3.5" />
            <span className="max-w-[12rem] truncate">{r.link}</span>
          </a>
        ) : (
          <span className="text-slate-300">—</span>
        ),
    },
    {
      key: "utente",
      label: "Nome utente",
      filtro: (r) => r.utente ?? "",
      render: (r) => r.utente ?? <span className="text-slate-300">—</span>,
    },
    {
      key: "email",
      label: "Email",
      filtro: (r) => r.email ?? "",
      render: (r) => r.email ?? <span className="text-slate-300">—</span>,
    },
    {
      key: "password",
      label: "Password",
      render: (r) => <CampoSegreto valore={r.password} />,
    },
    {
      key: "telefono",
      label: "Telefono",
      filtro: (r) => r.telefono ?? "",
      render: (r) => r.telefono ?? <span className="text-slate-300">—</span>,
    },
  ];

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h1 className="flex items-center gap-2 text-2xl font-semibold text-slate-900">
            <KeyRound className="h-6 w-6" /> Password
          </h1>
          <p className="text-sm text-slate-500">
            Credenziali dei clienti, conservate cifrate. Aperta da{" "}
            <strong>{chiSei.nome}</strong>.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => bloccaCassaforte()}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-2 text-sm font-medium text-slate-600 hover:bg-slate-50"
          >
            <Lock className="h-4 w-4" /> Chiudi cassaforte
          </button>
          <button
            type="button"
            onClick={() => {
              setScheda(null);
              setCreaAperto((v) => !v);
            }}
            className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-2 text-sm font-medium text-white hover:bg-emerald-700"
          >
            {creaAperto ? <X className="h-4 w-4" /> : <Plus className="h-4 w-4" />}
            {creaAperto ? "Chiudi" : "Crea"}
          </button>
        </div>
      </div>

      <StatoComune />

      {(aziendaFiltro || personaFiltro) && (
        <label className="flex items-center gap-2 rounded-lg border border-blue-200 bg-blue-50/60 px-3 py-2 text-sm text-blue-900">
          <input
            type="checkbox"
            checked={soloCollegate}
            onChange={(e) => setSoloCollegate(e.target.checked)}
            className="h-4 w-4 rounded border-slate-300"
          />
          Mostra solo le credenziali collegate a questa scheda
        </label>
      )}

      {(creaAperto || scheda) && (
        <FormCredenziale
          credenziale={scheda}
          aziendaIniziale={aziendaFiltro}
          personaIniziale={personaFiltro}
          onDone={() => {
            setCreaAperto(false);
            setScheda(null);
          }}
        />
      )}

      <ListaTabella
        righe={visibili}
        colonne={colonne}
        onApri={(r) => {
          setCreaAperto(false);
          setScheda(r);
          if (typeof window !== "undefined")
            window.scrollTo({ top: 0, behavior: "smooth" });
        }}
        onElimina={(r) => removeCredenziale(r.id)}
        vuoto="Nessuna credenziale salvata. Tocca Crea per aggiungerne una."
      />

      {proprieta && <CambioPin />}
    </div>
  );
}

// ── Schermata di sblocco (o di primo avvio) ─────────────────────────────
function Sblocco({ nome, proprieta }: { nome: string; proprieta: boolean }) {
  const [pin, setPin] = useState("");
  const [pin2, setPin2] = useState("");
  const [errore, setErrore] = useState("");
  const [attesa, setAttesa] = useState(false);
  // apri / crea / aspetta la Proprietà / database irraggiungibile
  const [come, setCome] = useState<ComeAprire | null>(null);
  useEffect(() => {
    let vivo = true;
    comeAprire(proprieta).then((c) => vivo && setCome(c));
    return () => {
      vivo = false;
    };
  }, [proprieta]);

  if (come === null) return null;

  if (come === "attendi-proprieta" || come === "offline") {
    return (
      <Riquadro icona={Lock} titolo="Cassaforte password">
        <p>
          {come === "offline"
            ? "Non riesco a raggiungere il database: riprova tra poco."
            : "La cassaforte comune dell'ufficio non è ancora stata aperta: la apre per prima la Proprietà, poi qui si entra col PIN d'ufficio."}
        </p>
      </Riquadro>
    );
  }
  const crea = come === "crea";

  const conferma = async () => {
    setErrore("");
    if (crea) {
      if (pin.length < 5) {
        setErrore("Scegli un PIN di almeno 5 caratteri.");
        return;
      }
      if (pin !== pin2) {
        setErrore("I due PIN non coincidono.");
        return;
      }
      setAttesa(true);
      const ok = await creaCassaforte(pin);
      setAttesa(false);
      if (!ok) setErrore("Non riesco a salvarla sul database: riprova tra poco.");
      return;
    }
    setAttesa(true);
    const ok = await sbloccaCassaforte(pin, { proprieta });
    setAttesa(false);
    if (!ok) {
      setErrore("PIN errato.");
      setPin("");
    }
  };

  return (
    <div className="mx-auto max-w-md space-y-3 rounded-xl border border-slate-200 bg-white p-5">
      <h1 className="flex items-center gap-2 text-lg font-semibold text-slate-900">
        <Lock className="h-5 w-5" /> Cassaforte password
      </h1>
      <p className="text-sm text-slate-500">
        Ciao {nome}. {crea
          ? "Prima volta: scegli il PIN d'ufficio che apre le password a tutti voi — se lo perdete, le credenziali non sono più recuperabili."
          : "Inserisci il PIN d'ufficio per aprire le credenziali."}
      </p>

      <label className="relative block">
        <span className="mb-1 block text-xs font-medium text-slate-500">
          PIN d&apos;ufficio
        </span>
        <input
          type="password"
          value={pin}
          onChange={(e) => {
            setPin(e.target.value);
            if (errore) setErrore("");
          }}
          onKeyDown={(e) => e.key === "Enter" && conferma()}
          autoFocus
          autoComplete="off"
          className={cn("input", errore && "border-red-400")}
        />
        <AvvisoCampo testo={errore} />
      </label>

      {crea && (
        <label className="block">
          <span className="mb-1 block text-xs font-medium text-slate-500">
            Ripeti il PIN
          </span>
          <input
            type="password"
            value={pin2}
            onChange={(e) => setPin2(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && conferma()}
            autoComplete="off"
            className="input"
          />
        </label>
      )}

      <div className="flex justify-end gap-2 pt-1">
        <Link
          href="/aziende"
          className="rounded-lg border border-slate-200 px-4 py-2 text-sm font-medium text-slate-600 hover:bg-slate-50"
        >
          Annulla
        </Link>
        <button
          type="button"
          disabled={attesa || !pin}
          onClick={conferma}
          className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-4 py-2 text-sm font-medium text-white hover:bg-slate-800 disabled:opacity-40"
        >
          <Unlock className="h-4 w-4" />
          {attesa ? "Attendi…" : crea ? "Crea cassaforte" : "Apri"}
        </button>
      </div>

      <p className="border-t border-slate-100 pt-2 text-[11px] text-slate-400">
        Le credenziali vengono cifrate con questo PIN prima di lasciare il
        browser: sul database arrivano illeggibili, e il PIN non si salva mai.
      </p>
    </div>
  );
}

// ── Comune o solo qui, cosa aspetta di salire, vecchie cassaforti ───────
function StatoComune() {
  const s = useStatoCassaforte();
  const [pin, setPin] = useState("");
  const [esito, setEsito] = useState("");
  const [attesa, setAttesa] = useState(false);
  const [riprova, setRiprova] = useState(false);

  return (
    <div className="space-y-2">
      {!s.comune && (
        <p className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-900">
          Questa cassaforte è <strong>solo in questo browser</strong>: i colleghi
          non la vedono. Diventa quella comune quando la Proprietà apre la sua.
        </p>
      )}
      {s.comune && s.inAttesa > 0 && (
        <p className="flex flex-wrap items-center gap-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-900">
          {s.inAttesa === 1
            ? "1 modifica non è ancora arrivata sul database"
            : `${s.inAttesa} modifiche non sono ancora arrivate sul database`}{" "}
          (sono al sicuro qui).
          <button
            type="button"
            disabled={riprova}
            onClick={async () => {
              setRiprova(true);
              await aggiornaCassaforte();
              setRiprova(false);
            }}
            className="rounded-md border border-amber-300 bg-white px-2 py-0.5 text-xs font-medium hover:bg-amber-100 disabled:opacity-40"
          >
            {riprova ? "Attendi…" : "Riprova ora"}
          </button>
        </p>
      )}
      {s.illeggibili > 0 && (
        <p className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-800">
          {s.illeggibili === 1 ? "1 credenziale" : `${s.illeggibili} credenziali`} sul
          database non si aprono con questo PIN (salvate con un PIN di prima).
          Restano lì: dillo alla Proprietà.
        </p>
      )}
      {s.vecchie > 0 && (
        <div className="flex flex-wrap items-center gap-2 rounded-lg border border-blue-200 bg-blue-50 px-3 py-2 text-sm text-blue-900">
          <span>
            In questo browser c&apos;è anche una <strong>vecchia cassaforte personale</strong>,
            con un altro PIN. Scrivilo per portare le sue password in quella comune:
          </span>
          <input
            type="password"
            value={pin}
            onChange={(e) => {
              setPin(e.target.value);
              setEsito("");
            }}
            autoComplete="off"
            className="input w-36 py-1 text-sm"
            placeholder="vecchio PIN"
          />
          <button
            type="button"
            disabled={!pin || attesa}
            onClick={async () => {
              setAttesa(true);
              const n = await apriVecchiaCassaforte(pin);
              setAttesa(false);
              setPin("");
              setEsito(n < 0 ? "PIN errato." : n === 1 ? "Passata 1 password." : `Passate ${n} password.`);
            }}
            className="rounded-md bg-blue-700 px-2.5 py-1 text-xs font-medium text-white hover:bg-blue-800 disabled:opacity-40"
          >
            {attesa ? "Attendi…" : "Porta qui"}
          </button>
          {esito && <span className="text-xs">{esito}</span>}
        </div>
      )}
    </div>
  );
}

// ── Password mascherata, con occhio e copia ─────────────────────────────
function CampoSegreto({ valore }: { valore?: string }) {
  const [visibile, setVisibile] = useState(false);
  const [copiato, setCopiato] = useState(false);
  if (!valore) return <span className="text-slate-300">—</span>;
  return (
    <span className="inline-flex items-center gap-1">
      <span className="font-mono text-xs">
        {visibile ? valore : "•".repeat(Math.min(valore.length, 10))}
      </span>
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          setVisibile((v) => !v);
        }}
        aria-label={visibile ? "Nascondi" : "Mostra"}
        className="rounded p-0.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
      >
        {visibile ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
      </button>
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          navigator.clipboard?.writeText(valore);
          setCopiato(true);
          window.setTimeout(() => setCopiato(false), 1500);
        }}
        aria-label="Copia"
        className="rounded p-0.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
      >
        {copiato ? (
          <Check className="h-3.5 w-3.5 text-emerald-600" />
        ) : (
          <Copy className="h-3.5 w-3.5" />
        )}
      </button>
    </span>
  );
}

// ── Scheda: crea / modifica una credenziale ─────────────────────────────
function FormCredenziale({
  credenziale,
  aziendaIniziale,
  personaIniziale,
  onDone,
}: {
  credenziale: Credenziale | null;
  aziendaIniziale?: string;
  personaIniziale?: string;
  onDone: () => void;
}) {
  const aziende = useContatti();
  const persone = usePersone();
  const [piattaforma, setPiattaforma] = useState(
    credenziale?.piattaforma ?? "",
  );
  const [link, setLink] = useState(credenziale?.link ?? "");
  const [utente, setUtente] = useState(credenziale?.utente ?? "");
  const [email, setEmail] = useState(credenziale?.email ?? "");
  const [password, setPassword] = useState(credenziale?.password ?? "");
  const [telefono, setTelefono] = useState(credenziale?.telefono ?? "");
  const [note, setNote] = useState(credenziale?.note ?? "");
  const [aziendaId, setAziendaId] = useState(
    credenziale?.aziendaId ?? aziendaIniziale ?? "",
  );
  const [personaId, setPersonaId] = useState(
    credenziale?.personaId ?? personaIniziale ?? "",
  );
  const [mostra, setMostra] = useState(false);
  const [errore, setErrore] = useState("");
  const chiSei = useChiSei();
  const inizialiAssegnati = useAssegnatoIniziale();
  const gruppi = useGruppi();
  const [assegnati, setAssegnati] = useState<string[]>(inizialiAssegnati);

  const opzAziende = useMemo(
    () =>
      aziende.map((a) => ({ id: a.id, label: a.azienda || a.nome })),
    [aziende],
  );
  const opzPersone = useMemo(
    () => persone.map((p) => ({ id: p.id, label: p.nome })),
    [persone],
  );

  const salva = async () => {
    if (!piattaforma.trim()) {
      setErrore("Scrivi la piattaforma per salvare.");
      return;
    }
    setErrore("");
    const dati = {
      piattaforma: piattaforma.trim(),
      link: link.trim() || undefined,
      utente: utente.trim() || undefined,
      email: email.trim() || undefined,
      password: password || undefined,
      telefono: telefono.trim() || undefined,
      note: note.trim() || undefined,
      aziendaId: aziendaId || undefined,
      aziendaNome: opzAziende.find((a) => a.id === aziendaId)?.label,
      personaId: personaId || undefined,
      personaNome: opzPersone.find((p) => p.id === personaId)?.label,
    };
    if (credenziale) await updateCredenziale(credenziale.id, dati);
    else await addCredenziale(dati);
    // Avvisa negli Alert (senza mai scrivere la password nella notifica)
    avvisaAssegnati({
      ids: assegnati,
      gruppi,
      tipo: "password",
      cosa: `credenziale ${piattaforma.trim()}${
        dati.aziendaNome ? ` di ${dati.aziendaNome}` : ""
      }`,
      azione: credenziale ? "modificato" : "creato",
      href: "/password",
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
      className="grid gap-3 rounded-xl border border-slate-200 bg-white p-4 sm:grid-cols-2 lg:grid-cols-3"
    >
      <div className="flex items-center justify-between gap-2 sm:col-span-2 lg:col-span-3">
        <span className="text-sm font-semibold text-slate-800">
          {credenziale
            ? `Scheda credenziale — ${credenziale.piattaforma}`
            : "Nuova credenziale"}
        </span>
        <button
          type="button"
          onClick={onDone}
          aria-label="Chiudi"
          className="grid h-8 w-8 place-items-center rounded-lg text-slate-400 hover:bg-slate-100"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      <label className="relative block">
        <span className="mb-1 block text-xs font-medium text-slate-500">
          Piattaforma *
        </span>
        <input
          value={piattaforma}
          onChange={(e) => {
            setPiattaforma(e.target.value);
            if (errore) setErrore("");
          }}
          autoFocus
          placeholder="Es. Aruba hosting, Meta Business, WordPress"
          className={cn("input", errore && "border-red-400")}
        />
        <AvvisoCampo testo={errore} />
      </label>

      <label className="block">
        <span className="mb-1 block text-xs font-medium text-slate-500">
          Link
        </span>
        <input
          value={link}
          onChange={(e) => setLink(e.target.value)}
          placeholder="Es. admin.aruba.it"
          className="input"
        />
      </label>

      <label className="block">
        <span className="mb-1 block text-xs font-medium text-slate-500">
          Nome utente
        </span>
        <input
          value={utente}
          onChange={(e) => setUtente(e.target.value)}
          autoComplete="off"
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
          autoComplete="off"
          className="input"
        />
      </label>

      <label className="block">
        <span className="mb-1 block text-xs font-medium text-slate-500">
          Password
        </span>
        <span className="relative block">
          <input
            type={mostra ? "text" : "password"}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            autoComplete="new-password"
            className="input pr-9"
          />
          <button
            type="button"
            onClick={() => setMostra((v) => !v)}
            aria-label={mostra ? "Nascondi" : "Mostra"}
            className="absolute right-2 top-1/2 -translate-y-1/2 rounded p-1 text-slate-400 hover:bg-slate-100"
          >
            {mostra ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
          </button>
        </span>
      </label>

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

      <div className="block">
        <span className="mb-1 block text-xs font-medium text-slate-500">
          Azienda collegata
        </span>
        {/* se l'azienda non c'è, si crea qui (27/10/2026) */}
        <ComboAzienda
          ariaLabel="Azienda collegata"
          className="[&_button]:py-2 [&_input]:py-2"
          valore={aziendaId}
          opzioni={opzAziende}
          onChange={(id) => setAziendaId(id)}
          etichettaVuoto="— nessuna —"
          dove="nella password"
        />
      </div>

      <div className="block">
        <span className="mb-1 block text-xs font-medium text-slate-500">
          Contatto collegato
        </span>
        <ComboRicerca
          ariaLabel="Contatto collegato"
          className="[&_button]:py-2 [&_input]:py-2"
          valore={personaId}
          opzioni={opzPersone}
          onChange={setPersonaId}
          etichettaVuoto="— nessuno —"
          placeholder="Scrivi per cercare…"
        />
      </div>

      <label className="block sm:col-span-2 lg:col-span-3">
        <span className="mb-1 block text-xs font-medium text-slate-500">
          Note
        </span>
        <input
          value={note}
          onChange={(e) => setNote(e.target.value)}
          placeholder="Domanda di sicurezza, scadenza, chi l'ha fornita…"
          className="input"
        />
      </label>

      {/* Chi va informato (la password NON finisce mai nella notifica) */}
      <div className="sm:col-span-2 lg:col-span-3">
        <AssegnatoA
          value={assegnati}
          onChange={setAssegnati}
          hint="Riceve un avviso che la credenziale è stata inserita o aggiornata (la password non viene mai scritta nella notifica)."
        />
      </div>

      <div className="flex items-end justify-end gap-2 sm:col-span-2 lg:col-span-3">
        <button
          type="button"
          onClick={onDone}
          className="rounded-lg border border-slate-200 px-4 py-2 text-sm font-medium text-slate-600 hover:bg-slate-50"
        >
          Annulla
        </button>
        <BottoneSalva onSalva={salva}>
          {credenziale ? "Salva modifiche" : "Salva credenziale"}
        </BottoneSalva>
      </div>
    </form>
  );
}

// ── Cambio del PIN (ricifra tutte le voci) ──────────────────────────────
function CambioPin() {
  const [aperto, setAperto] = useState(false);
  const [pin, setPin] = useState("");
  const [pin2, setPin2] = useState("");
  const [esito, setEsito] = useState("");

  return (
    <div className="rounded-xl border border-slate-200 bg-white p-3">
      <button
        type="button"
        onClick={() => setAperto((v) => !v)}
        className="text-xs font-medium text-slate-500 hover:text-slate-800"
      >
        {aperto ? "Chiudi" : "Cambia il PIN d'ufficio"}
      </button>
      {aperto && (
        <div className="mt-2 flex flex-wrap items-end gap-2">
          <label className="block">
            <span className="mb-1 block text-xs text-slate-500">Nuovo PIN</span>
            <input
              type="password"
              value={pin}
              onChange={(e) => setPin(e.target.value)}
              className="input w-40"
              autoComplete="off"
            />
          </label>
          <label className="block">
            <span className="mb-1 block text-xs text-slate-500">Ripeti</span>
            <input
              type="password"
              value={pin2}
              onChange={(e) => setPin2(e.target.value)}
              className="input w-40"
              autoComplete="off"
            />
          </label>
          <button
            type="button"
            onClick={async () => {
              if (pin.length < 5) return setEsito("Almeno 5 caratteri.");
              if (pin !== pin2) return setEsito("I due PIN non coincidono.");
              const ok = await cambiaPin(pin);
              if (!ok) return setEsito("Non riesco a salvarlo sul database: niente è cambiato, riprova tra poco.");
              setPin("");
              setPin2("");
              setEsito("PIN d'ufficio aggiornato: le credenziali sono state ricifrate. Comunicalo ai colleghi.");
            }}
            className="rounded-lg bg-slate-900 px-3 py-2 text-sm font-medium text-white hover:bg-slate-800"
          >
            Aggiorna
          </button>
          {esito && <span className="text-xs text-slate-500">{esito}</span>}
        </div>
      )}
    </div>
  );
}

function Riquadro({
  icona: Icona,
  titolo,
  children,
}: {
  icona: React.ComponentType<{ className?: string }>;
  titolo: string;
  children: React.ReactNode;
}) {
  return (
    <div className="mx-auto max-w-md space-y-2 rounded-xl border border-amber-200 bg-amber-50 p-5 text-sm text-amber-900">
      <h1 className="flex items-center gap-2 text-base font-semibold">
        <Icona className="h-5 w-5" /> {titolo}
      </h1>
      {children}
    </div>
  );
}
