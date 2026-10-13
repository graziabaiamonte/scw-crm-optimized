// ✏️ LE COPIE DEL NOME DI UN'AZIENDA (13/10/2026, «rinomina sicura»).
// Molte cose tengono accanto al codice dell'azienda anche il suo nome, per
// mostrarlo senza andarlo a cercare. Quando l'azienda cambia nome, queste
// copie vanno aggiornate tutte: prima lo facevano solo progetti, PED e
// preventivi, e il resto restava col nome vecchio (ricerche che non
// trovavano, lo stesso cliente con due nomi nei report, lo scadenziario
// che rimetteva il vecchio a ogni giro).
// La regola, uguale per tutti: dove c'è il CODICE dell'azienda, il nome
// accanto diventa quello nuovo. Un campo «libero» (es. il cliente di un
// compito) cambia solo se diceva proprio il nome vecchio.

/** Una coppia «codice → nome» di un record. `tipo` = vale solo quando il
 *  record è collegato a un'azienda (gli argomenti: collegatoTipo). */
export type CampoNome = {
  id: string;
  nome: string;
  tipo?: { campo: string; valore: string };
  /** il nome cambia solo se era proprio il nome vecchio */
  soloSeVecchio?: boolean;
};

/** Le coppie comuni: azienda e «collegato a» (gli argomenti). */
export const CAMPI_AZIENDA: CampoNome[] = [
  { id: "aziendaId", nome: "aziendaNome" },
  {
    id: "collegatoId",
    nome: "collegatoNome",
    tipo: { campo: "collegatoTipo", valore: "azienda" },
  },
];

/** Applica il nome nuovo a un elenco: torna l'elenco nuovo e quanti
 *  record sono cambiati (con `prova` si conta soltanto). */
export function rinominaInElenco<T>(
  elenco: T[],
  aziendaId: string,
  nuovo: string,
  vecchio: string,
  campi: CampoNome[],
): { next: T[]; n: number } {
  const nome = nuovo.trim();
  if (!nome) return { next: elenco, n: 0 };
  let n = 0;
  const next = elenco.map((x) => {
    const r = x as Record<string, unknown>;
    let patch: Record<string, unknown> | null = null;
    for (const c of campi) {
      if (r[c.id] !== aziendaId) continue;
      if (c.tipo && r[c.tipo.campo] !== c.tipo.valore) continue;
      const attuale = r[c.nome];
      if (attuale === nome) continue;
      if (c.soloSeVecchio && String(attuale ?? "").trim() !== vecchio.trim()) continue;
      patch = { ...(patch ?? {}), [c.nome]: nome };
    }
    if (!patch) return x;
    n++;
    return { ...r, ...patch } as T;
  });
  return { next: n > 0 ? next : elenco, n };
}

// ── L'UNIONE DI DUE AZIENDE (13/10/2026, fase 3) ────────────────────────
// Quando la Proprietà unisce un doppione nell'azienda giusta, ogni cosa
// legata al doppione passa a quella giusta: il CODICE cambia (e il nome
// accanto, se c'è). È la stessa regola della rinomina, ma sul codice.

/** Un campo che punta a un'azienda: il codice, il nome accanto (se c'è),
 *  e la condizione sul tipo per i campi «collegato a». `elenco` = il campo
 *  è una lista di codici (es. gli argomenti del piano legati a più clienti). */
export type CampoCodice = {
  id: string;
  nome?: string;
  tipo?: { campo: string; valore: string };
  elenco?: boolean;
};

/** Sposta tutto da `daId` a `inId` in un elenco: torna l'elenco nuovo e
 *  quanti record sono cambiati (con `prova` si conta soltanto). */
export function spostaInElenco<T>(
  elenco: T[],
  daId: string,
  inId: string,
  nome: string,
  campi: CampoCodice[],
): { next: T[]; n: number } {
  if (!daId || !inId || daId === inId) return { next: elenco, n: 0 };
  let n = 0;
  const next = elenco.map((x) => {
    const r = x as Record<string, unknown>;
    let patch: Record<string, unknown> | null = null;
    for (const c of campi) {
      if (c.tipo && r[c.tipo.campo] !== c.tipo.valore) continue;
      if (c.elenco) {
        const ids = r[c.id];
        if (!Array.isArray(ids) || !ids.includes(daId)) continue;
        patch = {
          ...(patch ?? {}),
          [c.id]: [...new Set(ids.map((v) => (v === daId ? inId : v)))],
        };
        continue;
      }
      if (r[c.id] !== daId) continue;
      patch = {
        ...(patch ?? {}),
        [c.id]: inId,
        ...(c.nome && nome.trim() ? { [c.nome]: nome.trim() } : {}),
      };
    }
    if (!patch) return x;
    n++;
    return { ...r, ...patch } as T;
  });
  return { next: n > 0 ? next : elenco, n };
}

/** I campi «azienda» e «collegato a» comuni, per l'unione. */
export const CODICI_AZIENDA: CampoCodice[] = [
  { id: "aziendaId", nome: "aziendaNome" },
  {
    id: "collegatoId",
    nome: "collegatoNome",
    tipo: { campo: "collegatoTipo", valore: "azienda" },
  },
];
