"use client";

// CASSAFORTE PASSWORD — credenziali dei clienti (hosting, social, gestionali…).
//
// Riservatezza: le voci NON sono salvate in chiaro. Ogni voce è cifrata con
// AES-GCM usando una chiave derivata dal PIN (PBKDF2, 200.000 giri). Senza il
// PIN corretto non resta nulla di leggibile: nemmeno il nome della
// piattaforma. Il PIN non viene mai salvato: si conserva solo un "verificatore"
// cifrato che permette di capire se il PIN digitato è quello giusto.
//
// 🔐 LA CASSAFORTE COMUNE (19/10/2026, blocco 98). Prima ogni browser aveva
// la sua, mai salita al database: Kristal non vedeva le password inserite
// da Stefano, e l'uscita sicura le cancellava. Ora ce n'è UNA per tutto
// l'ufficio, col PIN d'ufficio (quello scelto da Stefano):
//  · sul database (`cassaforte_cifrata`) arrivano solo voci GIÀ cifrate qui:
//    la riga «chiave-ufficio» tiene il sale e il verificatore del PIN;
//  · il browser ne tiene una copia cifrata (per lavorare anche se il
//    database non risponde) con la sua ricevuta: `salite` = arrivate al
//    database, `inSospeso` = cambiate qui e da spingere, `tolte` = tolte qui
//    e da togliere anche là. Una voce che manca sul database ma ha la
//    ricevuta l'ha tolta un collega; senza ricevuta è nuova e si spinge;
//  · la prima volta la cassaforte comune la crea la Proprietà aprendo la
//    sua: le sue voci salgono così come sono;
//  · una vecchia cassaforte personale (altro sale, altro PIN) NON si butta:
//    si mette da parte (`crm-cassaforte-personale`) e le sue voci passano
//    nella comune appena qualcuno scrive il suo PIN.
//
// Limite onesto: la sicurezza vale quanto il PIN scelto e quanto il computer su
// cui si lavora.
import { useSyncExternalStore } from "react";
import { salvaLocale, leggiLocale } from "@/lib/storage-sicuro";
import { createClient } from "@/lib/supabase/client";

/** Dati leggibili di una credenziale (esistono solo in memoria, da sbloccati) */
export type Credenziale = {
  id: string;
  piattaforma: string;
  link?: string;
  utente?: string;
  email?: string;
  password?: string;
  telefono?: string;
  note?: string;
  aziendaId?: string; // azienda del CRM a cui si riferisce
  aziendaNome?: string;
  personaId?: string; // contatto (persona) a cui si riferisce
  personaNome?: string;
  createdAt: string;
  aggiornatoAt?: string;
};

/** Come sta su disco: solo roba cifrata. */
type VoceCifrata = {
  id: string;
  iv: string; // base64
  dati: string; // base64 (AES-GCM del JSON della credenziale)
};

type Verificatore = { iv: string; dati: string };

type Cassaforte = {
  salt: string; // base64, per derivare la chiave dal PIN
  verifica: Verificatore; // frase nota cifrata: controlla il PIN
  voci: VoceCifrata[];
  /** è la copia della cassaforte comune (stesso sale del database) */
  comune?: boolean;
  /** la ricevuta: id arrivati al database */
  salite?: string[];
  /** id cambiati qui e non ancora arrivati al database */
  inSospeso?: string[];
  /** id tolti qui e non ancora tolti dal database */
  tolte?: string[];
};

/** Una riga di `cassaforte_cifrata`. */
type RigaDb = { id: string; iv: string; dati: string; salt: string | null };

const KEY = "crm-cassaforte";
/** Le vecchie cassaforti personali in attesa del loro PIN. */
const KEY_VECCHIE = "crm-cassaforte-personale";
const TABELLA = "cassaforte_cifrata";
const ID_CHIAVE = "chiave-ufficio";
const FRASE = "cassaforte-crm-scalaweb";

// ── utilità base64 ──────────────────────────────────────────────────────
const b64 = (b: ArrayBuffer) =>
  btoa(String.fromCharCode(...new Uint8Array(b)));
const daB64 = (s: string) =>
  Uint8Array.from(atob(s), (c) => c.charCodeAt(0));

// ── stato in memoria (si perde ricaricando: è voluto) ───────────────────
let chiave: CryptoKey | null = null;
/** il sale della chiave aperta: se la copia di qui ne ha un altro, il PIN
 *  è stato cambiato (da un'altra scheda o da un collega) */
let saleChiave = "";
let cache: Credenziale[] = [];
const listeners = new Set<() => void>();
const avvisa = () => listeners.forEach((l) => l());

export type StatoCassaforte = {
  /** aperta e condivisa con l'ufficio (sul database) */
  comune: boolean;
  /** modifiche fatte qui non ancora arrivate al database */
  inAttesa: number;
  /** vecchie cassaforti personali che aspettano il loro PIN */
  vecchie: number;
  /** voci sul database che il PIN di adesso non apre */
  illeggibili: number;
};
const STATO_VUOTO: StatoCassaforte = { comune: false, inAttesa: 0, vecchie: 0, illeggibili: 0 };
let stato: StatoCassaforte = STATO_VUOTO;
let illeggibili = 0;

function leggiCassaforte(): Cassaforte | null {
  const raw = leggiLocale(KEY);
  if (!raw) return null;
  try {
    const c = JSON.parse(raw) as Cassaforte;
    return c && typeof c === "object" && c.salt && c.verifica ? c : null;
  } catch {
    return null;
  }
}

function scrivi(c: Cassaforte) {
  salvaLocale(KEY, JSON.stringify(c));
}

function leggiVecchie(): Cassaforte[] {
  try {
    const v = JSON.parse(leggiLocale(KEY_VECCHIE) || "[]");
    return Array.isArray(v) ? (v as Cassaforte[]) : [];
  } catch {
    return [];
  }
}

function scriviVecchie(v: Cassaforte[]) {
  salvaLocale(KEY_VECCHIE, JSON.stringify(v));
}

/** Mette da parte una cassaforte con un altro sale: mai buttarla. */
function metteDaParte(c: Cassaforte) {
  const vecchie = leggiVecchie();
  if (vecchie.some((v) => v.salt === c.salt && v.voci.length >= c.voci.length)) return;
  scriviVecchie([...vecchie.filter((v) => v.salt !== c.salt), c]);
}

function ricalcolaStato() {
  const c = leggiCassaforte();
  const prossimo: StatoCassaforte = {
    comune: !!c?.comune && chiave !== null,
    inAttesa: (c?.inSospeso?.length ?? 0) + (c?.tolte?.length ?? 0),
    vecchie: leggiVecchie().length,
    illeggibili,
  };
  if (
    prossimo.comune !== stato.comune ||
    prossimo.inAttesa !== stato.inAttesa ||
    prossimo.vecchie !== stato.vecchie ||
    prossimo.illeggibili !== stato.illeggibili
  )
    stato = prossimo;
}

/** Le modifiche passano una alla volta: niente scritture che si scavalcano. */
let fila: Promise<unknown> = Promise.resolve();
function inFila<T>(fn: () => Promise<T>): Promise<T> {
  const p = fila.then(fn, fn);
  fila = p.catch(() => undefined);
  return p;
}

/** La cassaforte è già stata creata in questo browser? */
export function cassaforteCreata(): boolean {
  return !!leggiCassaforte();
}

/** Sbloccata in questa sessione? */
export function sbloccata(): boolean {
  return chiave !== null;
}

async function derivaChiave(pin: string, salt: Uint8Array) {
  const enc = new TextEncoder();
  const base = await crypto.subtle.importKey(
    "raw",
    enc.encode(pin),
    "PBKDF2",
    false,
    ["deriveKey"],
  );
  return crypto.subtle.deriveKey(
    {
      name: "PBKDF2",
      salt: salt as unknown as BufferSource,
      iterations: 200_000,
      hash: "SHA-256",
    },
    base,
    { name: "AES-GCM", length: 256 },
    false,
    ["encrypt", "decrypt"],
  );
}

async function cifra(k: CryptoKey, testo: string) {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const dati = await crypto.subtle.encrypt(
    { name: "AES-GCM", iv },
    k,
    new TextEncoder().encode(testo),
  );
  return { iv: b64(iv.buffer as ArrayBuffer), dati: b64(dati) };
}

async function decifra(k: CryptoKey, iv: string, dati: string) {
  const chiaro = await crypto.subtle.decrypt(
    { name: "AES-GCM", iv: daB64(iv) as unknown as BufferSource },
    k,
    daB64(dati) as unknown as BufferSource,
  );
  return new TextDecoder().decode(chiaro);
}

/** La chiave di quel PIN, se il PIN apre quel verificatore. */
async function provaPin(pin: string, salt: string, verifica: Verificatore) {
  try {
    const k = await derivaChiave(pin, daB64(salt));
    return (await decifra(k, verifica.iv, verifica.dati)) === FRASE ? k : null;
  } catch {
    return null;
  }
}

async function decifraVoci(k: CryptoKey, voci: VoceCifrata[]) {
  const out: Credenziale[] = [];
  let rotte = 0;
  for (const v of voci) {
    try {
      out.push(JSON.parse(await decifra(k, v.iv, v.dati)) as Credenziale);
    } catch {
      rotte++; // voce illeggibile: la salto (ma NON la tolgo da nessuna parte)
    }
  }
  return { voci: out, rotte };
}

async function cifraVoci(k: CryptoKey, voci: Credenziale[]): Promise<VoceCifrata[]> {
  const out: VoceCifrata[] = [];
  for (const v of voci) out.push({ id: v.id, ...(await cifra(k, JSON.stringify(v))) });
  return out;
}

const ordina = (voci: Credenziale[]) =>
  [...voci].sort((a, b) => (b.createdAt ?? "").localeCompare(a.createdAt ?? ""));

// ── il database ─────────────────────────────────────────────────────────
/** Tutte le righe; null se il database non risponde. */
async function leggiDb(): Promise<RigaDb[] | null> {
  try {
    const { data, error } = await createClient().from(TABELLA).select("id,iv,dati,salt");
    return error ? null : ((data ?? []) as RigaDb[]);
  } catch {
    return null;
  }
}

async function scriviDb(righe: RigaDb[]): Promise<boolean> {
  if (righe.length === 0) return true;
  try {
    const { error } = await createClient().from(TABELLA).upsert(righe);
    return !error;
  } catch {
    return false;
  }
}

async function togliDb(ids: string[]): Promise<boolean> {
  const veri = ids.filter((id) => id !== ID_CHIAVE);
  if (veri.length === 0) return true;
  try {
    const { error } = await createClient().from(TABELLA).delete().in("id", veri);
    return !error;
  } catch {
    return false;
  }
}

/** Il database ha la cassaforte comune? Se la copia di qui dice di sì ma il
 *  database non mostra la chiave, il database non sta rispondendo davvero
 *  (es. sessione senza seconda verifica): meglio non credergli. */
async function leggiComune(): Promise<{ righe: RigaDb[]; chiaveDb: RigaDb } | "assente" | null> {
  const righe = await leggiDb();
  if (!righe) return null;
  const chiaveDb = righe.find((r) => r.id === ID_CHIAVE && r.salt);
  if (chiaveDb) return { righe, chiaveDb };
  return leggiCassaforte()?.comune ? null : "assente";
}

// ── allineamento col database ───────────────────────────────────────────
/**
 * Fonde la copia del database con quella di qui (vedi in testa), spinge
 * quello che manca e riscrive la copia di qui. `dalDb` = voci decifrate
 * del database (null = database che non risponde: si lavora sulla copia).
 */
async function allinea(
  k: CryptoKey,
  base: { salt: string; verifica: Verificatore },
  dalDb: Credenziale[] | null,
  locali: Credenziale[],
  ricevuta: { salite: Set<string>; inSospeso: Set<string>; tolte: Set<string> },
) {
  if (!dalDb) {
    const c = leggiCassaforte();
    scrivi({
      ...(c ?? {}),
      salt: base.salt,
      verifica: base.verifica,
      voci: await cifraVoci(k, locali),
    } as Cassaforte);
    cache = ordina(locali);
    return;
  }
  const db = new Map(dalDb.map((v) => [v.id, v]));
  const qui = new Map(locali.map((v) => [v.id, v]));
  const risultato = new Map<string, Credenziale>();
  const daSpingere = new Set<string>();
  for (const v of dalDb) {
    if (ricevuta.tolte.has(v.id)) continue;
    const mia = qui.get(v.id);
    if (mia && ricevuta.inSospeso.has(v.id)) {
      risultato.set(v.id, mia);
      daSpingere.add(v.id);
    } else risultato.set(v.id, v);
  }
  for (const v of locali) {
    if (db.has(v.id) || ricevuta.tolte.has(v.id)) continue;
    // tolta da un collega (aveva la ricevuta e ora non c'è più)
    if (ricevuta.salite.has(v.id) && !ricevuta.inSospeso.has(v.id)) continue;
    risultato.set(v.id, v);
    daSpingere.add(v.id);
  }
  const voci = ordina([...risultato.values()]);
  const daTogliere = [...ricevuta.tolte].filter((id) => db.has(id));
  // prima la copia di qui (mai perdere niente), poi il database
  const salite = new Set([...db.keys()].filter((id) => !ricevuta.tolte.has(id)));
  scrivi({
    salt: base.salt,
    verifica: base.verifica,
    voci: await cifraVoci(k, voci),
    comune: true,
    salite: [...salite],
    inSospeso: [...daSpingere],
    tolte: daTogliere,
  });
  cache = voci;
  avvisa();
  const righe = await cifraVoci(k, voci.filter((v) => daSpingere.has(v.id)));
  const spinte = await scriviDb(righe.map((r) => ({ ...r, salt: null })));
  const tolte = await togliDb(daTogliere);
  segnaArrivate(spinte ? [...daSpingere] : [], tolte ? daTogliere : []);
}

/** Aggiorna la ricevuta di qui dopo una spinta riuscita. */
function segnaArrivate(spinte: string[], tolte: string[]) {
  if (spinte.length === 0 && tolte.length === 0) return;
  const c = leggiCassaforte();
  if (!c) return;
  const salite = new Set(c.salite ?? []);
  spinte.forEach((id) => salite.add(id));
  tolte.forEach((id) => salite.delete(id));
  scrivi({
    ...c,
    salite: [...salite],
    inSospeso: (c.inSospeso ?? []).filter((id) => !spinte.includes(id)),
    tolte: (c.tolte ?? []).filter((id) => !tolte.includes(id)),
  });
}

/** Le voci delle vecchie cassaforti che quel PIN apre passano nella
 *  comune; torna quante voci sono passate (-1 = il PIN non ne apre). */
async function recuperaVecchie(pin: string): Promise<number> {
  if (!chiave) return -1;
  const vecchie = leggiVecchie();
  const restano: Cassaforte[] = [];
  const nuove: Credenziale[] = [];
  let aperte = 0;
  for (const v of vecchie) {
    const k = await provaPin(pin, v.salt, v.verifica);
    if (!k) {
      restano.push(v);
      continue;
    }
    aperte++;
    const { voci } = await decifraVoci(k, v.voci);
    for (const x of voci)
      if (!cache.some((c) => c.id === x.id) && !nuove.some((c) => c.id === x.id)) nuove.push(x);
  }
  if (aperte === 0) return -1;
  // prima entrano nella copia di qui, poi la vecchia si toglie
  if (nuove.length > 0) await registra(nuove, []);
  scriviVecchie(restano);
  return nuove.length;
}

// ── apertura ────────────────────────────────────────────────────────────
export type ComeAprire = "apri" | "crea" | "attendi-proprieta" | "offline";

/** Cosa mostrare a chi arriva sulla pagina. */
export async function comeAprire(proprieta: boolean): Promise<ComeAprire> {
  if (leggiCassaforte()) return "apri";
  const comune = await leggiComune();
  if (comune === null) return "offline";
  if (comune !== "assente") return "apri";
  return proprieta ? "crea" : "attendi-proprieta";
}

/** Primo avvio (nessuna cassaforte da nessuna parte): la crea la Proprietà,
 *  già comune. Torna false se il database non risponde. */
export async function creaCassaforte(pin: string): Promise<boolean> {
  if ((await leggiComune()) !== "assente") return false;
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const k = await derivaChiave(pin, salt);
  const verifica = await cifra(k, FRASE);
  const s = b64(salt.buffer as ArrayBuffer);
  if (!(await scriviDb([{ id: ID_CHIAVE, ...verifica, salt: s }]))) return false;
  scrivi({ salt: s, verifica, voci: [], comune: true, salite: [], inSospeso: [], tolte: [] });
  chiave = k;
  saleChiave = s;
  cache = [];
  ricalcolaStato();
  avvisa();
  return true;
}

/** Apre la cassaforte col PIN d'ufficio. Ritorna false se il PIN è
 *  sbagliato. `proprieta`: può far diventare comune la cassaforte di qui. */
export async function sbloccaCassaforte(
  pin: string,
  opz: { proprieta?: boolean } = {},
): Promise<boolean> {
  return inFila(async () => {
    const locale = leggiCassaforte();
    const comune = await leggiComune();

    if (comune && comune !== "assente") {
      const { righe, chiaveDb } = comune;
      const base = { salt: chiaveDb.salt as string, verifica: { iv: chiaveDb.iv, dati: chiaveDb.dati } };
      const k = await provaPin(pin, base.salt, base.verifica);
      if (!k) return false;
      chiave = k;
      saleChiave = base.salt;
      let locali: Credenziale[] = [];
      let ricevuta = { salite: new Set<string>(), inSospeso: new Set<string>(), tolte: new Set<string>() };
      if (locale && locale.salt === base.salt) {
        locali = (await decifraVoci(k, locale.voci)).voci;
        ricevuta = {
          salite: new Set(locale.salite ?? []),
          inSospeso: new Set(locale.inSospeso ?? []),
          tolte: new Set(locale.tolte ?? []),
        };
      } else if (locale && locale.voci.length > 0) {
        // un'altra cassaforte (personale, o comune con un PIN di prima):
        // da parte, le sue voci passano appena si scrive il suo PIN
        metteDaParte(locale);
      }
      const dalDb = await decifraVoci(k, righe.filter((r) => r.id !== ID_CHIAVE));
      illeggibili = dalDb.rotte;
      await allinea(k, base, dalDb.voci, locali, ricevuta);
      await recuperaVecchie(pin);
      ricalcolaStato();
      avvisa();
      await spostaPasswordDelleAziendeUnite();
      return true;
    }

    // la cassaforte comune non c'è (o il database non risponde): quella di qui
    if (!locale) return false;
    const k = await provaPin(pin, locale.salt, locale.verifica);
    if (!k) return false;
    chiave = k;
    saleChiave = locale.salt;
    const { voci } = await decifraVoci(k, locale.voci);
    cache = ordina(voci);
    illeggibili = 0;
    if (comune === "assente" && opz.proprieta) {
      // LA PRIMA VOLTA: la cassaforte della Proprietà diventa quella
      // dell'ufficio (la chiave si scrive solo se sul database non c'è)
      const nata = await scriviDb([{ id: ID_CHIAVE, ...locale.verifica, salt: locale.salt }]);
      if (nata) {
        await allinea(k, locale, [], voci, {
          salite: new Set(),
          inSospeso: new Set(voci.map((v) => v.id)),
          tolte: new Set(),
        });
      }
    }
    ricalcolaStato();
    avvisa();
    await spostaPasswordDelleAziendeUnite();
    return true;
  });
}

/** Riprende le novità del database (e rispinge quello rimasto qui). */
export async function aggiornaCassaforte(): Promise<void> {
  return inFila(async () => {
    const locale = leggiCassaforte();
    if (!chiave || !locale?.comune) return;
    const comune = await leggiComune();
    if (!comune || comune === "assente") return;
    if (locale.salt !== saleChiave) {
      // il PIN è stato cambiato da un'altra scheda: si riapre col nuovo
      bloccaCassaforte();
      return;
    }
    if (comune.chiaveDb.salt !== locale.salt) {
      // il PIN d'ufficio è cambiato altrove: si richiude, e quello che è
      // rimasto qui senza arrivare al database si mette da parte
      if ((locale.inSospeso?.length ?? 0) > 0) metteDaParte(locale);
      bloccaCassaforte();
      return;
    }
    const k = chiave;
    const dalDb = await decifraVoci(k, comune.righe.filter((r) => r.id !== ID_CHIAVE));
    illeggibili = dalDb.rotte;
    // le voci di qui si rileggono dal browser: un'altra scheda può averne
    // scritte (e non ancora spinte) che questa non ha in memoria
    const locali = (await decifraVoci(k, locale.voci)).voci;
    await allinea(k, locale, dalDb.voci, locali, {
      salite: new Set(locale.salite ?? []),
      inSospeso: new Set(locale.inSospeso ?? []),
      tolte: new Set(locale.tolte ?? []),
    });
    ricalcolaStato();
    avvisa();
  });
}

/** Una vecchia cassaforte personale col suo PIN: le voci passano nella
 *  comune. Torna quante (-1 = PIN che non ne apre nessuna). */
export async function apriVecchiaCassaforte(pin: string): Promise<number> {
  return inFila(async () => {
    const n = await recuperaVecchie(pin);
    ricalcolaStato();
    avvisa();
    return n;
  });
}

async function spostaPasswordDelleAziendeUnite() {
  const { elencoAziende } = await import("@/lib/contatti-store");
  const aziende = elencoAziende();
  const unita = new Map(
    aziende.filter((a) => a.unitaIn).map((a) => [a.id, a.unitaIn as string]),
  );
  if (unita.size === 0) return;
  const nomeDi = (id: string) => {
    const a = aziende.find((x) => x.id === id);
    return a ? (a.azienda || a.nome || "").trim() : undefined;
  };
  const cambiate: Credenziale[] = [];
  for (const c of cache) {
    let dove = c.aziendaId ? unita.get(c.aziendaId) : undefined;
    // anche le unioni in catena (A in B, poi B in C)
    for (let i = 0; dove && unita.has(dove) && i < 10; i++) dove = unita.get(dove);
    if (!dove) continue;
    cambiate.push({ ...c, aziendaId: dove, aziendaNome: nomeDi(dove) ?? c.aziendaNome });
  }
  if (cambiate.length > 0) await registra(cambiate, []);
}

/** Richiude la cassaforte (dimentica la chiave e i dati in chiaro). */
export function bloccaCassaforte() {
  chiave = null;
  saleChiave = "";
  cache = [];
  illeggibili = 0;
  ricalcolaStato();
  avvisa();
}

// ── scritture ───────────────────────────────────────────────────────────
/** Una modifica: prima nella copia di qui (cifrata), poi sul database. */
async function registra(cambiate: Credenziale[], toltiIds: string[]) {
  const c = leggiCassaforte();
  const k = chiave;
  if (!c || !k) return;
  if (c.salt !== saleChiave) {
    // il PIN è cambiato altrove: con la chiave vecchia non si scrive
    bloccaCassaforte();
    return;
  }
  // si parte dalla copia del browser (un'altra scheda può averci scritto)
  const { voci: diQui } = await decifraVoci(k, c.voci);
  // (la memoria di questa scheda è sempre dentro la copia del browser:
  //  quello che lì manca l'ha tolto un'altra scheda)
  const mappa = new Map(diQui.map((v) => [v.id, v]));
  cambiate.forEach((v) => mappa.set(v.id, v));
  toltiIds.forEach((id) => mappa.delete(id));
  const voci = ordina([...mappa.values()]);
  cache = voci;
  avvisa();
  const inSospeso = new Set(c.inSospeso ?? []);
  cambiate.forEach((v) => inSospeso.add(v.id));
  const tolte = new Set(c.tolte ?? []);
  toltiIds.forEach((id) => {
    inSospeso.delete(id);
    if (c.salite?.includes(id)) tolte.add(id);
  });
  scrivi({ ...c, voci: await cifraVoci(k, voci), inSospeso: [...inSospeso], tolte: [...tolte] });
  ricalcolaStato();
  avvisa();
  if (!c.comune) return;
  const righe = await cifraVoci(k, cambiate);
  const spinte = await scriviDb(righe.map((r) => ({ ...r, salt: null })));
  const via = await togliDb(toltiIds);
  segnaArrivate(spinte ? cambiate.map((v) => v.id) : [], via ? toltiIds : []);
  ricalcolaStato();
  avvisa();
}

export async function addCredenziale(
  c: Omit<Credenziale, "id" | "createdAt">,
): Promise<void> {
  const nuova: Credenziale = {
    ...c,
    id: crypto.randomUUID(),
    createdAt: new Date().toISOString(),
  };
  await inFila(() => registra([nuova], []));
}

export async function updateCredenziale(
  id: string,
  patch: Partial<Credenziale>,
): Promise<void> {
  await inFila(async () => {
    const v = cache.find((x) => x.id === id);
    if (!v) return;
    await registra([{ ...v, ...patch, aggiornatoAt: new Date().toISOString() }], []);
  });
}

export async function removeCredenziale(id: string): Promise<void> {
  await inFila(() => registra([], [id]));
}

/** Cambia il PIN: ricifra tutto con la nuova chiave. Sulla cassaforte
 *  comune si fa tutto in una scrittura sola; se il database non risponde
 *  non si cambia niente (torna false). */
export async function cambiaPin(nuovo: string): Promise<boolean> {
  return inFila(async () => {
    const c = leggiCassaforte();
    if (!chiave || !c) return false;
    const voci = [...cache];
    const salt = crypto.getRandomValues(new Uint8Array(16));
    const k = await derivaChiave(nuovo, salt);
    const verifica = await cifra(k, FRASE);
    const s = b64(salt.buffer as ArrayBuffer);
    const cifrate = await cifraVoci(k, voci);
    if (c.comune) {
      const ok = await scriviDb([
        { id: ID_CHIAVE, ...verifica, salt: s },
        ...cifrate.map((r) => ({ ...r, salt: null })),
      ]);
      if (!ok) return false;
    }
    chiave = k;
    saleChiave = s;
    scrivi({
      ...c,
      salt: s,
      verifica,
      voci: cifrate,
      salite: c.comune ? voci.map((v) => v.id) : c.salite,
      inSospeso: c.comune ? [] : c.inSospeso,
    });
    ricalcolaStato();
    avvisa();
    return true;
  });
}

function subscribe(l: () => void) {
  listeners.add(l);
  return () => {
    listeners.delete(l);
  };
}

/** Credenziali in chiaro (vuoto se la cassaforte è chiusa). */
export function useCredenziali(): Credenziale[] {
  return useSyncExternalStore(
    subscribe,
    () => cache,
    () => [],
  );
}

/** Stato di apertura, per far reagire l'interfaccia. */
export function useSbloccata(): boolean {
  return useSyncExternalStore(
    subscribe,
    () => chiave !== null,
    () => false,
  );
}

/** Comune o solo di qui, cosa aspetta di salire, vecchie da recuperare. */
export function useStatoCassaforte(): StatoCassaforte {
  return useSyncExternalStore(
    subscribe,
    () => stato,
    () => STATO_VUOTO,
  );
}

/** Per l'unione di due aziende a cassaforte già aperta: le password del
 *  doppione passano subito all'azienda che resta (13/10/2026). */
export async function spostaPasswordOra(): Promise<void> {
  if (!chiave) return;
  await inFila(() => spostaPasswordDelleAziendeUnite());
}
