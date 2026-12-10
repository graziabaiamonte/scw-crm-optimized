// Ruoli applicativi e navigazione dedicata a ciascun profilo.
// (Mappatura: capo = admin, direttore operativo = responsabile.)
import {
  Home,
  Users,
  FileText,
  CalendarDays,
  Contact,
  Building2,
  Package,
  BarChart3,
  LifeBuoy,
  Send,
  TrendingUp,
  ShieldCheck,
  Landmark,
  ClipboardList,
  CalendarRange,
  type LucideIcon,
} from "lucide-react";

export type Role = "venditore" | "responsabile" | "operativo" | "admin";

// I "ruoli" ora si chiamano GRUPPI: sono i quattro tipi di accesso al CRM,
// con i nomi che usa l'azienda. Ogni gruppo creato in Super Admin sceglie di
// che tipo è, e da lì arrivano i permessi speciali (prezzi, fornitori,
// amministrazione del CRM).
export const ROLE_LABELS: Record<Role, string> = {
  venditore: "Venditori",
  responsabile: "Amministrazione",
  operativo: "Operativi",
  admin: "Proprietà",
};

export const ROLES: Role[] = ["venditore", "responsabile", "operativo", "admin"];

// Specializzazioni — COMBINABILI: un utente può averne più di una.
// Sono un'ANAGRAFICA gestita dal capo (specializzazioni-store): qui restano
// solo quelle di fabbrica, che servono a popolarla la prima volta e a dare
// un'etichetta a quelle storiche.
export type Capability = string;

export const CAPABILITY_LABELS: Record<string, string> = {
  grafica: "Grafica",
  marketing: "Marketing",
  sviluppo: "Sviluppo",
  interni: "Progetti interni",
  preventivista: "Preventivista",
};

export const CAPABILITIES: Capability[] = [
  "grafica",
  "marketing",
  "sviluppo",
  "interni",
  "preventivista",
];

// Le aree che lavorano per i clienti (ex "progetti esterni").
export const AREE_PRODUZIONE: Capability[] = ["grafica", "marketing", "sviluppo"];

// ── AREA DI UN SERVIZIO ─────────────────────────────────────────────────
// Stava in `avanzamento-store`, cancellato col vecchio modulo Produzione: qui
// è a casa sua, accanto alle aree. Serve al motore preventivo→progetti per
// mandare il lavoro alla persona giusta.
export type AreaProd = "grafica" | "marketing" | "sviluppo";
/** Dal nome del servizio si deduce l'area (parole chiave). */
export function areaDiServizio(nome: string): AreaProd {
  const s = nome.toLowerCase();
  if (
    /grafic|logo|biglietto|visita|brochure|volantino|flyer|brand|video|editing|foto/.test(
      s,
    )
  )
    return "grafica";
  if (
    /sito|web|hosting|dominio|landing|manutenzion|e-?commerce|app|server|it\b/.test(
      s,
    )
  )
    return "sviluppo";
  // social, campagne, ads, seo, blog, newsletter, gbp, piano editoriale…
  return "marketing";
}

export type NavItem = { href: string; label: string; icon: LucideIcon };

// Menu stile vtenext (deciso col rework 10/08): Oggi e Calendario in cima,
// poi le anagrafiche/moduli. Vendita e Sviluppi escono dal menu (le pagine
// restano raggiungibili: i profili cliente vivono ancora sotto /vendita/[id]).
// Rinominata da «Oggi» a «Dashboard» il 19/08/2026 (coi widget dei report
// ha più senso così). La CHIAVE resta `oggi`: ci sono agganciati i permessi
// dei gruppi e la tabella gruppo_sezioni del database.
const OGGI: NavItem = { href: "/", label: "Dashboard", icon: Home };
// Voce del calendario: non sta nel menu, la usa l'icona in alto a destra.
export const CALENDARIO: NavItem = { href: "/calendario", label: "Calendario", icon: CalendarDays };
const CONTATTI: NavItem = { href: "/contatti", label: "Contatti", icon: Contact };
const AZIENDE: NavItem = { href: "/aziende", label: "Aziende", icon: Building2 };
const PRODOTTI: NavItem = { href: "/prodotti", label: "Prodotti/Servizi", icon: Package };
const PREVENTIVI: NavItem = { href: "/preventivi", label: "Preventivi", icon: FileText };
// PRODUZIONE non esiste più (17/08/2026): il modulo è stato cancellato e
// resta una voce sola, REPORT, da cui nasceranno report e statistiche.
const REPORT: NavItem = { href: "/report", label: "Report", icon: BarChart3 };
// Le newsletter DI SCALAWEB ai propri contatti (21/08/2026): la grafica si
// fa in Brevo, il CRM gestisce liste, consensi, invii e risultati. Nel menù
// predefinito di Amministrazione e Proprietà; per gli altri si accende dal
// gruppo (gruppo_sezioni).
const NEWSLETTER: NavItem = { href: "/newsletter", label: "Newsletter", icon: Send };
const ASSISTENZA: NavItem = { href: "/assistenza", label: "Comunicazioni", icon: LifeBuoy };
// VENDITE (11/09/2026, richiesta dell'utente): il calendario dei venditori
// non sta più dentro ai Contatti, ma per conto suo — mese, settimana ed
// elenco, tutti i contatti spalmati nel tempo. Nella scheda di un contatto
// o di un'azienda resta la timeline di QUELLO soltanto.
const VENDITE: NavItem = { href: "/vendite", label: "Vendite", icon: TrendingUp };
// BANDI A FONDO PERDUTO (25/09/2026): i bandi aperti nelle nostre regioni,
// letti dal registro del Ministero, per chi propone ai clienti.
const BANDI: NavItem = { href: "/bandi", label: "Bandi", icon: Landmark };
// ORDINI AI FORNITORI (14/11/2026, blocco 132): le richieste d'ordine «FSW»
// ai fornitori, col PDF del modello cartaceo. Sono soldi: di partenza solo
// nel menù della Proprietà, agli altri si accende dal gruppo.
const ORDINI: NavItem = { href: "/ordini", label: "Ordini fornitori", icon: ClipboardList };
// Amministrazione del CRM: utenti, gruppi e (in futuro) altri pannelli.
const SUPER_ADMIN: NavItem = { href: "/super-admin", label: "Super Admin", icon: ShieldCheck };
// PIANI MENSILI NEL MENU (10/12/2026, piano «stile Jira», task D2): fino a
// oggi ai piani si arrivava solo dal giro mensile della sveglia ⏰ o dalla
// ricerca. Ora sono una sezione dei gruppi, accesa di partenza a chi li
// prepara o li controlla (operativi, Amministrazione, Proprietà) e non ai
// venditori. ⚠️ La sezione decide SOLO la voce di menu: la pagina /piani
// non si blocca mai (vedi `sezioneDaPercorso`), perché gli operativi ci
// arrivano dalla sveglia anche se il loro gruppo non ha ancora la voce.
const PIANI: NavItem = { href: "/piani", label: "Piani mensili", icon: CalendarRange };

// Il CALENDARIO non sta più nel menu laterale: si apre dall'icona dedicata
// in alto a destra, accanto agli alert (vedi AppShell).
// REPORT sta nel menù di TUTTI (20/08/2026): i report e i widget della
// dashboard sono personali — «ogni utente si crea i suoi» — quindi ogni
// livello deve poter entrare nel menù che li crea. I campi coi soldi
// restano comunque nascosti a chi non deve vederli.
const NAV_BY_ROLE: Record<Exclude<Role, "operativo">, NavItem[]> = {
  venditore: [OGGI, CONTATTI, AZIENDE, VENDITE, PREVENTIVI, BANDI, REPORT, ASSISTENZA],
  responsabile: [
    OGGI, CONTATTI, AZIENDE, VENDITE, PRODOTTI, PREVENTIVI, PIANI, BANDI,
    REPORT, NEWSLETTER, ASSISTENZA,
  ],
  admin: [
    OGGI, CONTATTI, AZIENDE, VENDITE, PRODOTTI, PREVENTIVI, PIANI, BANDI,
    REPORT, NEWSLETTER, ORDINI, ASSISTENZA, SUPER_ADMIN,
  ],
};

// La navigazione dell'operativo si COMPONE dalle sue specializzazioni.
export function navFor(role: Role, capabilities: Capability[]): NavItem[] {
  if (role !== "operativo") return NAV_BY_ROLE[role];
  // L'operativo lavora dalla sveglia ⏰ e dal calendario: non ha più una voce
  // di menù per la produzione, che non esiste.
  const items: NavItem[] = [OGGI];
  if (capabilities.includes("preventivista")) items.push(PRODOTTI, PREVENTIVI);
  items.push(PIANI, REPORT, ASSISTENZA);
  return items;
}

// ── SEZIONI DEL CRM ─────────────────────────────────────────────────────
// Sono le voci che si possono accendere o spegnere per ogni GRUPPO dentro
// Super Admin: il menu di chi entra è la somma delle sezioni dei suoi gruppi.
export type SezioneCrm =
  | "oggi"
  | "calendario"
  | "contatti"
  | "aziende"
  | "prodotti"
  | "preventivi"
  | "piani"
  | "report"
  | "newsletter"
  | "assistenza"
  | "vendite"
  | "bandi"
  | "ordini"
  | "super-admin";

export const SEZIONI: { key: SezioneCrm; nav: NavItem }[] = [
  { key: "oggi", nav: OGGI },
  { key: "calendario", nav: CALENDARIO },
  { key: "contatti", nav: CONTATTI },
  { key: "aziende", nav: AZIENDE },
  { key: "prodotti", nav: PRODOTTI },
  { key: "preventivi", nav: PREVENTIVI },
  { key: "piani", nav: PIANI },
  { key: "report", nav: REPORT },
  { key: "newsletter", nav: NEWSLETTER },
  { key: "assistenza", nav: ASSISTENZA },
  { key: "vendite", nav: VENDITE },
  { key: "bandi", nav: BANDI },
  { key: "ordini", nav: ORDINI },
  { key: "super-admin", nav: SUPER_ADMIN },
];

export const SEZIONE_LABELS: Record<SezioneCrm, string> = Object.fromEntries(
  SEZIONI.map((s) => [s.key, s.nav.label]),
) as Record<SezioneCrm, string>;

/** Tutte le sezioni: è quello che vede chi ha il passepartout. */
export const TUTTE_LE_SEZIONI: SezioneCrm[] = SEZIONI.map((s) => s.key);

/** Le sezioni di partenza di un gruppo, in base al suo tipo di accesso. */
export function sezioniPredefinite(livello: Role): SezioneCrm[] {
  const base = navFor(livello, AREE_PRODUZIONE.concat("preventivista"));
  const chiavi = SEZIONI.filter((s) =>
    base.some((n) => n.href === s.nav.href),
  ).map((s) => s.key);
  // il calendario si apre dall'icona in alto: c'è per tutti
  return chiavi.includes("calendario") ? chiavi : ["calendario", ...chiavi];
}

/**
 * A quale sezione appartiene un indirizzo del CRM.
 * `null` = pagina non classificata (schede cliente, stampe, utilità): non si
 * blocca ciò che non si sa riconoscere.
 *
 * ⚠️ LA SCHEDA CLIENTE /vendita/<id> RESTA `null` (09/12/2026, task B8):
 * segue la sezione Aziende, ma NON qui. Gli operativi di partenza non hanno
 * la sezione Aziende e aprono /vendita/<id> dai link di notifiche e
 * ricerca: con il blocco di AppShell perderebbero la pagina intera. La
 * decide invece la pagina stessa con `schedaClienteCompleta`: chi ha
 * Aziende vede tutte le schede, gli altri solo quelle di lavoro.
 */
export function sezioneDaPercorso(percorso: string): SezioneCrm | null {
  if (percorso === "/") return "oggi";
  const s = SEZIONI.find(
    (x) => x.nav.href !== "/" && percorso.startsWith(x.nav.href),
  );
  // (10/12/2026, task D2) i piani mensili sono una voce di menu, non una
  // porta chiusa: chi arriva a /piani dalla sveglia deve poterli aprire
  if (s?.key === "piani") return null;
  return s ? s.key : null;
}

/** Le sezioni corrispondenti a un menu già calcolato (+ il calendario, che
 *  nel menu non c'è perché si apre dall'icona in alto). */
export function sezioniDaNav(nav: NavItem[]): SezioneCrm[] {
  const chiavi = SEZIONI.filter((s) =>
    nav.some((n) => n.href === s.nav.href),
  ).map((s) => s.key);
  return chiavi.includes("calendario") ? chiavi : ["calendario", ...chiavi];
}

/** Il menu vero e proprio, dalle sezioni consentite (calendario escluso). */
export function navDaSezioni(sezioni: SezioneCrm[]): NavItem[] {
  return SEZIONI.filter(
    (s) => s.key !== "calendario" && sezioni.includes(s.key),
  ).map((s) => s.nav);
}

/**
 * CHI VEDE I SOLDI (09/12/2026, task B3 del piano «stile Jira»): prezzi,
 * costi, fatturato e margini li vedono solo Amministrazione e Proprietà.
 * Finora la regola era scritta a mano in ogni pagina
 * (`role === "admin" || role === "responsabile"`); da qui in avanti si usa
 * questa, e le copie vecchie si sostituiscono una alla volta (task I3).
 */
export function vedeEconomia(role: Role): boolean {
  return role === "admin" || role === "responsabile";
}

/**
 * LA SCHEDA CLIENTE SEGUE LA SEZIONE AZIENDE (09/12/2026, task B8). Chi
 * ha la sezione Aziende vede tutte le schede (anagrafica, preventivi,
 * documenti…); chi non ce l'ha (gli operativi di partenza) arriva comunque
 * dalle notifiche e vede solo Panoramica, Attività e Progetti, senza i
 * dati dell'anagrafica. Vedi `sezioneDaPercorso` per il perché non si
 * blocca la pagina intera.
 */
export function schedaClienteCompleta(permesse: SezioneCrm[]): boolean {
  return permesse.includes("aziende");
}
