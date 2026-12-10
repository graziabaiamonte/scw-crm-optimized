"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { Users, MoreHorizontal, X as XIcon, RefreshCw, CalendarClock, CalendarRange, Gauge, SquareKanban } from "lucide-react";
import { cn } from "@/lib/utils";
import { useRole } from "@/components/role-context";
import { AlertCenter } from "@/components/alert-center";
import { GlobalSearch } from "@/components/global-search";
import { ContattoAlVolo } from "@/components/contatto-al-volo";
import { PannelloRelazioni } from "@/components/pannello-relazioni";
import { AvvisiScadenzaContratti } from "@/components/avvisi-scadenza-contratti";
import { MotoreScadenziario } from "@/components/motore-scadenziario";
import { MotoreOrdini } from "@/components/motore-ordini";
import { AvvisoAttesaCliente } from "@/components/avviso-attesa-cliente";
import { AvvisoDecisioni } from "@/components/coda-decisioni";
import { MotoreRinnovi } from "@/components/motore-rinnovi";
import { AvvisiScadenzaProgetti } from "@/components/avvisi-scadenza-progetti";
import { DomandaOre } from "@/components/domanda-ore";
import { SpiaTimer } from "@/components/timer-step";
import { STEFANO_ID } from "@/lib/scadenziario";
import {
  useTeam,
  useChiSei,
  setChiSei,
  colorePersona,
} from "@/lib/team-store";
import {
  verificaStorage,
  onStorageBloccato,
  comprimiCopieVecchie,
  percentualeOccupata,
} from "@/lib/storage-sicuro";
import { useProfiloVero } from "@/lib/accesso-store";
import { PulsanteEsci } from "@/components/pulsante-esci";
import { useSincronizzazione } from "@/lib/sincronizzazione";
import { ControlloCollegamentiGiornaliero } from "@/components/salute-collegamenti";
import {
  useGruppi,
  livelloDiPersona,
  gruppoPrincipaleDiPersona,
} from "@/lib/gruppi-store";
import { useSezioniPermesse } from "@/components/sezioni-permesse";
import {
  navFor,
  navDaSezioni,
  sezioneDaPercorso,
  SEZIONE_LABELS,
  CALENDARIO,
  ROLE_LABELS,
  CAPABILITY_LABELS,
  type Capability,
  type Role,
} from "@/lib/roles";

// Le voci fisse della barra in basso sul telefono (task D4), in ordine.
const VOCI_TELEFONO = ["/", "/bacheca", "/calendario", "/assistenza"];

/** Le 4 voci della barra del telefono: quelle fisse che il menu contiene,
 *  completate con le prime voci rimaste del menu. */
function vociDelTelefono<T extends { href: string }>(nav: T[]): T[] {
  const fisse = VOCI_TELEFONO.map((h) => nav.find((n) => n.href === h)).filter(
    (n): n is T => n != null,
  );
  const altre = nav.filter((n) => !fisse.includes(n));
  return [...fisse, ...altre].slice(0, 4);
}

function isActive(pathname: string, href: string) {
  return href === "/" ? pathname === "/" : pathname.startsWith(href);
}

// Versione visibile in fondo al menu: serve a capire al volo se il browser
// sta usando l'ultima versione dell'app o una vecchia copia in cache.
export const VERSIONE_APP = "20/08/2026 · 13";

// Navigazione a prova di app rimasta aperta: se il tap non cambia pagina
// entro mezzo secondo (succede quando i file dell'app sono stati aggiornati
// sul server mentre il telefono aveva la pagina aperta), si forza il
// caricamento vero della pagina.
function useTapSicuro() {
  const router = useRouter();
  const pathname = usePathname();
  const attesa = useRef<{ href: string; da: string } | null>(null);

  useEffect(() => {
    // Se la pagina è cambiata (là dove volevi o altrove, perché nel frattempo
    // hai toccato altro), il salvagente non serve più: annullarlo evita di
    // essere riportati indietro a sorpresa.
    if (attesa.current && pathname !== attesa.current.da) {
      attesa.current = null;
    }
  }, [pathname]);

  return (href: string) => (e: React.MouseEvent) => {
    // Lasciamo fare a Next; se non succede nulla, ricarichiamo a mano.
    if (e.metaKey || e.ctrlKey || e.shiftKey) return;
    attesa.current = { href, da: pathname };
    router.prefetch?.(href);
    window.setTimeout(() => {
      if (attesa.current?.href === href && window.location.pathname !== href) {
        window.location.href = href;
      }
    }, 700);
  };
}

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  // serve alla striscia rossa qui sotto: se il database non risponde, chi
  // lavora deve saperlo prima di continuare a scrivere
  const sincronizzazione = useSincronizzazione();
  const { role, capabilities, impostaDaPersona } = useRole();
  // Il menu arriva dai GRUPPI della persona (Super Admin → Utenti e Gruppi).
  // Chi non è in nessun gruppo vede il menu predefinito del suo tipo.
  const gruppi = useGruppi();
  const chiSeiOra = useChiSei();
  // Il passepartout della Proprietà apre tutto, senza guardare il gruppo.
  // (09/12/2026, task B8: il calcolo sta in sezioni-permesse.ts, perché
  // serve anche alla scheda cliente)
  const { tuttoAperto, sezioni, permesse: sezioniPermesse } =
    useSezioniPermesse();
  const navDelGruppo =
    sezioni.length > 0 ? navDaSezioni(sezioni) : navFor(role, capabilities);
  // LA BACHECA (09/12/2026, piano «stile Jira», task A8): per tutti, subito
  // dopo la Dashboard, con lo stesso meccanismo delle Scadenze qui sotto e
  // NON tra le sezioni dei gruppi (andrebbe accesa a mano gruppo per gruppo
  // in Super Admin). Non apre niente di nuovo: mostra solo quello che
  // ognuno vede già in Sveglia, Calendario e Comunicazioni, e la pagina non
  // è mai bloccata (`sezioneDaPercorso("/bacheca")` dà null).
  const BACHECA = { href: "/bacheca", label: "Bacheca", icon: SquareKanban };
  // IL CALENDARIO NEL MENU (10/12/2026, task D1): resta l'icona in alto a
  // destra, ma chi cercava «dove si apre il calendario» non la trovava.
  // Subito dopo la Bacheca, per chi ha la sezione (cioè quasi tutti: il
  // calendario è nelle sezioni di partenza di ogni tipo di gruppo).
  const conCalendario = sezioniPermesse.includes("calendario")
    ? [BACHECA, CALENDARIO]
    : [BACHECA];
  const dopoDashboard = navDelGruppo.findIndex((n) => n.href === "/") + 1;
  const navGruppo = [
    ...navDelGruppo.slice(0, dopoDashboard),
    ...conCalendario,
    ...navDelGruppo.slice(dopoDashboard),
  ];
  // LE SCADENZE (24/10/2026, fase 5): per tutti — la pagina mostra a ognuno
  // le sue (contratti ed economiche alla Proprietà, tecniche anche agli
  // operativi). LO SCADENZIARIO (10/10/2026) è di Stefano, solo per lui.
  const conScadenze = [
    ...navGruppo,
    { href: "/scadenze", label: "Scadenze", icon: CalendarRange },
    // LA CONTROL ROOM (25/10/2026, fase 6): una pagina sola, solo la Proprietà
    ...(role === "admin" ? [{ href: "/control-room", label: "Control Room", icon: Gauge }] : []),
  ];
  const nav =
    chiSeiOra?.id === STEFANO_ID
      ? [
          ...conScadenze,
          { href: "/scadenziario", label: "Scadenziario", icon: CalendarClock },
        ]
      : conScadenze;
  // PERMESSO DI ENTRARE: nascondere la voce dal menu non basta, perché ai
  // record si arriva anche dai link delle notifiche. Qui la pagina viene
  // sostituita da un avviso, così la notifica resta leggibile ma il contenuto
  // no e l'amministratore può decidere se cambiare il gruppo alla persona.
  const sezioneCorrente = sezioneDaPercorso(pathname);
  const senzaPermesso =
    sezioneCorrente != null && !sezioniPermesse.includes(sezioneCorrente);
  const tapSicuro = useTapSicuro();
  const [altro, setAltro] = useState(false);
  const [salvataggioKo, setSalvataggioKo] = useState(false);

  // Il browser permette di salvare i dati? Se no, l'utente deve saperlo:
  // senza questo controllo i pulsanti "Salva" sembrano non funzionare.
  // (la verifica esce dal giro sincrono del disegno: prima la pagina)
  // 🔔 IL CAMPANELLO DELLA MEMORIA (26/11/2026): il 26/11 la memoria del
  // browser per il CRM si è riempita senza preavviso. Ora si guarda quanto
  // è piena all'avvio e ogni 15 minuti: dal 70% esce una fascia gialla,
  // molto prima che il browser smetta di salvare.
  const [memoriaPiena, setMemoriaPiena] = useState(0);
  useEffect(() => {
    const t = setTimeout(() => {
      // le copie scritte in chiaro prima dell'aggiornamento si comprimono
      // subito: è questo che libera lo spazio a chi aveva la fascia rossa
      comprimiCopieVecchie();
      if (!verificaStorage()) setSalvataggioKo(true);
      setMemoriaPiena(percentualeOccupata());
    }, 0);
    const ogni = setInterval(() => setMemoriaPiena(percentualeOccupata()), 15 * 60 * 1000);
    const stacca = onStorageBloccato(() => setSalvataggioKo(true));
    return () => {
      clearTimeout(t);
      clearInterval(ogni);
      stacca();
    };
  }, []);

  // Su mobile la barra mostra 4 voci + "Altro" con TUTTE le restanti.
  // (10/12/2026, task D4) Le 4 voci sono fisse — Dashboard · Bacheca ·
  // Calendario · Comunicazioni — invece delle prime 4 del menu, che
  // cambiavano da gruppo a gruppo (a un venditore toccavano Contatti e
  // Aziende, a un operativo Report). Se il gruppo non ha una di queste
  // voci, il posto lo prende la prima voce libera del menu.
  const principali = vociDelTelefono(nav);
  const restanti = nav.filter((n) => !principali.includes(n));

  // Il menu si chiude SEMPRE quando si cambia pagina: se restasse aperto, il
  // suo velo coprirebbe lo schermo e i tasti sembrerebbero non funzionare.
  useEffect(() => {
    const t = setTimeout(() => setAltro(false), 0);
    return () => clearTimeout(t);
  }, [pathname]);

  // Se l'app resta aperta e i file cambiano sul server, il caricamento di un
  // pezzo dell'app fallisce e i tasti sembrano "morti": qui ricarichiamo.
  useEffect(() => {
    const rilevaRottura = (msg: string) => {
      if (
        /ChunkLoadError|Loading chunk|Failed to fetch dynamically imported|Importing a module script failed/i.test(
          msg,
        )
      ) {
        if (sessionStorage.getItem("crm-ricaricato") === "1") return;
        sessionStorage.setItem("crm-ricaricato", "1");
        window.location.reload();
      }
    };
    const onErr = (e: ErrorEvent) => rilevaRottura(e.message ?? "");
    const onRej = (e: PromiseRejectionEvent) =>
      rilevaRottura(String((e.reason as Error)?.message ?? e.reason ?? ""));
    window.addEventListener("error", onErr);
    window.addEventListener("unhandledrejection", onRej);
    // navigazione andata a buon fine → azzera la guardia
    sessionStorage.removeItem("crm-ricaricato");
    return () => {
      window.removeEventListener("error", onErr);
      window.removeEventListener("unhandledrejection", onRej);
    };
  }, []);

  const switcher = (
    <RoleSwitcher
      role={role}
      capabilities={capabilities}
      impostaDaPersona={impostaDaPersona}
    />
  );

  return (
    <div className="flex min-h-dvh flex-col md:flex-row">
      {/* Sidebar — solo desktop, scura stile vtenext */}
      {/* Stretta di proposito: il menù non deve rubare spazio alle maschere. */}
      <aside className="hidden md:flex md:w-48 md:flex-col md:bg-[#0d4f63]">
        <div className="flex h-14 items-center gap-2 px-3 text-sm font-semibold text-white">
          <span className="grid h-6 w-6 shrink-0 place-items-center rounded-md bg-white/15 text-xs text-white">
            S
          </span>
          CRM Scalaweb
        </div>
        <nav className="flex-1 space-y-0.5 px-2 py-2">
          {nav.map(({ href, label, icon: Icon }) => (
            <Link
              key={href}
              href={href}
              className={cn(
                "flex items-center gap-2 rounded-lg px-2.5 py-1.5 text-[13px] font-medium transition-colors",
                isActive(pathname, href)
                  ? "border-l-2 border-amber-400 bg-white/15 text-white"
                  : "text-cyan-100/70 hover:bg-white/10 hover:text-white",
              )}
            >
              <Icon className="h-4 w-4 shrink-0" />
              {label}
            </Link>
          ))}
        </nav>
        <div className="border-t border-white/10 [&_.text-slate-400]:text-cyan-100/50 [&_span.uppercase]:text-cyan-100/50">
          {switcher}
        </div>
      </aside>

      {/* Colonna principale */}
      <div className="flex flex-1 flex-col">
        {/* z-40: la testata fa da contesto di impilamento per le sue tendine
            (sveglia, campana…) — a z-10 le task del calendario (z-10/z-30 in
            trascinamento) ci passavano sopra. Le modali (z-50) vincono. */}
        <header className="sticky top-0 z-40 flex h-14 items-center gap-3 border-b border-slate-200 bg-white/90 px-4 backdrop-blur">
          <span className="font-semibold text-slate-800 md:hidden">
            CRM Scalaweb
          </span>
          <GlobalSearch />
          {/* NOVITÀ DAI COLLEGHI (24/08/2026): l'avvisino nella colonna di
              sinistra non lo notava nessuno e le modifiche degli altri
              «arrivavano dopo molto tempo». Qui sta sotto gli occhi; la
              ricarica resta UN CLICK — mai strappare la pagina di mano a
              chi sta scrivendo una bozza. */}
          <AvvisoNovita />
          {/* CONTATTO AL VOLO (09/09/2026): un nominativo segnato in dieci
              secondi da qualunque pagina, senza passare dall'anagrafica */}
          <ContattoAlVolo />
          {/* CALENDARIO: sta qui, tra le icone in alto a destra */}
          <Link
            href={CALENDARIO.href}
            onClick={tapSicuro(CALENDARIO.href)}
            aria-label="Calendario"
            title="Calendario"
            className={cn(
              "grid h-9 w-9 shrink-0 place-items-center rounded-lg",
              isActive(pathname, CALENDARIO.href)
                ? "bg-slate-900 text-white"
                : "text-slate-500 hover:bg-slate-100",
            )}
          >
            <CALENDARIO.icon className="h-5 w-5" />
          </Link>
          <SpiaTimer />
          <AlertCenter />

          {/* CHI STA USANDO IL CRM: sempre visibile in alto a destra */}
          {chiSeiOra && (
            <span className="flex shrink-0 items-center gap-2 border-l border-slate-200 pl-2 md:pl-3">
              <span
                className="grid h-8 w-8 place-items-center rounded-full text-xs font-semibold text-white"
                style={{ backgroundColor: colorePersona(chiSeiOra) }}
                title={chiSeiOra.nome}
              >
                {chiSeiOra.nome.slice(0, 2).toUpperCase()}
              </span>
              <span className="hidden leading-tight sm:block">
                <span className="block text-xs font-semibold text-slate-800">
                  {chiSeiOra.nome}
                </span>
                <span className="block text-[10px] text-slate-400">
                  {/* chi sta in più gruppi: si mostra quello che conta
                      (10/09/2026: a Simone diceva «Amministrazione») */}
                  {gruppoPrincipaleDiPersona(gruppi, chiSeiOra.id)?.nome ??
                    ROLE_LABELS[role]}
                  {tuttoAperto ? " · accesso totale" : ""}
                </span>
              </span>
            </span>
          )}
        </header>

        {/* Margini stretti e contenuto largo: le maschere devono usare tutto
            lo schermo (prima erano bloccate a 5xl e centrate, con due fasce
            vuote ai lati). */}
        <main className="flex-1 px-3 py-3 pb-24 md:px-4 md:pb-6">
          <div className="mx-auto w-full max-w-[1500px]">
            {salvataggioKo && (
              <div className="mb-4 rounded-xl border border-red-300 bg-red-50 p-3 text-sm text-red-800">
                <strong>Questo browser non permette di salvare i dati.</strong>
                <p className="mt-1 text-xs">
                  Niente di quello che scrivi verrà conservato. Di solito
                  succede in navigazione privata/anonima, oppure con i “dati dei
                  siti” bloccati nelle impostazioni del browser: consenti i dati
                  per questo indirizzo e ricarica la pagina.
                </p>
              </div>
            )}
            {!salvataggioKo && memoriaPiena >= 70 && (
              <div className="mb-4 rounded-xl border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900">
                <strong>
                  La memoria di questo browser per il CRM è al {memoriaPiena}%.
                </strong>
                <p className="mt-1 text-xs">
                  Per ora si salva tutto, ma va allargata prima che si riempia:
                  avvisa la Proprietà.
                </p>
              </div>
            )}
            {/* Selettore ruolo (anteprima) — in alto su mobile, sempre tappabile */}
            <div className="mb-4 rounded-xl border border-slate-200 bg-white p-3 md:hidden">
              {switcher}
            </div>
            {/* ⏳ CONTRATTI IN SCADENZA (08/10/2026): al venditore e alla
                Proprietà, in cima a ogni pagina — «molto visibili» */}
            <AvvisiScadenzaContratti />
            {/* 🩺 il controllo dei collegamenti di ogni giorno (Proprietà) */}
            <ControlloCollegamentiGiornaliero />
            {senzaPermesso ? (
              <div className="mx-auto max-w-lg rounded-xl border border-amber-200 bg-amber-50 p-6 text-center">
                <h1 className="text-lg font-semibold text-amber-900">
                  Non hai il permesso di aprire questa sezione
                </h1>
                <p className="mt-1 text-sm text-amber-800">
                  <strong>{SEZIONE_LABELS[sezioneCorrente!]}</strong> non è tra
                  le sezioni del tuo gruppo
                  {chiSeiOra ? ` (${chiSeiOra.nome})` : ""}. La notifica resta
                  nella tua campana, ma il contenuto no.
                </p>
                <p className="mt-3 text-xs text-amber-700">
                  Se ti serve, chiedi all&apos;amministratore di aggiungere
                  questa sezione al tuo gruppo (Super Admin › Utenti e Gruppi).
                </p>
              </div>
            ) : (
              children
            )}
          </div>
        </main>
      </div>

      {/* ⚠️ IL DATABASE NON RISPONDE — striscia in alto, impossibile da non
          vedere (08/09/2026). La spia in fondo al menù era troppo discreta:
          si e' lavorato mezza giornata senza accorgersi che le modifiche
          restavano nel browser. Il CRM riprova da solo, ma intanto chi
          lavora deve SAPERE che quello che scrive non sta uscendo di qui. */}
      {sincronizzazione.fase === "errore" && (
        <div className="fixed inset-x-0 top-0 z-[60] bg-red-600 px-4 py-1.5 text-center text-xs font-medium text-white shadow-lg">
          ⚠️ Le modifiche non stanno arrivando al database: per ora restano su
          questo computer
          {sincronizzazione.inAttesa > 0 &&
            ` (${sincronizzazione.inAttesa} in attesa)`}
          . Il CRM riprova da solo, e{" "}
          <b>ricaricare la pagina non le fa perdere</b>.
          {sincronizzazione.dettaglio && (
            <span className="ml-1 font-normal opacity-80">
              ({sincronizzazione.dettaglio})
            </span>
          )}
        </div>
      )}

      {/* lo scadenziario tiene allineati i compiti nei calendari (solo
          nel CRM di Stefano) */}
      <MotoreScadenziario />
      {/* 📦 i costi degli ordini ai fornitori seguono i preventivi accettati */}
      <MotoreOrdini />
      {/* ⏳ i progetti in attesa del cliente da 7 giorni (24/10/2026) */}
      <AvvisoAttesaCliente />
      {/* ✋ le decisioni nuove della coda, nella campana della Proprietà */}
      <AvvisoDecisioni />
      {/* 🔁 il lavoro di rinnovo delle voci annuali, quando è il momento */}
      <MotoreRinnovi />
      {/* gli avvisi delle scadenze dei progetti (06/11/2026) */}
      <AvvisiScadenzaProgetti />
      <DomandaOre />

      {/* RELAZIONI — colonna di destra: compare quando si sta guardando una
          scheda e mostra quante cose ci sono collegate, divise per tipo. */}
      <PannelloRelazioni />

      {/* Menu "Altro": tutte le voci che non stanno nella barra */}
      {altro && (
        <div className="fixed inset-0 z-40 md:hidden" onClick={() => setAltro(false)}>
          <div className="absolute inset-0 bg-black/30" />
          <div
            className="absolute inset-x-0 bottom-0 rounded-t-2xl border-t border-slate-200 bg-white pb-[calc(env(safe-area-inset-bottom)+4.5rem)]"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between px-4 py-3">
              <span className="text-sm font-semibold text-slate-800">
                Tutte le sezioni
              </span>
              <button
                type="button"
                onClick={() => setAltro(false)}
                aria-label="Chiudi"
                className="grid h-8 w-8 place-items-center rounded-lg text-slate-400"
              >
                <XIcon className="h-4 w-4" />
              </button>
            </div>
            <div className="grid grid-cols-3 gap-1 px-3 pb-3">
              {nav.map(({ href, label, icon: Icon }) => (
                <Link
                  key={href}
                  href={href}
                  onClick={(e) => {
                    setAltro(false);
                    tapSicuro(href)(e);
                  }}
                  className={cn(
                    "flex flex-col items-center gap-1 rounded-xl border px-2 py-3 text-[11px] font-medium",
                    isActive(pathname, href)
                      ? "border-slate-900 bg-slate-900 text-white"
                      : "border-slate-200 bg-white text-slate-600",
                  )}
                >
                  <Icon className="h-5 w-5" />
                  <span className="text-center leading-tight">{label}</span>
                </Link>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Tab bar — solo mobile: 4 voci + "Altro" (tutte le sezioni) */}
      <nav
        className="fixed inset-x-0 bottom-0 z-40 flex border-t border-slate-200 bg-white pb-[env(safe-area-inset-bottom)] md:hidden"
        style={{ touchAction: "manipulation" }}
      >
        {principali.map(({ href, label, icon: Icon }) => (
          <Link
            key={href}
            href={href}
            onClick={tapSicuro(href)}
            className={cn(
              "flex min-h-[3.25rem] flex-1 flex-col items-center justify-center gap-0.5 py-2 text-[11px] font-medium active:bg-slate-100",
              isActive(pathname, href) ? "text-slate-900" : "text-slate-400",
            )}
          >
            <Icon className="h-5 w-5" />
            <span className="max-w-full truncate px-0.5">{label}</span>
          </Link>
        ))}
        {restanti.length > 0 && (
          <button
            type="button"
            onClick={() => setAltro((v) => !v)}
            className={cn(
              "flex min-h-[3.25rem] flex-1 flex-col items-center justify-center gap-0.5 py-2 text-[11px] font-medium active:bg-slate-100",
              restanti.some((v) => isActive(pathname, v.href))
                ? "text-slate-900"
                : "text-slate-400",
            )}
          >
            <MoreHorizontal className="h-5 w-5" />
            Altro
          </button>
        )}
      </nav>
    </div>
  );
}

// TEMPORANEO: "Chi sei" sceglie la persona con cui si sta usando il CRM.
// Ruolo e specializzazioni arrivano dalla SUA scheda (Super Admin), non si
// impostano più a mano. Col login vero questo selettore sparirà.
function RoleSwitcher({
  role,
  capabilities,
  impostaDaPersona,
}: {
  role: Role;
  capabilities: Capability[];
  impostaDaPersona: (r: Role, caps?: Capability[]) => void;
}) {
  const team = useTeam();
  const chiSei = useChiSei();
  const gruppi = useGruppi();
  const profilo = useProfiloVero();
  const sync = useSincronizzazione();

  // COL LOGIN VERO GLI ACCESSI COMANDANO: chi sei e che ruolo hai lo dice
  // l'account, non una tendina. Un venditore non può vedere il CRM da CEO.
  if (profilo)
    return (
      <div className="space-y-1.5 px-3 py-2 md:py-3">
        <span className="block text-[11px] font-medium uppercase tracking-wide text-slate-400">
          Il tuo account
        </span>
        <div className="rounded-lg border border-slate-200 bg-white px-2.5 py-2">
          <span className="block truncate text-xs font-semibold text-slate-800">
            {profilo.nome}
          </span>
          <span className="block text-[10px] text-slate-500">
            {ROLE_LABELS[profilo.ruolo]}
            {profilo.ruolo === "operativo" &&
              profilo.specializzazioni.length > 0 &&
              ` · ${profilo.specializzazioni
                .map((c) => CAPABILITY_LABELS[c] ?? c)
                .join(", ")}`}
          </span>
          {/* la spia del database: si vede a occhio se i dati vanno su */}
          <span
            className={cn(
              "mt-0.5 block text-[10px] font-medium",
              sync.fase === "errore"
                ? "text-red-600"
                : sync.fase === "attiva"
                  ? "text-emerald-700"
                  : "text-slate-600",
            )}
            title={sync.dettaglio}
          >
            {sync.fase === "attiva" &&
              `● database collegato${sync.spinte > 0 ? ` · ${sync.spinte} salvate` : ""}`}
            {sync.fase === "scarico" && "○ scarico i dati…"}
            {sync.fase === "errore" &&
              `● database: ${sync.inAttesa > 0 ? `${sync.inAttesa} da mandare su` : "errore"} — ${sync.dettaglio}`}
            {sync.fase === "spenta" && "○ solo questo browser"}
          </span>
          {/* un collega ha cambiato qualcosa: si ricarica quando VUOI tu
              (o da sola, se la scheda era in secondo piano) */}
          {sync.novita && (
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="mt-1 w-full rounded-md bg-amber-100 px-2 py-1 text-[10px] font-medium text-amber-900 hover:bg-amber-200"
            >
              Novità dai colleghi — aggiorna
            </button>
          )}
        </div>
        {/* USCITA SICURA (03/10/2026): salva tutto e svuota il browser */}
        <PulsanteEsci />
      </div>
    );

  return (
    <div className="space-y-2 px-3 py-2 md:py-3">
      {team.length > 0 && (
        <div className="space-y-1">
          <span className="block text-[11px] font-medium uppercase tracking-wide text-slate-400">
            Chi sei
          </span>
          <select
            value={chiSei?.id ?? ""}
            onChange={(e) => {
              const id = e.target.value || null;
              setChiSei(id);
              const p = team.find((x) => x.id === id);
              // il tipo di accesso arriva dai GRUPPI della persona
              if (p)
                impostaDaPersona(
                  livelloDiPersona(gruppi, p.id) ?? p.ruolo,
                  p.capabilities,
                );
            }}
            className="w-full rounded-lg border border-slate-200 bg-white px-2 py-1.5 text-xs text-slate-700"
          >
            <option value="">— Non impostato —</option>
            {team.map((p) => (
              <option key={p.id} value={p.id}>
                {p.nome} · {ROLE_LABELS[p.ruolo]}
              </option>
            ))}
          </select>
          {/* Cosa vede questa persona: si cambia dalla sua scheda in Team */}
          <span className="block text-[10px] text-slate-400">
            {chiSei
              ? `${ROLE_LABELS[role]}${
                  role === "operativo" && capabilities.length > 0
                    ? ` · ${capabilities
                        .map((c) => CAPABILITY_LABELS[c])
                        .join(", ")}`
                    : ""
                }`
              : `Nessuno: stai vedendo il CRM come ${ROLE_LABELS[role]}`}
          </span>
        </div>
      )}
      {role === "admin" && (
        <Link
          href="/team"
          className="flex items-center gap-1.5 text-xs font-medium text-slate-500 hover:text-slate-900"
        >
          <Users className="h-3.5 w-3.5" /> Gestisci team
        </Link>
      )}

      {/* USCITA DI SICUREZZA (20/08/2026): se compare la tendina finta con
          gli accessi ACCESI, c'è una sessione a metà (login sì, profilo no)
          e senza questo link non si esce — successo al capo. */}
      {process.env.NEXT_PUBLIC_AUTH_ATTIVA === "true" && (
        <Link
          href="/esci"
          className="block text-[11px] font-medium text-slate-500 underline hover:text-slate-900"
        >
          Problemi con l&apos;account? Esci e rientra
        </Link>
      )}

      <span className="block text-[10px] text-slate-400">
        versione {VERSIONE_APP}
      </span>
    </div>
  );
}

// ── L'AVVISO «NOVITÀ DAI COLLEGHI» IN TESTATA (24/08/2026) ──────────────
// Un collega ha cambiato qualcosa: la pastiglia ambra lampeggia in alto,
// un click e la pagina si riallinea. (La ricarica automatica resta solo
// per la scheda in secondo piano: chi sta scrivendo non va interrotto.)
function AvvisoNovita() {
  const sync = useSincronizzazione();
  if (!sync.novita) return null;
  return (
    <button
      type="button"
      onClick={() => window.location.reload()}
      title="Un collega ha modificato qualcosa: clicca per vedere le novità"
      className="inline-flex shrink-0 animate-pulse items-center gap-1.5 rounded-full border border-amber-300 bg-amber-100 px-3 py-1.5 text-xs font-semibold text-amber-900 hover:bg-amber-200"
    >
      <RefreshCw className="h-3.5 w-3.5" />
      <span className="hidden sm:inline">Novità dai colleghi — aggiorna</span>
      <span className="sm:hidden">Novità</span>
    </button>
  );
}
