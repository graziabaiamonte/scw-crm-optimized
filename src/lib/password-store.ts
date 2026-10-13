"use client";

// CASSAFORTE PASSWORD — credenziali dei clienti (hosting, social, gestionali…).
//
// Riservatezza: le voci NON sono salvate in chiaro. Ogni voce è cifrata con
// AES-GCM usando una chiave derivata dal PIN (PBKDF2, 200.000 giri). Senza il
// PIN corretto nel browser non resta nulla di leggibile: nemmeno il nome della
// piattaforma. Il PIN non viene mai salvato: si conserva solo un "verificatore"
// cifrato che permette di capire se il PIN digitato è quello giusto.
//
// Limite onesto: la sicurezza vale quanto il PIN scelto e quanto il computer su
// cui si lavora. Con il database (Supabase) potremo aggiungere accessi veri e
// registro di chi apre cosa.
import { useSyncExternalStore } from "react";
import { salvaLocale, leggiLocale } from "@/lib/storage-sicuro";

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

type Cassaforte = {
  salt: string; // base64, per derivare la chiave dal PIN
  verifica: { iv: string; dati: string }; // frase nota cifrata: controlla il PIN
  voci: VoceCifrata[];
};

const KEY = "crm-cassaforte";
const FRASE = "cassaforte-crm-scalaweb";

// ── utilità base64 ──────────────────────────────────────────────────────
const b64 = (b: ArrayBuffer) =>
  btoa(String.fromCharCode(...new Uint8Array(b)));
const daB64 = (s: string) =>
  Uint8Array.from(atob(s), (c) => c.charCodeAt(0));

// ── stato in memoria (si perde ricaricando: è voluto) ───────────────────
let chiave: CryptoKey | null = null;
let cache: Credenziale[] = [];
const listeners = new Set<() => void>();
const avvisa = () => listeners.forEach((l) => l());

function leggiCassaforte(): Cassaforte | null {
  const raw = leggiLocale(KEY);
  if (!raw) return null;
  try {
    return JSON.parse(raw) as Cassaforte;
  } catch {
    return null;
  }
}

function scrivi(c: Cassaforte) {
  salvaLocale(KEY, JSON.stringify(c));
}

/** La cassaforte è già stata creata (PIN impostato)? */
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

/** Primo avvio: sceglie il PIN e crea la cassaforte. */
export async function creaCassaforte(pin: string): Promise<void> {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const k = await derivaChiave(pin, salt);
  const verifica = await cifra(k, FRASE);
  scrivi({ salt: b64(salt.buffer as ArrayBuffer), verifica, voci: [] });
  chiave = k;
  cache = [];
  avvisa();
}

/** Apre la cassaforte col PIN. Ritorna false se il PIN è sbagliato. */
export async function sbloccaCassaforte(pin: string): Promise<boolean> {
  const c = leggiCassaforte();
  if (!c) return false;
  try {
    const k = await derivaChiave(pin, daB64(c.salt));
    const prova = await decifra(k, c.verifica.iv, c.verifica.dati);
    if (prova !== FRASE) return false;
    chiave = k;
    // decifra tutte le voci in memoria
    const out: Credenziale[] = [];
    for (const v of c.voci) {
      try {
        out.push(JSON.parse(await decifra(k, v.iv, v.dati)) as Credenziale);
      } catch {
        /* voce illeggibile: la salto */
      }
    }
    cache = out;
    avvisa();
    // LE AZIENDE UNITE (13/10/2026): le password legate a un doppione
    // archiviato passano all'azienda in cui è stato unito. Si fa qui
    // perché è l'unico momento in cui le voci si leggono in chiaro.
    await spostaPasswordDelleAziendeUnite();
    return true;
  } catch {
    return false;
  }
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
  let cambiate = false;
  const voci = cache.map((c) => {
    let dove = c.aziendaId ? unita.get(c.aziendaId) : undefined;
    // anche le unioni in catena (A in B, poi B in C)
    for (let i = 0; dove && unita.has(dove) && i < 10; i++) dove = unita.get(dove);
    if (!dove) return c;
    cambiate = true;
    return { ...c, aziendaId: dove, aziendaNome: nomeDi(dove) ?? c.aziendaNome };
  });
  if (cambiate) await salvaTutte(voci);
}

/** Richiude la cassaforte (dimentica la chiave e i dati in chiaro). */
export function bloccaCassaforte() {
  chiave = null;
  cache = [];
  avvisa();
}

async function salvaTutte(voci: Credenziale[]) {
  const c = leggiCassaforte();
  if (!c || !chiave) return;
  const cifrate: VoceCifrata[] = [];
  for (const v of voci) {
    const { iv, dati } = await cifra(chiave, JSON.stringify(v));
    cifrate.push({ id: v.id, iv, dati });
  }
  scrivi({ ...c, voci: cifrate });
  cache = voci;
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
  await salvaTutte([nuova, ...cache]);
}

export async function updateCredenziale(
  id: string,
  patch: Partial<Credenziale>,
): Promise<void> {
  await salvaTutte(
    cache.map((v) =>
      v.id === id
        ? { ...v, ...patch, aggiornatoAt: new Date().toISOString() }
        : v,
    ),
  );
}

export async function removeCredenziale(id: string): Promise<void> {
  await salvaTutte(cache.filter((v) => v.id !== id));
}

/** Cambia il PIN: ricifra tutto con la nuova chiave. */
export async function cambiaPin(nuovo: string): Promise<void> {
  if (!chiave) return;
  const voci = [...cache];
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const k = await derivaChiave(nuovo, salt);
  const verifica = await cifra(k, FRASE);
  chiave = k;
  scrivi({ salt: b64(salt.buffer as ArrayBuffer), verifica, voci: [] });
  await salvaTutte(voci);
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

/** Per l'unione di due aziende a cassaforte già aperta: le password del
 *  doppione passano subito all'azienda che resta (13/10/2026). */
export async function spostaPasswordOra(): Promise<void> {
  if (!chiave) return;
  await spostaPasswordDelleAziendeUnite();
}
