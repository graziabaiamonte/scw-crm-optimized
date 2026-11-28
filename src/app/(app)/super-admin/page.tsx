"use client";

// SUPER ADMIN — pagina di amministrazione del CRM, riservata al capo.
// Per ora un solo pannello: Utenti e Gruppi (chi accede al CRM e come si
// raggruppa). Gli altri pannelli si aggiungono all'elenco TAB qui sotto.
import { PannelloStepPreventivi } from "@/components/pannello-step-preventivi";
import { PannelloModelloOrdine } from "@/components/modello-ordine";
import { useEffect, useState } from "react";
import {
  ShieldCheck,
  UserPlus,
  Trash2,
  Plus,
  X,
  Percent,
  FolderOpen,
  FileSignature,
  KeyRound,
  ShieldOff,
  Megaphone,
  Tags,
} from "lucide-react";
import {
  useAreeOperative,
  addAreaOperativa,
  rinominaAreaOperativa,
  removeAreaOperativa,
} from "@/lib/aree-operative-store";
import {
  useArgomentiPiano,
  addArgomentoPiano,
  rinominaArgomentoPiano,
  removeArgomentoPiano,
  clientiArgomentoPiano,
} from "@/lib/argomenti-piano-store";
import { useContatti } from "@/lib/contatti-store";
import { ComboRicerca } from "@/components/combo-ricerca";
import { usePiani } from "@/lib/piani-store";
import {
  useMotiviDuplica,
  addMotivoDuplica,
  rinominaMotivoDuplica,
  removeMotivoDuplica,
} from "@/lib/motivi-duplica-store";
import { useLavori } from "@/lib/lavori-store";
import { usePersone } from "@/lib/persone-store";
import { cn } from "@/lib/utils";
import { difettoPassword, MINIMO_PASSWORD } from "@/lib/regole-password";
import { PannelloScadenzeContratti } from "@/components/avvisi-scadenza-contratti";
import { PannelloCollegamenti } from "@/components/salute-collegamenti";
import { PannelloPeriodi } from "@/components/periodo-voce";
import { PannelloModalitaPagamento } from "@/components/modalita-pagamento";
import { PannelloObiettivi } from "@/components/libreria-obiettivi";
import { useRole } from "@/components/role-context";
import { BottoneSalva, AvvisoCampo } from "@/components/bottone-salva";
import {
  useSconti,
  addSconto,
  updateSconto,
  removeSconto,
  type Sconto,
} from "@/lib/sconti-store";
import {
  useImpostazioni,
  setImpostazione,
  CARTELLA_CONTRATTI_DEFAULT,
  CONTRATTO_RATEALE_DEFAULT,
  CONTRATTO_UNA_TANTUM_DEFAULT,
  CHI_SPOSTA_CONSEGNE_DEFAULT,
  CHI_SPOSTA_CONSEGNE_LABEL,
  type LivelloSpostamento,
} from "@/lib/impostazioni-store";
import {
  useSpecializzazioni,
  addSpecializzazione,
  updateSpecializzazione,
  removeSpecializzazione,
} from "@/lib/specializzazioni-store";
import {
  useTeam,
  addPersona,
  updatePersona,
  removePersona,
  colorePersona,
  PALETTE_COLORI,
  type Persona,
} from "@/lib/team-store";
import {
  useGruppi,
  addGruppo,
  updateGruppo,
  removeGruppo,
  impostaMembri,
  gruppiPrincipali,
  membriTotali,
  gruppoPrincipaleDiPersona,
  livelloDiGruppo,
  sezioniDiGruppo,
  type Gruppo,
} from "@/lib/gruppi-store";
import {
  ROLE_LABELS,
  ROLES,
  SEZIONI,
  type Capability,
  type Role,
} from "@/lib/roles";

type Tab = { key: string; label: string };
// La tab «Accessi» è stata tolta il 19/08/2026: la registrazione dall'esterno
// è chiusa e gli account si creano da Utenti e Gruppi (mail + password +
// pulsante «Attiva accesso»), quindi la coda di approvazione non serve più.
const TABS: Tab[] = [
  { key: "utenti", label: "Utenti e Gruppi" },
  { key: "sconti", label: "Sconti" },
  // Le AREE OPERATIVE (25/08/2026): l'anagrafica delle aree di Scalaweb
  // (Privacy, Siti Web…) — dai Contatti e dalle Newsletter si sceglie
  // soltanto, i nomi si governano qui (decisione dell'utente).
  { key: "aree", label: "Aree operative" },
  // Gli ARGOMENTI DEL PIANO EDITORIALE (29/09/2026): la tendina «Argomento»
  // dei piani mensili non è più fissa nel codice, si governa da qui.
  { key: "argomenti", label: "Argomenti piano" },
  // I MOTIVI DELLE DUPLICHE (01/10/2026): la tendina «Motivo» della duplica
  // degli step in calendario.
  { key: "motivi", label: "Motivi duplica" },
  // GLI OBIETTIVI DEI CLIENTI (18/10/2026): la libreria obiettivo → prodotti
  { key: "obiettivi", label: "Obiettivi" },
  { key: "parametri", label: "Parametri" },
  // I CONTRATTI (08/10/2026): scadenze, rinnovo automatico e giri a confronto
  { key: "contratti", label: "Contratti" },
  // GLI STEP DEI PREVENTIVI (10/11/2026): aggiornarli tutti in una volta
  { key: "step", label: "Step dei preventivi" },
  // I PERIODI DELLE VOCI (24/10/2026, fase 1): quelle da guardare una volta
  { key: "periodi", label: "Periodi delle voci" },
  // LE MODALITÀ DI PAGAMENTO (25/10/2026, fase 3): modelli a rate e metodi
  { key: "pagamenti", label: "Modalità di pagamento" },
  // GLI ORDINI AI FORNITORI (14/11/2026): testi fissi del PDF e timbro
  { key: "ordini", label: "Ordini fornitori" },
  // LA SALUTE DEI COLLEGAMENTI (13/10/2026): doppioni, cartelle SharePoint
  // e nomi da sistemare (l'avviso arriva da solo ogni giorno)
  { key: "collegamenti", label: "Salute dei collegamenti" },
  // Le tre schede Documenti/Contratti/Microsoft sono diventate UNA (sera
  // del rientro, richiesta dell'utente: «per non fare confusione»): il
  // collegamento è uno solo, i siti sono due, la storia si legge in fila.
  { key: "sharepoint", label: "SharePoint" },
  // Meta (Facebook/Instagram): i numeri delle campagne e della parte
  // organica per i report — stessa logica di gestione di SharePoint.
  { key: "meta", label: "Meta" },
  // Google (26/09/2026): l'account centrale che legge Analytics, Search
  // Console, Ads e Business Profile per i report — si collega da qui.
  { key: "google", label: "Google" },
];

export default function SuperAdminPage() {
  const { role } = useRole();
  const [tab, setTab] = useState("utenti");

  // di ritorno da Google l'indirizzo dice quale scheda aprire (?tab=google)
  useEffect(() => {
    const t = new URLSearchParams(window.location.search).get("tab");
    if (t && TABS.some((x) => x.key === t)) setTab(t);
  }, []);

  if (role !== "admin") {
    return (
      <div className="rounded-xl border border-dashed border-slate-200 px-4 py-12 text-center text-sm text-slate-400">
        Area riservata agli amministratori del CRM.
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div>
        <h1 className="flex items-center gap-2 text-2xl font-semibold text-slate-900">
          <ShieldCheck className="h-6 w-6" /> Super Admin
        </h1>
        <p className="text-sm text-slate-500">
          Amministrazione del CRM: da qui si governa chi entra e come è
          organizzato.
        </p>
      </div>

      {/* Pannelli (altri se ne aggiungono qui) */}
      <div className="flex flex-wrap gap-1 border-b border-slate-200">
        {TABS.map((t) => (
          <button
            key={t.key}
            type="button"
            onClick={() => setTab(t.key)}
            className={cn(
              "-mb-px rounded-t-lg border-b-2 px-4 py-2 text-sm font-medium",
              tab === t.key
                ? "border-slate-900 text-slate-900"
                : "border-transparent text-slate-500 hover:text-slate-800",
            )}
          >
            {t.label}
          </button>
        ))}
      </div>

      {tab === "utenti" && <PannelloUtenti />}
      {tab === "sconti" && <PannelloSconti />}
      {tab === "aree" && <PannelloAree />}
      {tab === "argomenti" && <PannelloArgomenti />}
      {tab === "motivi" && <PannelloMotivi />}
      {tab === "obiettivi" && <PannelloObiettivi />}
      {tab === "parametri" && <PannelloParametri />}
      {tab === "contratti" && <PannelloScadenzeContratti />}
      {tab === "step" && <PannelloStepPreventivi />}
      {tab === "periodi" && <PannelloPeriodi />}
      {tab === "pagamenti" && <PannelloModalitaPagamento />}
      {tab === "ordini" && <PannelloModelloOrdine />}
      {tab === "collegamenti" && <PannelloCollegamenti />}
      {tab === "sharepoint" && <PannelloSharePoint />}
      {tab === "meta" && <PannelloMeta />}
      {tab === "google" && <PannelloGoogle />}
    </div>
  );
}

// ── GOOGLE: L'ACCOUNT CENTRALE (26/09/2026) ─────────────────────────────
// Un solo account Google dell'agenzia dà il permesso, una volta, e da lì il
// CRM legge in sola lettura Analytics, Search Console, Ads e Business
// Profile dei clienti per i report. Il permesso sta cifrato nel database
// (blocco 59); qui si vede se c'è, si prova e si rifà quando serve.
const NOMI_AMBITI: Record<string, string> = {
  "https://www.googleapis.com/auth/analytics.readonly": "Google Analytics",
  "https://www.googleapis.com/auth/webmasters.readonly": "Search Console",
  "https://www.googleapis.com/auth/adwords": "Google Ads",
  "https://www.googleapis.com/auth/business.manage": "Business Profile",
};

type EsitoServizioGoogle = {
  ok: boolean;
  risorse: { id: string; nome: string; dettaglio?: string }[];
  errore?: string;
  attivaApi?: string;
  nota?: string;
};

const SERVIZI_GOOGLE: {
  chiave: "analytics" | "searchConsole" | "ads" | "business";
  nome: string;
  cosa: string;
}[] = [
  { chiave: "analytics", nome: "Google Analytics", cosa: "proprietà" },
  { chiave: "searchConsole", nome: "Search Console", cosa: "siti" },
  { chiave: "ads", nome: "Google Ads", cosa: "account" },
  { chiave: "business", nome: "Business Profile", cosa: "schede" },
];

/**
 * «Prova i servizi»: per ognuno dei quattro servizi Google dice se funziona
 * e cosa vede l'account centrale — o perché non va (API da attivare,
 * approvazione in attesa…). Prima tappa dei report automatici di Google.
 */
function ProvaServiziGoogle() {
  const [esito, setEsito] = useState<
    | null
    | "in-corso"
    | { errore: string }
    | Record<"analytics" | "searchConsole" | "ads" | "business", EsitoServizioGoogle>
  >(null);
  const aziende = useContatti();
  const clientiAds = new Map(
    aziende
      .filter((a) => a.googleAdsCliente)
      .map((a) => [a.googleAdsCliente!, a.azienda || a.nome || "azienda senza nome"]),
  );

  const prova = async () => {
    setEsito("in-corso");
    try {
      const r = await fetch("/api/google/servizi", { cache: "no-store" });
      const j = await r.json();
      if (!j.ok) setEsito({ errore: j.errore ?? "Il controllo non è riuscito." });
      else if (!j.collegato) setEsito({ errore: j.errore });
      else setEsito(j);
    } catch {
      setEsito({ errore: "Il server del CRM non risponde." });
    }
  };

  return (
    <div className="space-y-2 border-t border-slate-100 pt-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-xs text-slate-500">
          Cosa riesce a leggere l&apos;account centrale, servizio per servizio.
        </p>
        <button
          type="button"
          onClick={prova}
          disabled={esito === "in-corso"}
          className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3 py-2 text-sm font-medium text-white hover:bg-slate-800 disabled:opacity-50"
        >
          {esito === "in-corso" ? "Provo i servizi…" : "Prova i servizi"}
        </button>
      </div>
      {esito && esito !== "in-corso" && "errore" in esito && (
        <p className="rounded-lg bg-red-50 px-3 py-2 text-xs text-red-700">
          {esito.errore}
        </p>
      )}
      {esito && esito !== "in-corso" && !("errore" in esito) && (
        <div className="grid gap-2 sm:grid-cols-2">
          {SERVIZI_GOOGLE.map((s) => {
            const e = esito[s.chiave];
            return (
              <div
                key={s.chiave}
                className={cn(
                  "space-y-1.5 rounded-lg border px-3 py-2 text-xs",
                  e.ok
                    ? "border-emerald-200 bg-emerald-50/60"
                    : "border-red-200 bg-red-50/60",
                )}
              >
                <p className="font-semibold text-slate-800">
                  {e.ok ? "✓" : "✗"} {s.nome}
                  {e.ok && (
                    <span className="font-normal text-slate-500">
                      {" "}
                      · {e.risorse.length} {s.cosa}
                    </span>
                  )}
                </p>
                {e.errore && <p className="text-red-700">{e.errore}</p>}
                {e.attivaApi && (
                  <a
                    href={e.attivaApi}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-block font-medium text-red-800 underline"
                  >
                    Attiva l&apos;API su Google Cloud →
                  </a>
                )}
                {e.nota && <p className="text-slate-500">{e.nota}</p>}
                {e.risorse.length > 0 && (
                  <ul className="max-h-40 space-y-0.5 overflow-y-auto text-slate-700">
                    {e.risorse.map((x) => {
                      // 28/11/2026: se Google non dà il nome dell'account,
                      // si mostra l'azienda del CRM agganciata a quel codice
                      const cliente =
                        s.chiave === "ads" ? clientiAds.get(x.id) : undefined;
                      return (
                        <li key={x.id} className="truncate">
                          {cliente ? (
                            <>
                              <span className="font-medium">{cliente}</span>
                              <span className="text-slate-400">
                                {" "}
                                · {x.nome}
                                {x.dettaglio && x.dettaglio !== x.nome
                                  ? ` · ${x.dettaglio}`
                                  : ""}
                              </span>
                            </>
                          ) : (
                            <>
                              {x.nome}
                              {x.dettaglio && (
                                <span className="text-slate-400"> · {x.dettaglio}</span>
                              )}
                              {s.chiave === "ads" && (
                                <span className="text-amber-600"> · nessuna azienda</span>
                              )}
                            </>
                          )}
                        </li>
                      );
                    })}
                  </ul>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

function PannelloGoogle() {
  const [stato, setStato] = useState<{
    caricato: boolean;
    configurato?: boolean;
    collegato?: boolean;
    dal?: string;
    ambiti?: string[];
    errore?: string;
  }>({ caricato: false });
  const [prova, setProva] = useState<
    null | "in-corso" | { ok: boolean; errore?: string }
  >(null);
  // l'esito del ritorno da Google, letto una volta dall'indirizzo
  const [ritorno, setRitorno] = useState<{ ok: boolean; testo?: string } | null>(
    null,
  );
  // il controllo delle chiavi (Client ID + secret accettati da Google?)
  const [chiavi, setChiavi] = useState<
    | null
    | "in-corso"
    | {
        accettate: boolean;
        dettaglio: string;
        clientIdFinale?: string;
        secretForma: "ok" | "strana" | "manca";
        redirectUri?: string;
      }
    | { errore: string }
  >(null);

  const controllaChiavi = async () => {
    setChiavi("in-corso");
    try {
      const r = await fetch("/api/google/stato?chiavi=1", { cache: "no-store" });
      const j = await r.json();
      setChiavi(j.ok ? j.chiavi : { errore: j.errore ?? "Il controllo non è riuscito." });
    } catch {
      setChiavi({ errore: "Il server del CRM non risponde." });
    }
  };

  const carica = async (conProva = false) => {
    if (conProva) setProva("in-corso");
    try {
      const r = await fetch(`/api/google/stato${conProva ? "?prova=1" : ""}`, {
        cache: "no-store",
      });
      const j = await r.json();
      setStato({
        caricato: true,
        configurato: j.configurato,
        collegato: j.collegato,
        dal: j.dal,
        ambiti: j.ambiti,
        errore: j.ok ? undefined : j.errore,
      });
      if (conProva) setProva(j.prova ?? { ok: false, errore: j.errore });
    } catch {
      setStato({ caricato: true, errore: "Il server del CRM non risponde." });
      if (conProva) setProva(null);
    }
  };

  useEffect(() => {
    const q = new URLSearchParams(window.location.search);
    const g = q.get("google");
    if (g) {
      setRitorno({ ok: g === "ok", testo: q.get("messaggio") ?? undefined });
      // via i parametri: ricaricando non si ripete l'avviso
      window.history.replaceState(null, "", "/super-admin?tab=google");
    }
    void carica();
  }, []);

  return (
    <section className="space-y-3">
      <h2 className="flex items-center gap-2 text-sm font-semibold text-slate-800">
        <KeyRound className="h-4 w-4" /> Account Google centrale
      </h2>
      <div className="space-y-3 rounded-xl border border-slate-200 bg-white p-4">
        <p className="text-xs text-slate-500">
          Serve ai <strong>report dei risultati</strong>: con un solo account
          Google dell&apos;agenzia il CRM legge, in <strong>sola lettura</strong>
          , i numeri di Google Analytics, Search Console, Google Ads e Business
          Profile dei clienti. Il permesso si dà una volta sola e resta salvato,
          cifrato.
        </p>

        {ritorno && (
          <div
            className={cn(
              "rounded-lg px-3 py-2 text-xs",
              ritorno.ok
                ? "bg-emerald-50 text-emerald-800"
                : "bg-red-50 text-red-700",
            )}
          >
            {ritorno.ok
              ? "✓ Account Google centrale collegato."
              : `Collegamento non riuscito: ${ritorno.testo ?? "errore sconosciuto"}`}
          </div>
        )}

        {!stato.caricato ? (
          <p className="text-xs text-slate-400">Controllo il collegamento…</p>
        ) : stato.errore ? (
          <p className="rounded-lg bg-red-50 px-3 py-2 text-xs text-red-700">
            {stato.errore}
          </p>
        ) : !stato.configurato ? (
          <p className="rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-900">
            Mancano le chiavi di Google sul server (
            <code className="font-mono">GOOGLE_CLIENT_ID</code>,{" "}
            <code className="font-mono">GOOGLE_CLIENT_SECRET</code>,{" "}
            <code className="font-mono">GOOGLE_TOKEN_ENCRYPTION_KEY</code>,{" "}
            <code className="font-mono">GOOGLE_REDIRECT_URI</code>): vanno
            messe nelle variabili di Vercel, non qui.
          </p>
        ) : stato.collegato ? (
          <div className="rounded-lg bg-emerald-50 px-3 py-2 text-xs text-emerald-800">
            <p>
              ✓ <strong>Collegato</strong>
              {stato.dal &&
                ` dal ${new Date(stato.dal).toLocaleString("it-IT", {
                  day: "2-digit",
                  month: "2-digit",
                  year: "numeric",
                  hour: "2-digit",
                  minute: "2-digit",
                })}`}
            </p>
            {stato.ambiti && stato.ambiti.length > 0 && (
              <p className="mt-1">
                Permessi:{" "}
                {stato.ambiti.map((a) => (
                  <span
                    key={a}
                    className="mr-1 inline-block rounded bg-white px-1.5 py-0.5 font-medium"
                  >
                    {NOMI_AMBITI[a] ?? a}
                  </span>
                ))}
              </p>
            )}
          </div>
        ) : (
          <p className="rounded-lg bg-slate-50 px-3 py-2 text-xs text-slate-600">
            Non ancora collegato.
          </p>
        )}

        {stato.caricato && stato.configurato && (
          <div className="flex flex-wrap gap-2">
            {/* un link vero, non un fetch: si va su Google e si torna qui */}
            <a
              href="/api/google/authorize"
              className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3 py-2 text-sm font-medium text-white hover:bg-slate-800"
            >
              {stato.collegato
                ? "Ricollega l'account Google centrale"
                : "Collega l'account Google centrale"}
            </a>
            <button
              type="button"
              onClick={controllaChiavi}
              disabled={chiavi === "in-corso"}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50"
            >
              {chiavi === "in-corso" ? "Controllo…" : "Controlla le chiavi"}
            </button>
            {stato.collegato && (
              <button
                type="button"
                onClick={() => carica(true)}
                disabled={prova === "in-corso"}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50"
              >
                {prova === "in-corso" ? "Provo…" : "Prova il collegamento"}
              </button>
            )}
          </div>
        )}
        {stato.collegato && <ProvaServiziGoogle />}

        {chiavi && chiavi !== "in-corso" && (
          <div
            className={cn(
              "space-y-0.5 rounded-lg px-3 py-2 text-xs",
              "errore" in chiavi || !chiavi.accettate
                ? "bg-red-50 text-red-700"
                : "bg-emerald-50 text-emerald-800",
            )}
          >
            {"errore" in chiavi ? (
              <p>{chiavi.errore}</p>
            ) : (
              <>
                <p>
                  {chiavi.accettate ? "✓ " : ""}
                  {chiavi.dettaglio}
                </p>
                <p>
                  Client ID in uso: finisce con{" "}
                  <code className="font-mono">{chiavi.clientIdFinale ?? "—"}</code>{" "}
                  (confrontalo con Google Cloud › Client).
                </p>
                <p>
                  Secret:{" "}
                  {chiavi.secretForma === "ok"
                    ? "ha la forma giusta (GOCSPX-…)"
                    : chiavi.secretForma === "manca"
                      ? "manca"
                      : "NON inizia con GOCSPX-: probabilmente è stato incollato il valore sbagliato"}
                  .
                </p>
                <p>
                  Indirizzo di ritorno:{" "}
                  <code className="font-mono">{chiavi.redirectUri ?? "manca"}</code>
                </p>
              </>
            )}
          </div>
        )}
        {prova && prova !== "in-corso" && (
          <p
            className={cn(
              "rounded-lg px-3 py-2 text-xs",
              prova.ok
                ? "bg-emerald-50 text-emerald-800"
                : "bg-red-50 text-red-700",
            )}
          >
            {prova.ok
              ? "✓ Google risponde: il permesso salvato funziona."
              : `Google non accetta il permesso: ${prova.errore ?? ""}`}
          </p>
        )}

        <div className="rounded-lg bg-slate-50 p-3 text-xs text-slate-600">
          <p className="font-semibold text-slate-700">Come si collega:</p>
          <ol className="mt-1 list-decimal space-y-1 pl-4">
            <li>
              Premere il pulsante e accedere con l&apos;
              <strong>account Google centrale</strong> dell&apos;agenzia.
            </li>
            <li>
              Se Google avvisa che l&apos;app non è verificata: «Avanzate» →
              «Vai a…».
            </li>
            <li>
              <strong>Spuntare tutte le caselle</strong> dei permessi e
              confermare: si torna qui da soli.
            </li>
          </ol>
          <p className="mt-2 text-[11px] text-slate-400">
            Va rifatto solo se il permesso viene revocato, se cambia la
            password dell&apos;account centrale o se si aggiunge un servizio
            Google.
          </p>
        </div>
      </div>
    </section>
  );
}

// ── PARAMETRI ───────────────────────────────────────────────────────────
// I numeri di riferimento dell'azienda, regolabili senza toccare il codice:
// il costo orario del Rendiconto (ore × costo) e le soglie che accendono i
// semafori nella diagnosi delle campagne. Arrivano dagli Excel del 19/08.
function PannelloParametri() {
  const imp = useImpostazioni();

  // campo numerico che salva quando esci (virgola accettata)
  const Num = ({
    etichetta,
    nota,
    chiave,
    fabbrica,
    percento,
  }: {
    etichetta: string;
    nota: string;
    chiave:
      | "costoOrarioMedio"
      | "costiFissiOrari"
      | "ctrMinimo"
      | "convRateMinimo"
      | "tolleranzaCpl"
      | "cpmSoglia";
    fabbrica: number;
    /** vero = il valore si mostra e si scrive in % (0,01 ⇢ "1") */
    percento?: boolean;
  }) => {
    const salvato = imp[chiave];
    const mostrato =
      salvato == null
        ? ""
        : String(percento ? salvato * 100 : salvato).replace(".", ",");
    return (
      <label className="block">
        <span className="mb-1 block text-xs font-medium text-slate-500">
          {etichetta}
        </span>
        <input
          defaultValue={mostrato}
          inputMode="decimal"
          placeholder={String(percento ? fabbrica * 100 : fabbrica).replace(
            ".",
            ",",
          )}
          onBlur={(e) => {
            const raw = e.target.value.trim().replace(",", ".");
            if (raw === "") {
              setImpostazione(chiave, undefined);
              return;
            }
            const n = Number(raw);
            if (!Number.isFinite(n)) return;
            setImpostazione(chiave, percento ? n / 100 : n);
          }}
          className="input max-w-[9rem] tabular-nums"
        />
        <span className="mt-1 block text-[11px] text-slate-400">{nota}</span>
      </label>
    );
  };

  return (
    <section className="space-y-4">
      {/* CONDIZIONI DI PAGAMENTO STANDARD (21/09/2026, richiesta
          dell'utente): il testo di casa, quello che finisce in fondo al
          preventivo quando il cliente non ne ha uno suo. Un preventivo non
          si esporta finché non c'è, qui o sull'anagrafica dell'azienda. */}
      <div className="space-y-2 rounded-xl border border-slate-200 bg-white p-4">
        <h2 className="text-sm font-semibold text-slate-800">
          Condizioni di pagamento standard
        </h2>
        <p className="text-xs text-slate-500">
          Modalità, tempi e clausole che chiudono il preventivo. Valgono per
          tutti i clienti; se un&apos;azienda ha condizioni sue, si scrivono
          nella sua anagrafica e vincono su queste. Sul singolo preventivo il
          testo si può ancora correggere prima di salvarlo, e da quel momento
          resta suo. Più righe: si va a capo dove vai a capo tu.
        </p>
        <textarea
          defaultValue={imp.condizioniPagamentoStandard ?? ""}
          onBlur={(e) =>
            setImpostazione("condizioniPagamentoStandard", e.target.value.trim())
          }
          rows={4}
          placeholder={
            "Es. 50% all'ordine, saldo alla consegna. Bonifico a 30 giorni data fattura.\nCanoni: rata anticipata con addebito SDD.\nPrezzi IVA esclusa."
          }
          className="input w-full text-xs"
        />
        <p className="text-[11px] text-slate-400">
          Si salva quando esci dal riquadro.
        </p>
      </div>

      <div className="space-y-2 rounded-xl border border-slate-200 bg-white p-4">
        <h2 className="text-sm font-semibold text-slate-800">
          Parametri economici (Rendiconto clienti)
        </h2>
        <p className="text-xs text-slate-500">
          Il costo di un&apos;ora di lavoro: ore fatte × (personale + fissi) è
          la voce più grossa dei costi per cliente. Vuoto = valore di fabbrica.
        </p>
        <div className="grid gap-3 sm:grid-cols-2">
          <Num
            etichetta="Costo orario medio personale (€)"
            nota="Il «30» del Rendiconto."
            chiave="costoOrarioMedio"
            fabbrica={30}
          />
          <Num
            etichetta="Costi fissi orari (€)"
            nota="Il «5» spalmato su ogni ora."
            chiave="costiFissiOrari"
            fabbrica={5}
          />
        </div>
      </div>

      <div className="space-y-2 rounded-xl border border-slate-200 bg-white p-4">
        <h2 className="text-sm font-semibold text-slate-800">
          Soglie campagne (semafori della diagnosi)
        </h2>
        <p className="text-xs text-slate-500">
          Regolano quando una campagna diventa gialla o rossa nel riquadro
          «Dati campagna» e nei report KPI. Vuoto = valore di fabbrica.
        </p>
        <div className="grid gap-3 sm:grid-cols-2">
          <Num
            etichetta="CTR minimo accettabile (%)"
            nota="Sotto, la creatività è debole (fabbrica: 1%)."
            chiave="ctrMinimo"
            fabbrica={0.01}
            percento
          />
          <Num
            etichetta="Conversion rate minimo (%)"
            nota="Quota di click che devono convertire (fabbrica: 5%)."
            chiave="convRateMinimo"
            fabbrica={0.05}
            percento
          />
          <Num
            etichetta="Tolleranza sul costo/risultato"
            nota="Allarme quando il CPL supera il target × questo numero (fabbrica: 1,3)."
            chiave="tolleranzaCpl"
            fabbrica={1.3}
          />
          <Num
            etichetta="CPM soglia «pubblico caro» (€)"
            nota="Sopra, farsi vedere costa troppo (fabbrica: 25 €)."
            chiave="cpmSoglia"
            fabbrica={25}
          />
        </div>
      </div>

      <div className="space-y-2 rounded-xl border border-slate-200 bg-white p-4">
        <h2 className="text-sm font-semibold text-slate-800">
          Chi può spostare le consegne in calendario
        </h2>
        <p className="text-xs text-slate-500">
          Gli <strong>step</strong> li ha sempre potuti trascinare chiunque li
          veda. Qui si parla della <strong>consegna del progetto</strong> — la
          pastiglia con la data, quella che nasce dal preventivo accettato: è
          una data pattuita col cliente, e di fabbrica la sposta solo
          l&apos;amministrazione. Cancellare un progetto resta comunque cosa
          da amministratore.
        </p>
        <div className="flex flex-wrap gap-2 pt-1">
          {(
            Object.keys(CHI_SPOSTA_CONSEGNE_LABEL) as LivelloSpostamento[]
          ).map((liv) => {
            const scelto =
              (imp.chiSpostaConsegne ?? CHI_SPOSTA_CONSEGNE_DEFAULT) === liv;
            return (
              <button
                key={liv}
                type="button"
                onClick={() => setImpostazione("chiSpostaConsegne", liv)}
                aria-pressed={scelto}
                className={cn(
                  "rounded-lg border px-3 py-1.5 text-sm font-medium",
                  scelto
                    ? "border-slate-900 bg-slate-900 text-white"
                    : "border-slate-200 text-slate-600 hover:bg-slate-50",
                )}
              >
                {CHI_SPOSTA_CONSEGNE_LABEL[liv]}
              </button>
            );
          })}
        </div>
        <p className="text-[11px] text-slate-400">
          Vale per il trascinamento in calendario e per il campo data nel
          riquadro del progetto. Anticipare una consegna oltre uno step già
          programmato resta impedito a tutti: prima si spostano gli step.
        </p>
      </div>
    </section>
  );
}

// ── MICROSOFT ───────────────────────────────────────────────────────────
// L'"utente del CRM" su SharePoint. Microsoft non fa più entrare le
// applicazioni con utente e password (c'è l'autenticazione a più fattori):
// al suo posto si registra un'APPLICAZIONE e le si dà accesso SOLO ai siti
// scelti. Qui dentro stanno i due identificativi, che non sono segreti; la
// password dell'applicazione sta nel file .env.local, sul server.
function PannelloMicrosoft() {
  const { msTenantId, msClientId } = useImpostazioni();
  const pronto = !!msTenantId && !!msClientId;
  // Prova del collegamento: chiede al server di elencare i file del sito.
  const [prova, setProva] = useState<
    | { stato: "fermo" }
    | { stato: "attesa" }
    | { stato: "ok"; sito: string; file: { nome: string; cartella?: string }[] }
    | { stato: "errore"; errore: string; dettaglio?: string }
  >({ stato: "fermo" });

  const provaCollegamento = async () => {
    setProva({ stato: "attesa" });
    try {
      const r = await fetch("/api/sharepoint/modelli", { cache: "no-store" });
      const d = await r.json();
      if (d.ok) setProva({ stato: "ok", sito: d.dati.sito, file: d.dati.file });
      else
        setProva({
          stato: "errore",
          errore: d.errore ?? "Errore sconosciuto.",
          dettaglio: d.dettaglio,
        });
    } catch {
      setProva({
        stato: "errore",
        errore: "Non sono riuscito a contattare il server del CRM.",
      });
    }
  };

  return (
    <section className="space-y-3">
      <h2 className="flex items-center gap-2 text-sm font-semibold text-slate-800">
        <KeyRound className="h-4 w-4" /> App di collegamento: «CRM Scalaweb»
      </h2>

      <div className="space-y-3 rounded-xl border border-slate-200 bg-white p-4">
        <div
          className={cn(
            "inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-medium",
            pronto
              ? "bg-emerald-100 text-emerald-700"
              : "bg-amber-100 text-amber-800",
          )}
        >
          {pronto
            ? "Identificativi inseriti — manca solo la password sul server"
            : "Non ancora collegato"}
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          <label className="block">
            <span className="mb-1 block text-xs font-medium text-slate-500">
              ID organizzazione (Directory / tenant ID)
            </span>
            <input
              value={msTenantId ?? ""}
              onChange={(e) =>
                setImpostazione("msTenantId", e.target.value.trim() || undefined)
              }
              placeholder="es. 12ab34cd-5678-90ef-1234-567890abcdef"
              className="input font-mono text-xs"
            />
          </label>
          <label className="block">
            <span className="mb-1 block text-xs font-medium text-slate-500">
              ID applicazione del CRM (Application / client ID)
            </span>
            <input
              value={msClientId ?? ""}
              onChange={(e) =>
                setImpostazione("msClientId", e.target.value.trim() || undefined)
              }
              placeholder="es. 98fe76dc-5432-10ba-9876-543210fedcba"
              className="input font-mono text-xs"
            />
          </label>
        </div>

        <p className="rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-900">
          <strong>La password dell&apos;applicazione non va scritta qui.</strong>{" "}
          Tutto quello che sta in questa pagina vive nel browser, quindi
          sarebbe leggibile da chiunque usi il CRM. Il segreto va incollato nel
          file <code className="font-mono">.env.local</code> del progetto, alla
          riga <code className="font-mono">MICROSOFT_CLIENT_SECRET=</code>, e da
          lì non esce mai verso il browser.
        </p>

        <div className="rounded-lg bg-slate-50 p-3 text-xs text-slate-600">
          <p className="font-semibold text-slate-700">
            Cosa deve fare l&apos;amministratore Microsoft, una volta sola:
          </p>
          <ol className="mt-1 list-decimal space-y-1 pl-4">
            <li>
              Nel portale <strong>Entra ID</strong> → Registrazioni app →{" "}
              <strong>Nuova registrazione</strong>, nome tipo &laquo;CRM
              Scalaweb&raquo;. Da qui escono i due ID qui sopra.
            </li>
            <li>
              <strong>Certificati e segreti</strong> → nuovo segreto client:
              copiarne il valore (si vede una volta sola) e incollarlo nel file
              di configurazione, non qui.
            </li>
            <li>
              <strong>Autorizzazioni API</strong> → Microsoft Graph →
              autorizzazioni applicazione → <strong>Sites.Selected</strong>,
              poi &laquo;Concedi consenso amministratore&raquo;. Con questa il
              CRM <em>non</em> vede tutto SharePoint.
            </li>
            <li>
              Infine si dà a quell&apos;applicazione l&apos;accesso{" "}
              <strong>solo al sito dei contratti</strong> (lettura, o scrittura
              se vorrai che il CRM ci depositi i contratti compilati).
            </li>
          </ol>
        </div>

        {/* LA PROVA: se qui compaiono i due modelli, il collegamento c'è. */}
        <div className="border-t border-slate-100 pt-3">
          <button
            type="button"
            onClick={provaCollegamento}
            disabled={prova.stato === "attesa"}
            className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3 py-2 text-sm font-medium text-white hover:bg-slate-800 disabled:opacity-60"
          >
            {prova.stato === "attesa"
              ? "Sto provando…"
              : "Prova il collegamento"}
          </button>

          {prova.stato === "ok" && (
            <div className="mt-2 rounded-lg border border-emerald-200 bg-emerald-50 p-3">
              <p className="text-xs font-semibold text-emerald-800">
                ✓ Collegato a &laquo;{prova.sito}&raquo; — {prova.file.length}{" "}
                file letti su SharePoint:
              </p>
              <ul className="mt-1 space-y-0.5 text-xs text-emerald-900">
                {prova.file.map((f) => (
                  <li key={(f.cartella ?? "") + f.nome}>
                    📄 {f.nome}
                    {f.cartella && (
                      <span className="text-emerald-700/70">
                        {" "}
                        — in {f.cartella}
                      </span>
                    )}
                  </li>
                ))}
              </ul>
            </div>
          )}

          {prova.stato === "errore" && (
            <div className="mt-2 rounded-lg border border-red-200 bg-red-50 p-3">
              <p className="text-xs font-semibold text-red-800">
                {prova.errore}
              </p>
              {prova.dettaglio && (
                <p className="mt-1 break-words font-mono text-[11px] text-red-700">
                  {prova.dettaglio}
                </p>
              )}
            </div>
          )}
        </div>

        <p className="border-t border-slate-100 pt-2 text-[11px] text-slate-400">
          Finché mancano questi dati, Documenti e Contratti funzionano come
          adesso: il CRM tiene i collegamenti e ti manda su SharePoint, senza
          leggere i file.
        </p>
      </div>
    </section>
  );
}

// ── META (Facebook/Instagram) ───────────────────────────────────────────
// Il collegamento per i RISULTATI AUTOMATICI: campagne (impression, click,
// spesa…) e parte organica (pagina/Instagram) dei clienti, da impaginare
// nei report. Stessa logica di SharePoint: il gettone vive sul server.
function PannelloMeta() {
  const [provo, setProvo] = useState(false);
  const [esito, setEsito] = useState<
    | null
    | {
        ok: true;
        chi: string;
        accountPubblicitari: { id: string; nome: string }[];
        pagine: { id: string; nome: string; instagram?: string }[];
      }
    | { ok: false; testo: string }
  >(null);

  const prova = async () => {
    setProvo(true);
    setEsito(null);
    try {
      const r = await fetch("/api/meta/stato");
      const j = await r.json();
      if (j.ok && j.collegato) {
        setEsito({
          ok: true,
          chi: j.chi,
          accountPubblicitari: j.accountPubblicitari ?? [],
          pagine: j.pagine ?? [],
        });
      } else {
        setEsito({
          ok: false,
          testo: j.errore ?? "Meta non risponde.",
        });
      }
    } catch {
      setEsito({ ok: false, testo: "Il server del CRM non risponde." });
    } finally {
      setProvo(false);
    }
  };

  return (
    <section className="space-y-3">
      <h2 className="flex items-center gap-2 text-sm font-semibold text-slate-800">
        <Megaphone className="h-4 w-4" /> Collegamento a Meta
        (Facebook/Instagram)
      </h2>
      <div className="space-y-3 rounded-xl border border-slate-200 bg-white p-4">
        <p className="text-xs text-slate-500">
          Serve ai <strong>risultati automatici</strong>: i numeri delle{" "}
          <strong>campagne</strong> (impression, click, copertura, spesa) e
          della <strong>parte organica</strong> (pagina Facebook e Instagram)
          dei clienti, letti da soli e impaginati nei report — senza più
          screenshot.
        </p>
        <p className="rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-900">
          <strong>Il gettone non va scritto qui.</strong> Vive sul server, nel
          file <code className="font-mono">.env.local</code> alla riga{" "}
          <code className="font-mono">META_ACCESS_TOKEN=</code> (e nelle
          variabili di Vercel), come le chiavi di SharePoint e Brevo.
        </p>
        <div className="rounded-lg bg-slate-50 p-3 text-xs text-slate-600">
          <p className="font-semibold text-slate-700">
            Cosa serve, una volta sola (dal Business Manager di Scalaweb):
          </p>
          <ol className="mt-1 list-decimal space-y-1 pl-4">
            <li>
              <strong>business.facebook.com</strong> → Impostazioni business →{" "}
              <strong>Utenti di sistema</strong> → crearne uno (o usare quello
              esistente) di tipo Amministratore.
            </li>
            <li>
              <strong>Assegnare le risorse</strong> all&apos;utente di sistema:
              gli account pubblicitari e le pagine dei clienti che il CRM deve
              leggere.
            </li>
            <li>
              <strong>Genera token</strong> con questi permessi:{" "}
              <code className="font-mono">ads_read</code>,{" "}
              <code className="font-mono">read_insights</code>,{" "}
              <code className="font-mono">pages_read_engagement</code>,{" "}
              <code className="font-mono">instagram_basic</code>,{" "}
              <code className="font-mono">instagram_manage_insights</code>,{" "}
              <code className="font-mono">business_management</code> — scadenza
              «mai» (never expire).
            </li>
            <li>
              Copiare il token nel file di configurazione (riga{" "}
              <code className="font-mono">META_ACCESS_TOKEN=</code>), non qui.
            </li>
          </ol>
        </div>
        <button
          type="button"
          onClick={prova}
          disabled={provo}
          className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3 py-2 text-sm font-medium text-white hover:bg-slate-800 disabled:opacity-50"
        >
          {provo ? "Provo…" : "Prova il collegamento"}
        </button>
        {esito && esito.ok && (
          <div className="space-y-2 rounded-lg bg-emerald-50 px-3 py-2 text-xs text-emerald-800">
            <p>
              ✓ Collegato come <strong>{esito.chi}</strong> —{" "}
              {esito.accountPubblicitari.length} account pubblicitari e{" "}
              {esito.pagine.length} pagine visibili.
            </p>
            {esito.accountPubblicitari.length > 0 && (
              <p>
                <strong>Campagne:</strong>{" "}
                {esito.accountPubblicitari.map((a) => (
                  <span
                    key={a.id}
                    className="mr-1 inline-block rounded bg-white px-1.5 py-0.5 font-medium"
                  >
                    📣 {a.nome}
                  </span>
                ))}
              </p>
            )}
            {esito.pagine.length > 0 && (
              <p>
                <strong>Pagine:</strong>{" "}
                {esito.pagine.map((p) => (
                  <span
                    key={p.id}
                    className="mr-1 inline-block rounded bg-white px-1.5 py-0.5 font-medium"
                  >
                    📘 {p.nome}
                    {p.instagram ? ` · IG @${p.instagram}` : ""}
                  </span>
                ))}
              </p>
            )}
            {esito.accountPubblicitari.length === 0 &&
              esito.pagine.length === 0 && (
                <p>
                  ⚠️ Il gettone funziona ma non vede nessuna risorsa: in
                  Business Manager vanno <strong>assegnati</strong> account
                  pubblicitari e pagine all&apos;utente di sistema.
                </p>
              )}
          </div>
        )}
        {esito && !esito.ok && (
          <div className="rounded-lg bg-red-50 px-3 py-2 text-xs text-red-700">
            {esito.testo}
          </div>
        )}
        <p className="border-t border-slate-100 pt-2 text-[11px] text-slate-400">
          Quando il collegamento è verde, il passo dopo è agganciare a ogni
          azienda il suo account pubblicitario e la sua pagina: da lì i report
          di campagne e organico si riempiono da soli.
        </p>
      </div>
    </section>
  );
}

// ── SHAREPOINT: LA SCHEDA UNICA ─────────────────────────────────────────
// Un solo collegamento (l'app registrata su Entra ID), due siti con due
// mestieri: SITO CRM = la stanza dei contratti; DatiClienti = l'archivio
// dei clienti. Prima erano tre schede separate e si faceva confusione.
function PannelloSharePoint() {
  return (
    <div className="space-y-6">
      <p className="rounded-lg bg-slate-50 px-3 py-2 text-xs text-slate-500">
        <strong className="text-slate-700">Come è organizzato:</strong> due
        collegamenti <strong>separati e indipendenti</strong>, ognuno con la
        sua app Microsoft, il suo sito e il suo semaforo. Un problema su uno
        non tocca l&apos;altro.
      </p>

      {/* ── 1. SHAREPOINT · CONTRATTI ──────────────────────────────────── */}
      <div className="space-y-4 rounded-2xl border-2 border-slate-200 bg-slate-50/40 p-4">
        <h2 className="flex items-center gap-2 text-base font-semibold text-slate-900">
          📄 SharePoint · Contratti{" "}
          <span className="rounded-full bg-slate-200 px-2 py-0.5 text-xs font-medium text-slate-600">
            sito SITO CRM · app «CRM Scalaweb»
          </span>
        </h2>
        <PannelloMicrosoft />
        <PannelloContratti />
      </div>

      {/* ── 2. SHAREPOINT · ARCHIVIO CLIENTI ───────────────────────────── */}
      <div className="space-y-4 rounded-2xl border-2 border-slate-200 bg-slate-50/40 p-4">
        <h2 className="flex items-center gap-2 text-base font-semibold text-slate-900">
          📁 SharePoint · Archivio clienti{" "}
          <span className="rounded-full bg-slate-200 px-2 py-0.5 text-xs font-medium text-slate-600">
            sito DatiClienti · app «CRM Scalaweb - Documenti Clienti»
          </span>
        </h2>
        <PannelloDocumenti />
      </div>
    </div>
  );
}

// ── CONTRATTI ───────────────────────────────────────────────────────────
// Dove stanno i due MODELLI di contratto (Rateale/Mensile e Una Tantum):
// serviranno per abbinare in automatico il contratto giusto al preventivo
// accettato, guardando il tipo di contratto dei prodotti venduti.
function PannelloContratti() {
  const {
    sharepointContrattiUrl,
    contrattoRatealeNome,
    contrattoUnaTantumNome,
  } = useImpostazioni();
  const valore = sharepointContrattiUrl ?? CARTELLA_CONTRATTI_DEFAULT;

  return (
    <section className="space-y-3">
      <h2 className="flex items-center gap-2 text-sm font-semibold text-slate-800">
        <FileSignature className="h-4 w-4" /> Percorso SharePoint per i
        Contratti
      </h2>
      <div className="rounded-xl border border-slate-200 bg-white p-4">
        <label className="block">
          <span className="mb-1 block text-xs font-medium text-slate-500">
            Cartella dei modelli di contratto
          </span>
          <input
            value={valore}
            onChange={(e) =>
              setImpostazione(
                "sharepointContrattiUrl",
                e.target.value.trim() || undefined,
              )
            }
            placeholder={CARTELLA_CONTRATTI_DEFAULT}
            className="input font-mono text-xs"
          />
        </label>
        {/* Quale file serve per quale tipo: è l'abbinamento che userà il
            CRM guardando i prodotti del preventivo accettato. */}
        <div className="mt-3 grid gap-3 sm:grid-cols-2">
          <label className="block">
            <span className="mb-1 block text-xs font-medium text-slate-500">
              Modello per i <strong>Rateale/Mensile</strong>
            </span>
            <input
              value={contrattoRatealeNome ?? CONTRATTO_RATEALE_DEFAULT}
              onChange={(e) =>
                setImpostazione(
                  "contrattoRatealeNome",
                  e.target.value.trim() || undefined,
                )
              }
              placeholder={CONTRATTO_RATEALE_DEFAULT}
              className="input text-xs"
            />
          </label>
          <label className="block">
            <span className="mb-1 block text-xs font-medium text-slate-500">
              Modello per gli <strong>Una Tantum</strong>
            </span>
            <input
              value={contrattoUnaTantumNome ?? CONTRATTO_UNA_TANTUM_DEFAULT}
              onChange={(e) =>
                setImpostazione(
                  "contrattoUnaTantumNome",
                  e.target.value.trim() || undefined,
                )
              }
              placeholder={CONTRATTO_UNA_TANTUM_DEFAULT}
              className="input text-xs"
            />
          </label>
        </div>
        <p className="mt-2 text-xs text-slate-500">
          Ogni prodotto dell&apos;anagrafica dice con quale dei due si vende,
          così quando un preventivo passa ad <strong>Accettato SÌ</strong> il
          CRM saprà quale dei due modelli tirare fuori.
        </p>
        {valore && (
          <a
            href={valore}
            target="_blank"
            rel="noopener noreferrer"
            className="mt-2 inline-flex items-center gap-1.5 text-xs font-medium text-blue-700 hover:underline"
          >
            <FolderOpen className="h-3.5 w-3.5" /> Apri la cartella su
            SharePoint
          </a>
        )}
        <p className="mt-3 border-t border-slate-100 pt-2 text-[11px] text-slate-400">
          Il collegamento vero e proprio (aprire il modello, compilarlo coi
          dati del cliente e allegarlo) arriverà con le credenziali Microsoft,
          le stesse che servono alla ricerca dei Documenti.
        </p>
      </div>
    </section>
  );
}

// ── ARCHIVIO CLIENTI (DatiClienti) ──────────────────────────────────────
// Il secondo sito: qui vivranno le cartelle dei clienti. Oggi serve al
// pulsante «Cerca su SharePoint» della maschera documenti; a breve il CRM
// ci creerà da solo la cartella del cliente quando un preventivo passa ad
// «Accettato SÌ», depositandoci il preventivo senza prezzi.
function PannelloDocumenti() {
  const { sharepointUrl } = useImpostazioni();
  // La prova del collegamento all'archivio (app e sito SEPARATI da quelli
  // dei contratti): il server risponde con le cartelle della radice.
  const [provo, setProvo] = useState(false);
  const [esitoProva, setEsitoProva] = useState<
    | null
    | { ok: true; sito: string; cartelle: string[] }
    | { ok: false; testo: string }
  >(null);
  const provaArchivioClick = async () => {
    setProvo(true);
    setEsitoProva(null);
    try {
      const r = await fetch("/api/sharepoint/archivio");
      const j = await r.json();
      if (j.ok) {
        setEsitoProva({
          ok: true,
          sito: j.dati.sito,
          cartelle: j.dati.cartelle ?? [],
        });
      } else {
        setEsitoProva({
          ok: false,
          testo: j.errore + (j.dettaglio ? ` — ${j.dettaglio}` : ""),
        });
      }
    } catch {
      setEsitoProva({ ok: false, testo: "Il server non risponde." });
    } finally {
      setProvo(false);
    }
  };

  return (
    <section className="space-y-3">
      <h2 className="flex items-center gap-2 text-sm font-semibold text-slate-800">
        <FolderOpen className="h-4 w-4" /> Sito dell&apos;archivio e prova del
        collegamento
      </h2>
      <div className="space-y-2 rounded-xl border border-slate-200 bg-white p-4">
        <label className="block">
          <span className="mb-1 block text-xs font-medium text-slate-500">
            Indirizzo del sito SharePoint dell&apos;archivio
          </span>
          <input
            value={sharepointUrl ?? ""}
            onChange={(e) =>
              setImpostazione("sharepointUrl", e.target.value.trim() || undefined)
            }
            placeholder="https://scalaweborg.sharepoint.com/sites/DatiClienti"
            className="input"
          />
        </label>
        <p className="text-xs text-slate-500">
          Oggi serve al pulsante <strong>Cerca su SharePoint</strong> della
          maschera documenti (i file restano su SharePoint, il CRM salva solo
          il collegamento).
        </p>
        <p className="rounded-lg bg-sky-50 px-3 py-2 text-xs text-sky-800">
          <strong>L&apos;archivio automatico:</strong> quando un preventivo
          passa ad <strong>Accettato SÌ</strong>, il CRM crea qui la cartella
          del cliente (copia del modello «A) Standard Cliente» in Progetti
          Attivi) e deposita in Condivisa/Documenti la{" "}
          <strong>scheda d&apos;ordine</strong> (i servizi dell&apos;offerta,{" "}
          <em>senza la parte economica</em>). Questo sito usa un&apos;app
          Microsoft <strong>separata</strong> («CRM Scalaweb - Documenti
          Clienti»): le sue credenziali stanno in .env.local come{" "}
          <code>MICROSOFT_ARCHIVIO_…</code>, distinte da quelle dei contratti.
        </p>
        <div>
          <button
            type="button"
            onClick={provaArchivioClick}
            disabled={provo}
            className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3 py-2 text-sm font-medium text-white hover:bg-slate-800 disabled:opacity-50"
          >
            {provo ? "Provo…" : "Prova il collegamento all'archivio"}
          </button>
          {esitoProva && esitoProva.ok && (
            <div className="mt-2 rounded-lg bg-emerald-50 px-3 py-2 text-xs text-emerald-800">
              ✓ Collegato a «{esitoProva.sito}»
              {esitoProva.cartelle.length > 0 ? (
                <>
                  {" "}
                  — cartelle nella radice:{" "}
                  {esitoProva.cartelle.map((c) => (
                    <span
                      key={c}
                      className="mr-1 inline-block rounded bg-white px-1.5 py-0.5 font-medium"
                    >
                      📁 {c}
                    </span>
                  ))}
                </>
              ) : (
                " — la raccolta è ancora vuota (nessuna cartella)."
              )}
            </div>
          )}
          {esitoProva && !esitoProva.ok && (
            <div className="mt-2 rounded-lg bg-red-50 px-3 py-2 text-xs text-red-700">
              {esitoProva.testo}
            </div>
          )}
        </div>
      </div>
    </section>
  );
}

// ── SCONTI ──────────────────────────────────────────────────────────────
// Anagrafica degli sconti utilizzabili nei preventivi: su una riga
// (prodotto/servizio) e/o come sconto finale su tutto il preventivo.
function PannelloSconti() {
  const sconti = useSconti();
  const [crea, setCrea] = useState(false);

  return (
    <section className="space-y-2">
      <div className="flex items-center justify-between gap-2">
        <h2 className="flex items-center gap-2 text-sm font-semibold text-slate-800">
          <Percent className="h-4 w-4" /> Sconti
          <span className="rounded-full bg-slate-100 px-2 text-xs font-medium text-slate-500">
            {sconti.length}
          </span>
        </h2>
        <button
          type="button"
          onClick={() => setCrea((v) => !v)}
          className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-2 text-sm font-medium text-white hover:bg-emerald-700"
        >
          {crea ? <X className="h-4 w-4" /> : <Plus className="h-4 w-4" />}
          {crea ? "Chiudi" : "Nuovo sconto"}
        </button>
      </div>
      <p className="text-xs text-slate-500">
        Questi sconti si scelgono nel preventivo: su una{" "}
        <strong>singola riga</strong> e/o come <strong>sconto finale</strong> su
        tutto. Cambiarli qui non tocca i preventivi già inviati.
      </p>

      {crea && <FormSconto onDone={() => setCrea(false)} />}

      {sconti.length === 0 ? (
        <div className="rounded-xl border border-dashed border-slate-200 px-4 py-8 text-center text-sm text-slate-400">
          Nessuno sconto. Creane uno: descrizione e percentuale.
        </div>
      ) : (
        <ul className="space-y-2">
          {sconti.map((s) => (
            <RigaSconto key={s.id} s={s} />
          ))}
        </ul>
      )}
    </section>
  );
}

function FormSconto({ onDone }: { onDone: () => void }) {
  const [nome, setNome] = useState("");
  const [pct, setPct] = useState("");
  const [note, setNote] = useState("");
  const [errore, setErrore] = useState("");

  const salva = () => {
    const n = Number(pct.replace(",", "."));
    if (!nome.trim()) {
      setErrore("Scrivi la descrizione dello sconto.");
      return;
    }
    if (!pct.trim() || Number.isNaN(n) || n <= 0 || n > 100) {
      setErrore("Metti una percentuale da 1 a 100.");
      return;
    }
    setErrore("");
    addSconto({
      nome: nome.trim(),
      percentuale: Math.round(n * 100) / 100,
      note: note.trim() || undefined,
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
      <label className="relative block lg:col-span-2">
        <span className="mb-1 block text-xs font-medium text-slate-500">
          Descrizione *
        </span>
        <input
          value={nome}
          onChange={(e) => {
            setNome(e.target.value);
            if (errore) setErrore("");
          }}
          autoFocus
          placeholder="Es. Cliente storico"
          className={cn("input", errore && !nome.trim() && "border-red-400")}
        />
        <AvvisoCampo testo={!nome.trim() ? errore : ""} />
      </label>
      <label className="relative block">
        <span className="mb-1 block text-xs font-medium text-slate-500">
          Sconto (%) *
        </span>
        <input
          value={pct}
          onChange={(e) => {
            setPct(e.target.value);
            if (errore) setErrore("");
          }}
          inputMode="decimal"
          placeholder="Es. 10"
          className={cn("input", errore && nome.trim() && "border-red-400")}
        />
        <AvvisoCampo testo={nome.trim() ? errore : ""} />
      </label>
      <label className="block">
        <span className="mb-1 block text-xs font-medium text-slate-500">
          Note (facoltative)
        </span>
        <input
          value={note}
          onChange={(e) => setNote(e.target.value)}
          placeholder="Quando si applica…"
          className="input"
        />
      </label>
      <div className="flex items-end justify-end gap-2 sm:col-span-2 lg:col-span-4">
        <button
          type="button"
          onClick={onDone}
          className="rounded-lg border border-slate-200 px-4 py-2 text-sm font-medium text-slate-600 hover:bg-slate-50"
        >
          Annulla
        </button>
        <BottoneSalva onSalva={salva}>Salva sconto</BottoneSalva>
      </div>
    </form>
  );
}

// Anche qui si modifica e poi si salva.
function RigaSconto({ s }: { s: Sconto }) {
  const daSconto = () => ({
    nome: s.nome,
    percentuale: String(s.percentuale),
    note: s.note ?? "",
  });
  const [bozza, setBozza] = useState(daSconto);
  const cambiato = JSON.stringify(bozza) !== JSON.stringify(daSconto());

  return (
    <li className="space-y-2 rounded-xl border border-slate-200 bg-white p-3">
      <div className="grid gap-2 sm:grid-cols-[1fr_7rem_1fr_auto] sm:items-end">
        <label className="block">
          <span className="mb-1 block text-[11px] font-medium text-slate-400">
            Descrizione
          </span>
          <input
            value={bozza.nome}
            onChange={(e) => setBozza({ ...bozza, nome: e.target.value })}
            className="input"
          />
        </label>
        <label className="block">
          <span className="mb-1 block text-[11px] font-medium text-slate-400">
            Sconto (%)
          </span>
          <input
            value={bozza.percentuale}
            onChange={(e) =>
              setBozza({ ...bozza, percentuale: e.target.value })
            }
            inputMode="decimal"
            className="input text-right"
          />
        </label>
        <label className="block">
          <span className="mb-1 block text-[11px] font-medium text-slate-400">
            Note
          </span>
          <input
            value={bozza.note}
            onChange={(e) => setBozza({ ...bozza, note: e.target.value })}
            placeholder="—"
            className="input"
          />
        </label>
        <button
          type="button"
          onClick={() => removeSconto(s.id)}
          aria-label="Elimina sconto"
          title="Elimina sconto"
          className="mb-1 grid h-9 w-9 place-items-center rounded-lg text-slate-400 hover:bg-red-50 hover:text-red-600"
        >
          <Trash2 className="h-4 w-4" />
        </button>
      </div>
      <BarraSalva
        cambiato={cambiato}
        onSalva={() => {
          const n = Number(bozza.percentuale.replace(",", "."));
          updateSconto(s.id, {
            nome: bozza.nome.trim() || s.nome,
            percentuale:
              Number.isNaN(n) || n < 0 || n > 100 ? s.percentuale : n,
            note: bozza.note.trim() || undefined,
          });
        }}
        onAnnulla={() => setBozza(daSconto())}
      />
    </li>
  );
}

// ── Nuovo utente ────────────────────────────────────────────────────────
function FormUtente({ onDone }: { onDone: () => void }) {
  const [nome, setNome] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const gruppi = useGruppi();
  const specializzazioni = useSpecializzazioni();
  const [gruppoId, setGruppoId] = useState("");
  const [caps, setCaps] = useState<Capability[]>([]);

  const [erroreAccesso, setErroreAccesso] = useState("");

  const salva = async () => {
    if (!nome.trim()) return;
    // S10 (16/10/2026): le regole sulle password prima di creare
    const difetto = password
      ? difettoPassword(password, { email, nome })
      : null;
    if (difetto) {
      setErroreAccesso(difetto);
      return;
    }
    const g = gruppi.find((x) => x.id === gruppoId);
    // la password NON si salva nella scheda: va solo all'accesso vero
    const creata = addPersona({
      nome: nome.trim(),
      email: email.trim() || undefined,
      ruolo: g ? livelloDiGruppo(g) : "operativo",
      capabilities: caps.length ? caps : undefined,
    });
    // entra subito nel gruppo scelto
    if (g && creata) impostaMembri(g.id, [...g.membri, creata.id]);
    // CON EMAIL E PASSWORD L'ACCESSO SI CREA QUI (20/08/2026): un giro solo,
    // niente pulsanti a parte. Se il server dice no, l'utente resta creato
    // e l'errore si legge — l'accesso si ritenta dalla sua scheda.
    if (creata && email.trim() && password) {
      try {
        const r = await fetch("/api/accessi/imposta", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            utenteId: creata.id,
            nome: nome.trim(),
            email: email.trim(),
            password,
            ruolo: g ? livelloDiGruppo(g) : "operativo",
          }),
        });
        const d = await r.json();
        if (!d.ok) {
          setErroreAccesso(
            (d.errore ?? "Accesso non creato.") +
              " L'utente è stato creato: sistemalo dalla sua scheda.",
          );
          return;
        }
      } catch {
        setErroreAccesso(
          "Il server non risponde: l'utente è creato ma l'accesso no. Riprova dalla sua scheda.",
        );
        return;
      }
    }
    onDone();
  };

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        salva();
      }}
      className="space-y-3 rounded-xl border border-slate-200 bg-white p-4"
    >
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <label className="block">
          <span className="mb-1 block text-xs font-medium text-slate-500">
            Nome *
          </span>
          <input
            value={nome}
            onChange={(e) => setNome(e.target.value)}
            autoFocus
            placeholder="Es. Mario Rossi"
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
            placeholder="nome@scalaweb.it"
            autoComplete="off"
            className="input"
          />
        </label>
        <label className="block">
          <span className="mb-1 block text-xs font-medium text-slate-500">
            Password provvisoria
          </span>
          <input
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            autoComplete="new-password"
            placeholder={`almeno ${MINIMO_PASSWORD} caratteri`}
            title="Al primo accesso la persona dovrà sceglierne una sua"
            className="input"
          />
        </label>
        <label className="block">
          <span className="mb-1 block text-xs font-medium text-slate-500">
            Gruppo
          </span>
          <select
            value={gruppoId}
            onChange={(e) => setGruppoId(e.target.value)}
            className="input"
          >
            <option value="">— Nessun gruppo —</option>
            {gruppiPrincipali(gruppi).map((g) => (
              <option key={g.id} value={g.id}>
                {g.nome}
              </option>
            ))}
          </select>
        </label>
      </div>

      {specializzazioni.length > 0 && (
        <div>
          <span className="mb-1 block text-xs font-medium text-slate-500">
            Specializzazioni (combinabili)
          </span>
          <div className="flex flex-wrap gap-2">
            {specializzazioni.map((s) => (
              <button
                key={s.id}
                type="button"
                onClick={() =>
                  setCaps((prev) =>
                    prev.includes(s.id)
                      ? prev.filter((x) => x !== s.id)
                      : [...prev, s.id],
                  )
                }
                className={cn(
                  "rounded-full border px-3 py-1.5 text-xs font-medium",
                  caps.includes(s.id)
                    ? "border-slate-900 bg-slate-900 text-white"
                    : "border-slate-200 bg-white text-slate-600",
                )}
              >
                {s.nome}
              </button>
            ))}
          </div>
        </div>
      )}

      {erroreAccesso && (
        <p className="rounded-lg bg-red-50 px-3 py-2 text-xs font-medium text-red-700">
          {erroreAccesso}
        </p>
      )}
      <div className="flex justify-end gap-2">
        <button
          type="button"
          onClick={onDone}
          className="rounded-lg border border-slate-200 px-4 py-2 text-sm font-medium text-slate-600 hover:bg-slate-50"
        >
          Annulla
        </button>
        <button
          type="submit"
          className="rounded-lg bg-slate-900 px-4 py-2 text-sm font-medium text-white hover:bg-slate-800"
        >
          Crea utente
        </button>
      </div>
    </form>
  );
}

// ── Riga utente: dati modificabili + colore ─────────────────────────────
function RigaUtente({ p, team }: { p: Persona; team: Persona[] }) {
  const gruppi = useGruppi();
  const specializzazioni = useSpecializzazioni();
  const coloriPresi = new Set(
    team.filter((x) => x.id !== p.id && x.colore).map((x) => x.colore),
  );

  // Si scrive in una BOZZA: niente va nel CRM finché non premi Salva.
  const daPersona = () => ({
    nome: p.nome,
    email: p.email ?? "",
    // la password non si ricorda nella scheda (S10, 16/10/2026: prima la
    // vecchia tornava indietro a ogni Salva e cancellava quella che la
    // persona si era scelta): la casella parte sempre vuota
    password: "",
    // chi sta in più gruppi parte da quello con l'accesso più ampio
    // (10/09/2026: prima «il primo che capitava», e a Simone, in
    // Amministrazione e in Proprietà, salvare una specializzazione ha
    // riscritto il ruolo a responsabile e tolto Super Admin)
    gruppoId: gruppoPrincipaleDiPersona(gruppi, p.id)?.id ?? "",
    capabilities: p.capabilities ?? [],
    accessoTotale: !!p.accessoTotale,
    colore: p.colore ?? "",
  });
  const [bozza, setBozza] = useState(daPersona);
  const originale = JSON.stringify(daPersona());
  const cambiato = JSON.stringify(bozza) !== originale;
  const set = (patch: Partial<ReturnType<typeof daPersona>>) =>
    setBozza((b) => ({ ...b, ...patch }));

  const gruppoScelto = gruppi.find((g) => g.id === bozza.gruppoId);
  const eProprieta = gruppoScelto
    ? livelloDiGruppo(gruppoScelto) === "admin"
    : false;

  // ── ACCESSO AL CRM (19/08/2026): mail e password di QUESTA scheda
  // diventano il login vero. Niente più registrazione dall'esterno.
  const [accesso, setAccesso] = useState<
    | { stato: "fermo" }
    | { stato: "attesa" }
    | { stato: "ok" }
    | { stato: "errore"; testo: string }
  >({ stato: "fermo" });

  const attivaAccesso = async () => {
    setAccesso({ stato: "attesa" });
    try {
      const r = await fetch("/api/accessi/imposta", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          utenteId: p.id,
          nome: bozza.nome.trim() || p.nome,
          email: bozza.email.trim(),
          password: bozza.password,
          ruolo: gruppoScelto ? livelloDiGruppo(gruppoScelto) : p.ruolo,
        }),
      });
      const d = await r.json();
      if (d.ok) {
        setAccesso({ stato: "ok" });
        set({ password: "" });
      } else setAccesso({ stato: "errore", testo: d.errore ?? "Non riuscito." });
    } catch {
      setAccesso({
        stato: "errore",
        testo: "Il server non risponde: riprova tra un attimo.",
      });
    }
  };

  // AZZERA LA VERIFICA IN DUE PASSAGGI (03/10/2026)
  const [azzera, setAzzera] = useState<
    | { stato: "fermo" }
    | { stato: "chiedi" }
    | { stato: "attesa" }
    | { stato: "ok" }
    | { stato: "errore"; testo: string }
  >({ stato: "fermo" });
  const azzeraDuePassaggi = async () => {
    setAzzera({ stato: "attesa" });
    try {
      const r = await fetch("/api/accessi/azzera-due-passaggi", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ utenteId: p.id }),
      });
      const d = await r.json();
      if (d.ok) setAzzera({ stato: "ok" });
      else setAzzera({ stato: "errore", testo: d.errore ?? "Non riuscito." });
    } catch {
      setAzzera({
        stato: "errore",
        testo: "Il server non risponde: riprova tra un attimo.",
      });
    }
  };

  const salva = () => {
    // S10 (16/10/2026): una password nuova deve rispettare le regole
    if (bozza.password) {
      const difetto = difettoPassword(bozza.password, {
        email: bozza.email,
        nome: bozza.nome,
      });
      if (difetto) {
        setAccesso({ stato: "errore", testo: difetto });
        return;
      }
    }
    // il gruppo: dentro quello scelto, fuori dagli altri principali —
    // ma SOLO se l'hai cambiato davvero (10/09/2026): chi sta in due
    // gruppi e salva un'altra cosa (una specializzazione, il colore) non
    // deve ritrovarsi buttato fuori dal secondo gruppo
    const gruppoCambiato = bozza.gruppoId !== daPersona().gruppoId;
    if (gruppoCambiato)
      gruppiPrincipali(gruppi).forEach((g) => {
        const dentro = g.membri.includes(p.id);
        if (g.id === bozza.gruppoId && !dentro)
          impostaMembri(g.id, [...g.membri, p.id]);
        if (g.id !== bozza.gruppoId && dentro)
          impostaMembri(
            g.id,
            g.membri.filter((m) => m !== p.id),
          );
      });
    updatePersona(p.id, {
      nome: bozza.nome.trim() || p.nome,
      email: bozza.email.trim() || undefined,
      ruolo: gruppoScelto ? livelloDiGruppo(gruppoScelto) : p.ruolo,
      capabilities: bozza.capabilities.length ? bozza.capabilities : undefined,
      accessoTotale: eProprieta && bozza.accessoTotale ? true : undefined,
      colore: bozza.colore || undefined,
    });
    // SALVA FA TUTTO (20/08/2026): se c'è la mail e una password scritta —
    // o la mail è cambiata su un accesso già attivo — l'account vero si
    // crea/aggiorna qui, senza pulsanti a parte (il doppio passaggio
    // «Salva + Attiva accesso» aveva già fregato l'utente).
    const emailCambiata =
      bozza.email.trim() !== (p.email ?? "") && !!bozza.email.trim();
    if (bozza.email.trim() && (bozza.password || emailCambiata)) {
      void attivaAccesso();
    }
  };

  return (
    <li className="rounded-xl border border-slate-200 bg-white p-3">
      <div className="flex items-start gap-3">
        <span
          className="grid h-9 w-9 shrink-0 place-items-center rounded-full text-sm font-semibold text-white"
          style={{ backgroundColor: bozza.colore || colorePersona(p) }}
        >
          {(bozza.nome || p.nome)
            .split(" ")
            .map((x) => x[0])
            .slice(0, 2)
            .join("")
            .toUpperCase()}
        </span>

        <div className="grid min-w-0 flex-1 gap-2 sm:grid-cols-2 lg:grid-cols-4">
          <label className="block">
            <span className="mb-0.5 block text-[10px] font-medium uppercase text-slate-400">
              Nome
            </span>
            <input
              value={bozza.nome}
              onChange={(e) => set({ nome: e.target.value })}
              className="w-full rounded-md border border-slate-200 px-2 py-1 text-sm"
            />
          </label>
          <label className="block">
            <span className="mb-0.5 block text-[10px] font-medium uppercase text-slate-400">
              Email
            </span>
            <input
              value={bozza.email}
              onChange={(e) => set({ email: e.target.value })}
              placeholder="email di accesso"
              autoComplete="off"
              className="w-full rounded-md border border-slate-200 px-2 py-1 text-sm"
            />
          </label>
          <label className="block">
            <span className="mb-0.5 block text-[10px] font-medium uppercase text-slate-400">
              Password
            </span>
            <input
              type="password"
              value={bozza.password}
              onChange={(e) => set({ password: e.target.value })}
              placeholder="vuota = resta la sua"
              title={`Nuova password provvisoria (almeno ${MINIMO_PASSWORD} caratteri): al primo accesso la persona ne sceglierà una sua`}
              autoComplete="new-password"
              className="w-full rounded-md border border-slate-200 px-2 py-1 text-sm"
            />
          </label>
          <label className="block">
            <span className="mb-0.5 block text-[10px] font-medium uppercase text-slate-400">
              Gruppo
            </span>
            <select
              value={bozza.gruppoId}
              onChange={(e) => set({ gruppoId: e.target.value })}
              className="w-full rounded-md border border-slate-200 px-2 py-1 text-sm"
            >
              <option value="">— Nessun gruppo —</option>
              {gruppiPrincipali(gruppi).map((g) => (
                <option key={g.id} value={g.id}>
                  {g.nome}
                </option>
              ))}
            </select>
          </label>

          {/* Passepartout: solo per chi sta in un gruppo della Proprietà */}
          {eProprieta && (
            <label className="flex items-center gap-2 sm:col-span-2 lg:col-span-4">
              <input
                type="checkbox"
                checked={bozza.accessoTotale}
                onChange={(e) => set({ accessoTotale: e.target.checked })}
                className="h-4 w-4"
              />
              <span className="text-xs text-slate-600">
                <strong>Accesso a tutto il CRM</strong> — vede ogni sezione,
                qualunque cosa dica il suo gruppo.
              </span>
            </label>
          )}

          {/* Specializzazioni: si scelgono dall'anagrafica (scheda accanto) */}
          <div className="sm:col-span-2 lg:col-span-4">
            <span className="mb-0.5 block text-[10px] font-medium uppercase text-slate-400">
              Specializzazioni
            </span>
            {specializzazioni.length === 0 ? (
              <p className="text-xs text-slate-400">
                Nessuna in anagrafica: creale nella scheda{" "}
                <strong>Specializzazioni</strong>.
              </p>
            ) : (
              <div className="flex flex-wrap gap-1.5">
                {specializzazioni.map((s) => {
                  const on = bozza.capabilities.includes(s.id);
                  return (
                    <button
                      key={s.id}
                      type="button"
                      onClick={() =>
                        set({
                          capabilities: on
                            ? bozza.capabilities.filter((x) => x !== s.id)
                            : [...bozza.capabilities, s.id],
                        })
                      }
                      className={cn(
                        "rounded-full border px-2.5 py-1 text-xs font-medium",
                        on
                          ? "border-slate-900 bg-slate-900 text-white"
                          : "border-slate-200 bg-white text-slate-500",
                      )}
                    >
                      {s.nome}
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {/* Colore personale (unico per utente) */}
          <div className="sm:col-span-2 lg:col-span-4">
            <span className="mb-0.5 block text-[10px] font-medium uppercase text-slate-400">
              Colore in calendario
            </span>
            <div className="flex flex-wrap gap-1.5">
              {PALETTE_COLORI.map((c) => {
                const preso = coloriPresi.has(c);
                const mio = bozza.colore === c;
                return (
                  <button
                    key={c}
                    type="button"
                    disabled={preso}
                    title={preso ? "Colore già usato da un altro utente" : c}
                    onClick={() => set({ colore: c })}
                    style={{ backgroundColor: c }}
                    className={cn(
                      "h-6 w-6 rounded-full ring-offset-2",
                      mio && "ring-2 ring-slate-900",
                      preso && "cursor-not-allowed opacity-25",
                    )}
                  />
                );
              })}
            </div>
          </div>

          {/* L'ACCESSO VERO lo fa SALVA: mail + password scritte qui sopra
              diventano il login (password vuota = resta quella che ha).
              Il vecchio pulsante «Attiva accesso» separato è stato tolto il
              20/08/2026: due passaggi per un'azione sola confondevano. */}
          <div className="sm:col-span-2 lg:col-span-4">
            <p className="mb-1 flex items-center gap-1.5 text-[11px] text-slate-400">
              <KeyRound className="h-3.5 w-3.5 shrink-0" />
              Salvando, email e password diventano l&apos;accesso al CRM
              (password vuota: resta quella che la persona ha già). Una
              password scritta qui è provvisoria: al primo accesso la persona
              ne sceglie una sua.
            </p>
            {accesso.stato === "attesa" && (
              <p className="mb-1 text-xs font-medium text-slate-500">
                Sto scrivendo l&apos;accesso…
              </p>
            )}
            {accesso.stato === "ok" && (
              <p className="mb-1 text-xs font-medium text-emerald-700">
                Accesso attivo: può entrare da /login con questa email e la
                password provvisoria, poi ne sceglie una sua.
              </p>
            )}
            {accesso.stato === "errore" && (
              <p className="mb-1 text-xs font-medium text-red-700">
                Scheda salvata, ma l&apos;accesso no: {accesso.testo}
              </p>
            )}
            {/* LA VERIFICA IN DUE PASSAGGI (03/10/2026): chi ha perso o
                cambiato telefono, al prossimo accesso inquadra un QR nuovo.
                Conferma in pagina: niente finestre del browser. */}
            {p.email && (
              <div className="mb-1 flex flex-wrap items-center gap-2 text-[11px]">
                {azzera.stato === "fermo" && (
                  <button
                    type="button"
                    onClick={() => setAzzera({ stato: "chiedi" })}
                    className="inline-flex items-center gap-1 font-medium text-slate-500 hover:text-red-600 hover:underline"
                  >
                    <ShieldOff className="h-3.5 w-3.5" /> Azzera la verifica in
                    due passaggi
                  </button>
                )}
                {azzera.stato === "chiedi" && (
                  <>
                    <span className="font-medium text-slate-700">
                      Azzerare la verifica di {p.nome}? Al prossimo accesso
                      dovrà inquadrare un QR nuovo.
                    </span>
                    <button
                      type="button"
                      onClick={azzeraDuePassaggi}
                      className="rounded-md bg-red-600 px-2 py-0.5 font-medium text-white hover:bg-red-700"
                    >
                      Sì, azzera
                    </button>
                    <button
                      type="button"
                      onClick={() => setAzzera({ stato: "fermo" })}
                      className="rounded-md px-2 py-0.5 font-medium text-slate-500 hover:bg-slate-100"
                    >
                      No
                    </button>
                  </>
                )}
                {azzera.stato === "attesa" && (
                  <span className="text-slate-500">Sto azzerando…</span>
                )}
                {azzera.stato === "ok" && (
                  <span className="font-medium text-emerald-700">
                    Fatto: al prossimo accesso {p.nome} collegherà di nuovo
                    l&apos;app.
                  </span>
                )}
                {azzera.stato === "errore" && (
                  <span className="font-medium text-red-700">{azzera.testo}</span>
                )}
              </div>
            )}
            <BarraSalva
              cambiato={cambiato}
              onSalva={salva}
              onAnnulla={() => setBozza(daPersona())}
            />
          </div>
        </div>

        <button
          type="button"
          onClick={() => removePersona(p.id)}
          aria-label="Elimina utente"
          className="grid h-9 w-9 shrink-0 place-items-center rounded-lg text-slate-400 hover:bg-red-50 hover:text-red-600"
        >
          <Trash2 className="h-4 w-4" />
        </button>
      </div>
    </li>
  );
}

// ── Barra "Salva" delle schede di Super Admin ───────────────────────────
// Le modifiche restano in sospeso finché non si preme Salva: così si vede
// sempre se una cosa è stata registrata o no.
function BarraSalva({
  cambiato,
  onSalva,
  onAnnulla,
}: {
  cambiato: boolean;
  onSalva: () => void;
  onAnnulla: () => void;
}) {
  const [salvato, setSalvato] = useState(false);

  return (
    <div className="flex items-center justify-end gap-2 border-t border-slate-100 pt-2">
      {salvato && !cambiato && (
        <span className="text-xs font-medium text-emerald-700">Salvato.</span>
      )}
      {cambiato && (
        <>
          <span className="mr-auto text-xs text-amber-600">
            Modifiche non salvate
          </span>
          <button
            type="button"
            onClick={() => {
              onAnnulla();
              setSalvato(false);
            }}
            className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-50"
          >
            Annulla
          </button>
        </>
      )}
      <button
        type="button"
        disabled={!cambiato}
        onClick={() => {
          onSalva();
          setSalvato(true);
        }}
        className={cn(
          "rounded-lg px-4 py-1.5 text-xs font-semibold",
          cambiato
            ? "bg-slate-900 text-white hover:bg-slate-800"
            : "cursor-not-allowed bg-slate-100 text-slate-400",
        )}
      >
        Salva
      </button>
    </div>
  );
}

// ── Nuovo gruppo ────────────────────────────────────────────────────────
function FormGruppo({
  team,
  onDone,
}: {
  team: Persona[];
  onDone: () => void;
}) {
  const [nome, setNome] = useState("");
  const [membri, setMembri] = useState<string[]>([]);

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        if (!nome.trim()) return;
        addGruppo(nome.trim(), membri);
        onDone();
      }}
      className="space-y-3 rounded-xl border border-slate-200 bg-white p-4"
    >
      <label className="block">
        <span className="mb-1 block text-xs font-medium text-slate-500">
          Nome del gruppo *
        </span>
        <input
          value={nome}
          onChange={(e) => setNome(e.target.value)}
          autoFocus
          placeholder="Es. Reparto grafica"
          className="input max-w-sm"
        />
      </label>
      <div>
        <span className="mb-1 block text-xs font-medium text-slate-500">
          Membri
        </span>
        <div className="flex flex-wrap gap-1.5">
          {team.map((p) => {
            const dentro = membri.includes(p.id);
            return (
              <button
                key={p.id}
                type="button"
                onClick={() =>
                  setMembri((prev) =>
                    dentro ? prev.filter((x) => x !== p.id) : [...prev, p.id],
                  )
                }
                className={cn(
                  "inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-medium",
                  dentro
                    ? "border-slate-900 bg-slate-900 text-white"
                    : "border-slate-200 bg-white text-slate-600",
                )}
              >
                <span
                  className="h-2 w-2 rounded-full"
                  style={{ backgroundColor: colorePersona(p) }}
                />
                {p.nome}
              </button>
            );
          })}
        </div>
      </div>
      <div className="flex justify-end gap-2">
        <button
          type="button"
          onClick={onDone}
          className="rounded-lg border border-slate-200 px-4 py-2 text-sm font-medium text-slate-600 hover:bg-slate-50"
        >
          Annulla
        </button>
        <button
          type="submit"
          className="rounded-lg bg-slate-900 px-4 py-2 text-sm font-medium text-white hover:bg-slate-800"
        >
          Crea gruppo
        </button>
      </div>
    </form>
  );
}

// ── Una specializzazione dell'anagrafica: si rinomina e si salva ────────
function RigaSpecializzazione({
  s,
  quanti,
}: {
  s: { id: string; nome: string };
  quanti: number;
}) {
  const [nome, setNome] = useState(s.nome);
  const cambiato = nome !== s.nome;

  return (
    <div className="rounded-xl border border-slate-200 bg-white p-2.5">
      <div className="flex items-center gap-2">
        <input
          value={nome}
          onChange={(e) => setNome(e.target.value)}
          aria-label="Nome della specializzazione"
          className="min-w-0 flex-1 rounded-md border border-slate-200 px-2 py-1 text-sm font-medium text-slate-800"
        />
        <span className="shrink-0 rounded-full bg-slate-100 px-2 py-0.5 text-[11px] text-slate-500">
          {quanti} utent{quanti === 1 ? "e" : "i"}
        </span>
        <button
          type="button"
          onClick={() => removeSpecializzazione(s.id)}
          aria-label={`Elimina ${s.nome}`}
          className="grid h-7 w-7 shrink-0 place-items-center rounded-lg text-slate-400 hover:bg-red-50 hover:text-red-600"
        >
          <Trash2 className="h-4 w-4" />
        </button>
      </div>
      {cambiato && (
        <BarraSalva
          cambiato={cambiato}
          onSalva={() => updateSpecializzazione(s.id, nome)}
          onAnnulla={() => setNome(s.nome)}
        />
      )}
    </div>
  );
}

// ── UTENTI, GRUPPI E SPECIALIZZAZIONI ───────────────────────────────────
// Tre elenchi separati per non fare confusione: gli UTENTI (dove si sceglie
// il gruppo e le specializzazioni da elenchi già pronti) e le due anagrafiche
// che li alimentano.
type Vista = "utenti" | "gruppi" | "specializzazioni";

function PannelloUtenti() {
  const team = useTeam();
  const gruppi = useGruppi();
  const specializzazioni = useSpecializzazioni();
  const [vista, setVista] = useState<Vista>("utenti");

  const viste: { key: Vista; label: string; n: number }[] = [
    { key: "utenti", label: "Utenti", n: team.length },
    {
      key: "gruppi",
      label: "Gruppi (accesso a moduli CRM)",
      n: gruppiPrincipali(gruppi).length,
    },
    {
      key: "specializzazioni",
      label: "Specializzazioni",
      n: specializzazioni.length,
    },
  ];

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap gap-1.5">
        {viste.map((v) => (
          <button
            key={v.key}
            type="button"
            onClick={() => setVista(v.key)}
            className={cn(
              "inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-sm font-medium",
              vista === v.key
                ? "border-slate-900 bg-slate-900 text-white"
                : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50",
            )}
          >
            {v.label}
            <span
              className={cn(
                "rounded-full px-1.5 text-[11px]",
                vista === v.key ? "bg-white/20" : "bg-slate-100 text-slate-500",
              )}
            >
              {v.n}
            </span>
          </button>
        ))}
      </div>

      {vista === "utenti" && <VistaUtenti />}
      {vista === "gruppi" && <VistaGruppi />}
      {vista === "specializzazioni" && <VistaSpecializzazioni />}
    </div>
  );
}

// ── UTENTI ──────────────────────────────────────────────────────────────
function VistaUtenti() {
  const team = useTeam();
  const [crea, setCrea] = useState(false);

  return (
    <section className="space-y-2">
      <div className="flex items-center justify-between gap-2">
        <p className="text-xs text-slate-500">
          Ogni utente appartiene a un <strong>gruppo</strong> (che decide cosa
          vede nel CRM) e può avere una o più{" "}
          <strong>specializzazioni</strong> (che decidono quali lavori gli
          arrivano).
        </p>
        <button
          type="button"
          onClick={() => setCrea((v) => !v)}
          className="inline-flex shrink-0 items-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-2 text-sm font-medium text-white hover:bg-emerald-700"
        >
          {crea ? <X className="h-4 w-4" /> : <UserPlus className="h-4 w-4" />}
          {crea ? "Chiudi" : "Nuovo utente"}
        </button>
      </div>

      {crea && <FormUtente onDone={() => setCrea(false)} />}

      {team.length === 0 ? (
        <div className="rounded-xl border border-dashed border-slate-200 px-4 py-8 text-center text-sm text-slate-400">
          Nessun utente. Creane uno con «Nuovo utente».
        </div>
      ) : (
        <ul className="space-y-2">
          {team.map((p) => (
            <RigaUtente key={p.id} p={p} team={team} />
          ))}
        </ul>
      )}
    </section>
  );
}

// ── ANAGRAFICA GRUPPI ───────────────────────────────────────────────────
function VistaGruppi() {
  const team = useTeam();
  const gruppi = useGruppi();
  const [crea, setCrea] = useState(false);

  return (
    <section className="space-y-2">
      <div className="flex items-center justify-between gap-2">
        <p className="text-xs text-slate-500">
          Il gruppo dice <strong>cosa si vede nel CRM</strong> e si può
          scegliere nel campo <strong>Manda notifica a</strong>:
          l&apos;informazione arriva a tutti i suoi membri.
        </p>
        <button
          type="button"
          onClick={() => setCrea((v) => !v)}
          className="inline-flex shrink-0 items-center gap-1.5 rounded-lg bg-slate-900 px-3 py-2 text-sm font-medium text-white hover:bg-slate-800"
        >
          {crea ? <X className="h-4 w-4" /> : <Plus className="h-4 w-4" />}
          {crea ? "Chiudi" : "Nuovo gruppo"}
        </button>
      </div>

      {crea && <FormGruppo team={team} onDone={() => setCrea(false)} />}

      {gruppi.length === 0 ? (
        <div className="rounded-xl border border-dashed border-slate-200 px-4 py-8 text-center text-sm text-slate-400">
          Nessun gruppo. Creane uno: sarà un accesso al CRM.
        </div>
      ) : (
        <ul className="space-y-2">
          {gruppiPrincipali(gruppi).map((g) => (
            <RigaGruppo key={g.id} g={g} gruppi={gruppi} team={team} />
          ))}
        </ul>
      )}
    </section>
  );
}

// ── ANAGRAFICA SPECIALIZZAZIONI ─────────────────────────────────────────
function VistaSpecializzazioni() {
  const specializzazioni = useSpecializzazioni();
  const team = useTeam();
  const [nuova, setNuova] = useState("");

  const aggiungi = (e: React.FormEvent) => {
    e.preventDefault();
    if (addSpecializzazione(nuova)) setNuova("");
  };

  return (
    <section className="space-y-2">
      <p className="text-xs text-slate-500">
        Le competenze con cui si smista il lavoro: si assegnano agli utenti e
        si richiedono sui prodotti/servizi. Chi ha quella specializzazione
        vedrà i progetti che la richiedono.
      </p>

      <ul className="space-y-1.5">
        {specializzazioni.map((s) => {
          const quanti = team.filter((x) =>
            (x.capabilities ?? []).includes(s.id),
          ).length;
          return (
            <li key={s.id}>
              <RigaSpecializzazione s={s} quanti={quanti} />
            </li>
          );
        })}
      </ul>

      <form onSubmit={aggiungi} className="flex gap-2">
        <input
          value={nuova}
          onChange={(e) => setNuova(e.target.value)}
          placeholder="Nuova specializzazione (es. Fotografia)"
          className="input flex-1 text-sm"
        />
        <button
          type="submit"
          className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3 py-2 text-sm font-medium text-white hover:bg-slate-800"
        >
          <Plus className="h-4 w-4" /> Aggiungi
        </button>
      </form>
    </section>
  );
}

// ── Riga di un gruppo, con i suoi SOTTO-GRUPPI annidati ─────────────────
function RigaGruppo({
  g,
  gruppi,
  team,
}: {
  g: Gruppo;
  gruppi: Gruppo[];
  team: Persona[];
}) {
  const totale = membriTotali(gruppi, g.id).length;

  // Nome, tipo e sezioni si scrivono in bozza: valgono dopo il Salva.
  const daGruppo = () => ({
    nome: g.nome,
    livello: livelloDiGruppo(g),
    sezioni: sezioniDiGruppo(g),
  });
  const [bozza, setBozza] = useState(daGruppo);
  const cambiato = JSON.stringify(bozza) !== JSON.stringify(daGruppo());

  return (
    <li>
      <div
        className="rounded-xl border border-slate-200 bg-white p-3"
      >
        <div className="flex items-center justify-between gap-2">
          <div className="flex min-w-0 flex-1 items-center gap-2">
            <input
              value={bozza.nome}
              onChange={(e) => setBozza({ ...bozza, nome: e.target.value })}
              className="min-w-0 flex-1 rounded-md border border-slate-200 px-2 py-1 text-sm font-medium text-slate-900"
            />
            <span className="shrink-0 rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-medium text-slate-500">
              {totale} person{totale === 1 ? "a" : "e"}
            </span>
          </div>
          <button
            type="button"
            onClick={() => removeGruppo(g.id)}
            aria-label="Elimina gruppo"
            title="Elimina gruppo"
            className="grid h-8 w-8 shrink-0 place-items-center rounded-lg text-slate-400 hover:bg-red-50 hover:text-red-600"
          >
            <Trash2 className="h-4 w-4" />
          </button>
        </div>

        {/* Membri di questo gruppo (si salvano subito) */}
        {team.length === 0 ? (
          <p className="mt-2 text-xs text-amber-600">
            Nessun utente ancora: creane uno nella scheda Utenti.
          </p>
        ) : (
          <div className="mt-2 flex flex-wrap gap-1.5">
            {team.map((p) => {
              const dentro = g.membri.includes(p.id);
              return (
                <button
                  key={p.id}
                  type="button"
                  onClick={() =>
                    impostaMembri(
                      g.id,
                      dentro
                        ? g.membri.filter((m) => m !== p.id)
                        : [...g.membri, p.id],
                    )
                  }
                  className={cn(
                    "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-medium",
                    dentro
                      ? "border-slate-900 bg-slate-900 text-white"
                      : "border-slate-200 bg-white text-slate-500",
                  )}
                >
                  <span
                    className="h-2 w-2 rounded-full"
                    style={{ backgroundColor: colorePersona(p) }}
                  />
                  {p.nome}
                </button>
              );
            })}
          </div>
        )}

        {/* ACCESSO AL CRM */}
        {(
          <div className="mt-3 rounded-lg border border-indigo-200 bg-indigo-50/50 p-2.5">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs font-semibold text-indigo-900">
                Accesso al CRM
              </span>
              <label className="inline-flex items-center gap-1.5 text-xs text-slate-600">
                Tipo di utente
                <select
                  value={bozza.livello}
                  onChange={(e) =>
                    setBozza({ ...bozza, livello: e.target.value as Role })
                  }
                  className="rounded-md border border-slate-200 bg-white px-2 py-1 text-xs"
                >
                  {ROLES.map((r) => (
                    <option key={r} value={r}>
                      {ROLE_LABELS[r]}
                    </option>
                  ))}
                </select>
              </label>
              <span className="text-[11px] text-slate-500">
                decide i permessi speciali: prezzi, fornitori, Super Admin
              </span>
            </div>
            <span className="mt-2 block text-[11px] font-medium uppercase tracking-wide text-slate-400">
              Cosa vede nel CRM
            </span>
            <div className="mt-1 flex flex-wrap gap-1.5">
              {SEZIONI.map(({ key, nav }) => {
                const on = bozza.sezioni.includes(key);
                return (
                  <button
                    key={key}
                    type="button"
                    onClick={() =>
                      setBozza({
                        ...bozza,
                        sezioni: on
                          ? bozza.sezioni.filter((x) => x !== key)
                          : [...bozza.sezioni, key],
                      })
                    }
                    className={cn(
                      "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-medium",
                      on
                        ? "border-slate-900 bg-slate-900 text-white"
                        : "border-slate-200 bg-white text-slate-500",
                    )}
                  >
                    <nav.icon className="h-3.5 w-3.5" />
                    {nav.label}
                  </button>
                );
              })}
            </div>
            <BarraSalva
              cambiato={cambiato}
              onSalva={() =>
                updateGruppo(g.id, {
                  nome: bozza.nome.trim() || g.nome,
                  livello: bozza.livello,
                  sezioni: bozza.sezioni,
                })
              }
              onAnnulla={() => setBozza(daGruppo())}
            />
          </div>
        )}

      </div>

    </li>
  );
}

// ── AREE OPERATIVE ──────────────────────────────────────────────────────
// L'anagrafica delle aree di Scalaweb (Privacy, Siti Web, Grafica…): i
// nomi non sono definitivi, per questo si governano qui — rinominare
// un'area non tocca nessun contatto (l'aggancio è per codice). Dai
// Contatti e dalle Newsletter si sceglie soltanto.
function PannelloAree() {
  const aree = useAreeOperative();
  const persone = usePersone();
  const [nuova, setNuova] = useState("");
  // conferma di eliminazione IN PAGINA (regola di casa: niente finestrelle
  // del browser): primo click arma, secondo click elimina
  const [confermaId, setConfermaId] = useState<string | null>(null);

  const contatti = (id: string) =>
    persone.filter((p) => (p.areeOperative ?? []).includes(id)).length;

  const aggiungi = () => {
    addAreaOperativa(nuova);
    setNuova("");
  };

  return (
    <div className="max-w-2xl space-y-3">
      <p className="flex items-center gap-1.5 text-sm font-semibold text-slate-800">
        <Tags className="h-4 w-4" /> Le aree operative di Scalaweb
      </p>
      <p className="text-xs text-slate-500">
        Privacy, Siti Web, Grafica, Business Intelligence… I contatti si
        associano alle aree dalla loro scheda, e le newsletter si possono
        mandare «a tutti quelli di un&apos;area». Rinominare qui non tocca i
        contatti: l&apos;aggancio è per codice, non per nome.
      </p>

      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
        {aree.length === 0 && (
          <p className="px-3 py-4 text-sm text-slate-400">
            Nessuna area ancora: crea la prima qui sotto.
          </p>
        )}
        <ul className="divide-y divide-slate-100">
          {aree.map((a) => (
            <li key={a.id} className="flex items-center gap-2 px-3 py-1.5">
              <input
                defaultValue={a.nome}
                onBlur={(e) => {
                  if (
                    e.target.value.trim() &&
                    e.target.value.trim() !== a.nome
                  )
                    rinominaAreaOperativa(a.id, e.target.value);
                }}
                aria-label={`Nome dell'area ${a.nome}`}
                className="input max-w-xs py-1 text-sm"
              />
              <span className="min-w-0 flex-1 truncate text-xs text-slate-400">
                {contatti(a.id) === 1
                  ? "1 contatto associato"
                  : `${contatti(a.id)} contatti associati`}
              </span>
              {confermaId === a.id ? (
                <button
                  type="button"
                  onClick={() => {
                    removeAreaOperativa(a.id);
                    setConfermaId(null);
                  }}
                  className="rounded-lg bg-red-600 px-2.5 py-1 text-xs font-semibold text-white hover:bg-red-700"
                >
                  Confermi? I contatti perdono solo l&apos;etichetta
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => setConfermaId(a.id)}
                  title="Elimina l'area"
                  aria-label={`Elimina l'area ${a.nome}`}
                  className="rounded p-1 text-slate-400 hover:bg-red-50 hover:text-red-600"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              )}
            </li>
          ))}
        </ul>
        <div className="flex items-center gap-2 border-t border-slate-100 bg-slate-50/60 px-3 py-2">
          <input
            value={nuova}
            onChange={(e) => setNuova(e.target.value)}
            onKeyDown={(e) => {
              if (e.key !== "Enter") return;
              e.preventDefault();
              aggiungi();
            }}
            placeholder="Nuova area: es. Privacy, Siti Web…"
            className="input max-w-xs py-1 text-sm"
          />
          <button
            type="button"
            onClick={aggiungi}
            disabled={!nuova.trim()}
            className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-medium text-white hover:bg-slate-800 disabled:opacity-40"
          >
            <Plus className="h-3.5 w-3.5" /> Aggiungi
          </button>
        </div>
      </div>
    </div>
  );
}

// ── ANAGRAFICHE A ELENCO SEMPLICE ───────────────────────────────────────
// Gli ARGOMENTI del piano editoriale (29/09/2026) e i MOTIVI delle duplica
// (01/10/2026): elenchi di voci che si governano qui e altrove si
// scelgono soltanto. Stesso pannello per tutti e due.
function PannelloVoci({
  titolo,
  spiegazione,
  voci,
  aggiungi,
  rinomina,
  togli,
  uso,
  esempio,
  confermaTesto,
}: {
  titolo: string;
  spiegazione: string;
  voci: { id: string; nome: string }[];
  aggiungi: (nome: string) => void;
  rinomina: (id: string, nome: string) => void;
  togli: (id: string) => void;
  /** quante volte è usata la voce, già scritto per esteso */
  uso: (nome: string) => string;
  esempio: string;
  confermaTesto: string;
}) {
  const [nuovo, setNuovo] = useState("");
  // conferma di eliminazione IN PAGINA (regola di casa: niente finestrelle
  // del browser): primo click arma, secondo click elimina
  const [confermaId, setConfermaId] = useState<string | null>(null);

  const invia = () => {
    aggiungi(nuovo);
    setNuovo("");
  };

  return (
    <div className="max-w-2xl space-y-3">
      <p className="flex items-center gap-1.5 text-sm font-semibold text-slate-800">
        <Tags className="h-4 w-4" /> {titolo}
      </p>
      <p className="text-xs text-slate-500">{spiegazione}</p>

      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
        {voci.length === 0 && (
          <p className="px-3 py-4 text-sm text-slate-400">
            Nessuna voce ancora: crea la prima qui sotto.
          </p>
        )}
        <ul className="divide-y divide-slate-100">
          {voci.map((a) => (
            <li key={a.id} className="flex items-center gap-2 px-3 py-1.5">
              <input
                defaultValue={a.nome}
                onBlur={(e) => {
                  if (
                    e.target.value.trim() &&
                    e.target.value.trim() !== a.nome
                  )
                    rinomina(a.id, e.target.value);
                }}
                aria-label={`Nome della voce ${a.nome}`}
                className="input max-w-sm py-1 text-sm"
              />
              <span className="min-w-0 flex-1 truncate text-xs text-slate-400">
                {uso(a.nome)}
              </span>
              {confermaId === a.id ? (
                <button
                  type="button"
                  onClick={() => {
                    togli(a.id);
                    setConfermaId(null);
                  }}
                  className="rounded-lg bg-red-600 px-2.5 py-1 text-xs font-semibold text-white hover:bg-red-700"
                >
                  {confermaTesto}
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => setConfermaId(a.id)}
                  title="Elimina la voce"
                  aria-label={`Elimina la voce ${a.nome}`}
                  className="rounded p-1 text-slate-400 hover:bg-red-50 hover:text-red-600"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              )}
            </li>
          ))}
        </ul>
        <div className="flex items-center gap-2 border-t border-slate-100 bg-slate-50/60 px-3 py-2">
          <input
            value={nuovo}
            onChange={(e) => setNuovo(e.target.value)}
            onKeyDown={(e) => {
              if (e.key !== "Enter") return;
              e.preventDefault();
              invia();
            }}
            placeholder={esempio}
            className="input max-w-sm py-1 text-sm"
          />
          <button
            type="button"
            onClick={invia}
            disabled={!nuovo.trim()}
            className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-medium text-white hover:bg-slate-800 disabled:opacity-40"
          >
            <Plus className="h-3.5 w-3.5" /> Aggiungi
          </button>
        </div>
      </div>
    </div>
  );
}

const volte = (n: number, una: string, tante: string) =>
  n === 1 ? una : tante.replace("#", String(n));

// GLI ARGOMENTI DEL PIANO PER CLIENTE (12/10/2026, richiesta dell'utente):
// «gli operativi non devono ritrovarsi tutto l'elenco ma solo gli argomenti
// di quel cliente». Ogni argomento si lega a UNO O PIÙ clienti; i filtri in
// alto mostrano quelli di un cliente, o quelli ancora senza cliente.
function PannelloArgomenti() {
  const argomenti = useArgomentiPiano();
  const piani = usePiani();
  const aziende = useContatti();
  // "" = tutti, "__nessuno" = senza cliente, altrimenti l'id del cliente
  const [filtro, setFiltro] = useState("");
  const [nuovo, setNuovo] = useState("");
  const [confermaId, setConfermaId] = useState<string | null>(null);
  const nomeAzienda = (id: string) => {
    const a = aziende.find((x) => x.id === id);
    return a ? a.azienda || a.nome : "Azienda non più presente";
  };
  const clientiDi = (a: { aziendeIds?: string[] }) => a.aziendeIds ?? [];
  const opzioniAziende = aziende
    .map((a) => ({ id: a.id, label: a.azienda || a.nome }))
    .sort((x, y) => x.label.localeCompare(y.label, "it"));
  // i clienti che hanno già argomenti, con quanti
  const perCliente = new Map<string, number>();
  for (const a of argomenti)
    for (const id of clientiDi(a)) perCliente.set(id, (perCliente.get(id) ?? 0) + 1);
  const senzaCliente = argomenti.filter((a) => clientiDi(a).length === 0).length;
  const voci = argomenti.filter((a) =>
    filtro === ""
      ? true
      : filtro === "__nessuno"
        ? clientiDi(a).length === 0
        : clientiDi(a).includes(filtro),
  );
  const clienteFiltro = filtro && filtro !== "__nessuno" ? filtro : "";
  const uso = (nome: string) =>
    volte(
      piani.reduce(
        (n, p) => n + p.righe.filter((r) => r.argomento === nome).length,
        0,
      ),
      "usato in 1 riga",
      "usato in # righe",
    );
  const invia = () => {
    addArgomentoPiano(nuovo, clienteFiltro ? [clienteFiltro] : []);
    setNuovo("");
  };
  const chip = (id: string, etichetta: string, n: number) => (
    <button
      key={id || "tutti"}
      type="button"
      onClick={() => {
        setFiltro(id);
        setConfermaId(null);
      }}
      className={cn(
        "rounded-full border px-2.5 py-0.5 text-xs font-medium",
        filtro === id
          ? "border-slate-900 bg-slate-900 text-white"
          : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50",
      )}
    >
      {etichetta} <span className="opacity-60">{n}</span>
    </button>
  );

  return (
    <div className="max-w-4xl space-y-3">
      <p className="flex items-center gap-1.5 text-sm font-semibold text-slate-800">
        <Tags className="h-4 w-4" /> Gli argomenti del piano editoriale
      </p>
      <p className="text-xs text-slate-500">
        Sono le voci della tendina «Argomento» nelle righe dei piani mensili.
        Lega ogni argomento ai clienti che lo usano (uno o più): nel piano di
        un cliente compariranno solo i suoi. Rinominare o eliminare una voce
        non cambia le righe già scritte.
      </p>

      <div className="space-y-2 rounded-xl border border-slate-200 bg-white p-3">
        <div className="grid gap-1 sm:grid-cols-[7rem_minmax(0,22rem)] sm:items-center">
          <span className="text-xs font-medium text-slate-500">
            Mostra il cliente
          </span>
          <ComboRicerca
            ariaLabel="Mostra gli argomenti del cliente"
            className="[&_button]:py-1.5 [&_input]:py-1.5"
            valore={clienteFiltro}
            opzioni={opzioniAziende}
            onChange={(id) => {
              setFiltro(id);
              setConfermaId(null);
            }}
            etichettaVuoto="— tutti gli argomenti —"
            placeholder="Scrivi il nome del cliente…"
          />
        </div>
        <div className="flex flex-wrap gap-1.5">
          {chip("", "Tutti", argomenti.length)}
          {senzaCliente > 0 && chip("__nessuno", "Senza cliente", senzaCliente)}
          {[...perCliente.entries()]
            .map(([id, n]) => ({ id, n, nome: nomeAzienda(id) }))
            .sort((x, y) => x.nome.localeCompare(y.nome, "it"))
            .map((c) => chip(c.id, c.nome, c.n))}
        </div>
      </div>

      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
        <p className="border-b border-slate-100 bg-slate-50/60 px-3 py-1.5 text-xs font-semibold text-slate-600">
          {filtro === ""
            ? "Tutti gli argomenti"
            : filtro === "__nessuno"
              ? "Argomenti senza cliente: legali ai clienti che li usano, oppure eliminali"
              : `Argomenti di ${nomeAzienda(filtro)}`}
        </p>
        {voci.length === 0 && (
          <p className="px-3 py-4 text-sm text-slate-400">
            {clienteFiltro
              ? "Nessun argomento per questo cliente: crealo qui sotto, oppure aggiungi il cliente a un argomento che c'è già (dalla vista «Tutti»)."
              : "Nessun argomento ancora: crea il primo qui sotto."}
          </p>
        )}
        <ul className="divide-y divide-slate-100">
          {voci.map((a) => (
            <li key={a.id} className="flex flex-wrap items-center gap-2 px-3 py-1.5">
              <div className="w-48 shrink-0">
              <input
                defaultValue={a.nome}
                onBlur={(e) => {
                  if (
                    e.target.value.trim() &&
                    e.target.value.trim() !== a.nome
                  )
                    rinominaArgomentoPiano(a.id, e.target.value);
                }}
                aria-label={`Nome della voce ${a.nome}`}
                className="input py-1 text-sm"
              />
              </div>
              <span className="w-24 shrink-0 text-xs text-slate-400">
                {uso(a.nome)}
              </span>
              {/* I CLIENTI dell'argomento: uno o più, ognuno si toglie con la x */}
              <div className="flex min-w-0 flex-1 flex-wrap items-center gap-1">
                {clientiDi(a).length === 0 && (
                  <span className="text-xs font-medium text-amber-700">
                    nessun cliente
                  </span>
                )}
                {clientiDi(a).map((id) => (
                  <span
                    key={id}
                    className="inline-flex items-center gap-1 rounded-full bg-indigo-50 py-0.5 pl-2 pr-1 text-xs text-indigo-800"
                  >
                    {nomeAzienda(id)}
                    <button
                      type="button"
                      onClick={() =>
                        clientiArgomentoPiano(
                          a.id,
                          clientiDi(a).filter((x) => x !== id),
                        )
                      }
                      title="Togli questo cliente"
                      aria-label={`Togli ${nomeAzienda(id)} da ${a.nome}`}
                      className="rounded-full p-0.5 hover:bg-indigo-100"
                    >
                      <X className="h-3 w-3" />
                    </button>
                  </span>
                ))}
                <div className="w-40">
                  <ComboRicerca
                    ariaLabel={`Aggiungi un cliente a ${a.nome}`}
                    className="text-xs [&_button]:py-0.5 [&_input]:py-0.5"
                    valore=""
                    opzioni={opzioniAziende.filter(
                      (o) => !clientiDi(a).includes(o.id),
                    )}
                    onChange={(id) => {
                      if (id) clientiArgomentoPiano(a.id, [...clientiDi(a), id]);
                    }}
                    etichettaVuoto="+ cliente"
                    placeholder="Cliente…"
                  />
                </div>
              </div>
              {confermaId === a.id ? (
                <button
                  type="button"
                  onClick={() => {
                    removeArgomentoPiano(a.id);
                    setConfermaId(null);
                  }}
                  className="rounded-lg bg-red-600 px-2.5 py-1 text-xs font-semibold text-white hover:bg-red-700"
                >
                  Confermi? Le righe già scritte restano
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => setConfermaId(a.id)}
                  title="Elimina la voce"
                  aria-label={`Elimina la voce ${a.nome}`}
                  className="rounded p-1 text-slate-400 hover:bg-red-50 hover:text-red-600"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              )}
            </li>
          ))}
        </ul>
        <div className="flex items-center gap-2 border-t border-slate-100 bg-slate-50/60 px-3 py-2">
          <input
            value={nuovo}
            onChange={(e) => setNuovo(e.target.value)}
            onKeyDown={(e) => {
              if (e.key !== "Enter") return;
              e.preventDefault();
              invia();
            }}
            placeholder={
              clienteFiltro
                ? `Nuovo argomento di ${nomeAzienda(clienteFiltro)}…`
                : "Nuovo argomento: es. Dietro le quinte…"
            }
            className="input max-w-sm py-1 text-sm"
          />
          <button
            type="button"
            onClick={invia}
            disabled={!nuovo.trim()}
            className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-medium text-white hover:bg-slate-800 disabled:opacity-40"
          >
            <Plus className="h-3.5 w-3.5" /> Aggiungi
          </button>
        </div>
      </div>
    </div>
  );
}

// I MOTIVI DELLE DUPLICHE (01/10/2026): la tendina «Motivo» del modulo
// «Duplica» del calendario. Il conteggio legge le copie già fatte.
function PannelloMotivi() {
  const motivi = useMotiviDuplica();
  const lavori = useLavori();
  const copie = lavori.flatMap((l) =>
    (l.sezioni ?? []).flatMap((s) => s.step.filter((x) => x.motivoTipo)),
  );
  return (
    <PannelloVoci
      titolo="I motivi delle duplica"
      spiegazione="Quando uno step in calendario si duplica (per esempio perché il cliente chiede una modifica a un contenuto già approvato), il motivo si sceglie da questo elenco, più una nota libera. Servono a contare le rilavorazioni nei report. Rinominare o eliminare una voce non cambia le copie già fatte."
      voci={motivi}
      aggiungi={addMotivoDuplica}
      rinomina={rinominaMotivoDuplica}
      togli={removeMotivoDuplica}
      uso={(nome) =>
        volte(
          copie.filter((x) => x.motivoTipo === nome).length,
          "scelto 1 volta",
          "scelto # volte",
        )
      }
      esempio="Nuovo motivo: es. Richiesta dell'agenzia…"
      confermaTesto="Confermi? Le copie già fatte restano"
    />
  );
}
