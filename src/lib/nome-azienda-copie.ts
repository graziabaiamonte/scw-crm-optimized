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
