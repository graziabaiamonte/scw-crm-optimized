// ✋ LA CODA DELLE DECISIONI (24/10/2026, fase 5 del checkup, passo 2).
// Decisioni dell'utente (D9 e seguenti, 24/10):
//   · CONTRATTO col rinnovo automatico: 30 giorni prima della fine, «Il
//     cliente ha disdetto?». No → rinnovo confermato (chi e quando). Sì →
//     disdetta, niente giri nuovi. Nessuna risposta → alla scadenza si
//     rinnova lo stesso, segnato «rinnovato senza conferma».
//   · VOCE ANNUALE SENZA CONTRATTO A SCADENZA (es. una licenza venduta in un
//     preventivo senza durata): la stessa domanda 30 giorni prima
//     dell'anniversario; senza risposta si rinnova all'anniversario («lascia
//     un po' di tempo dalla notifica al rinnovo automatico»).
//   · LICENZA PRIVACY: 60 giorni prima dell'anniversario, «I dipendenti sono
//     cambiati?» → uguali / cambiati (serve un preventivo di rinnovo con la
//     taglia nuova: il CRM AVVISA, il preventivo si fa a mano — «strada B») /
//     cambiati ma per ora si tiene la licenza (annotato).
// Sono decisioni economiche e di contratto: le vede e le prende solo la
// Proprietà.
import {
  fineContratto,
  getInviato,
  statoPreventivo,
  updateInviato,
  type PreventivoInviato,
} from "@/lib/archivio-preventivi-store";
import { periodoDi, data as fmt } from "@/lib/periodo-voce";
import type { EsitoVoce, RigaPreventivo } from "@/lib/preventivo-store";
import { eLicenza } from "@/lib/privacy-preventivo";

export type TipoDecisione = "contratto" | "voce" | "privacy";

export type Decisione = {
  id: string;
  tipo: TipoDecisione;
  p: PreventivoInviato;
  riga?: RigaPreventivo;
  /** la data del rinnovo o della fine */
  data: Date;
  /** aaaa-mm-gg della data: lega la risposta a QUEL rinnovo */
  perData: string;
  giorni: number;
  domanda: string;
  risposte: { esito: string; testo: string }[];
};

const iso = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
const giorniDa = (d: Date, oggi: Date) => {
  const a = new Date(oggi);
  a.setHours(0, 0, 0, 0);
  const b = new Date(d);
  b.setHours(0, 0, 0, 0);
  return Math.round((b.getTime() - a.getTime()) / 86_400_000);
};
const giaRisposto = (r: RigaPreventivo, perData: string, domanda: EsitoVoce["domanda"]) =>
  !!r.periodo?.esiti?.some((e) => e.perData === perData && e.domanda === domanda);

export const GIORNI_DOMANDA_DISDETTA = 30;
export const GIORNI_DOMANDA_PRIVACY = 60;

export function decisioniDaPrendere(
  preventivi: PreventivoInviato[],
  oggi: Date = new Date(),
): Decisione[] {
  const out: Decisione[] = [];
  for (const p of preventivi) {
    if (statoPreventivo(p) !== "accettato") continue;
    const fine = fineContratto(p);
    // 1. il contratto col rinnovo automatico
    if (fine && p.rinnovoAutoMesi && !p.disdettaAt) {
      const g = giorniDa(fine, oggi);
      const perData = iso(fine);
      if (g >= 0 && g <= GIORNI_DOMANDA_DISDETTA && p.confermaRinnovo?.perFine !== perData)
        out.push({
          id: `contratto:${p.id}:${perData}`,
          tipo: "contratto",
          p,
          data: fine,
          perData,
          giorni: g,
          domanda: `Il contratto di ${p.cliente} finisce il ${fmt(fine)} e si rinnova da solo per ${p.rinnovoAutoMesi} mesi. Il cliente ha disdetto?`,
          risposte: [
            { esito: "confermato", testo: "No, si rinnova" },
            { esito: "disdetto", testo: "Sì, ha disdetto" },
          ],
        });
    }
    for (const r of p.righe) {
      if (!r.id) continue;
      const per = periodoDi(p, r, oggi);
      if (!per.prossima) continue;
      const g = giorniDa(per.prossima, oggi);
      const perData = iso(per.prossima);
      // 2. la licenza privacy: i dipendenti sono cambiati?
      if (eLicenza(r.codice) && g >= 0 && g <= GIORNI_DOMANDA_PRIVACY && !giaRisposto(r, perData, "privacy"))
        out.push({
          id: `privacy:${p.id}:${r.id}:${perData}`,
          tipo: "privacy",
          p,
          riga: r,
          data: per.prossima,
          perData,
          giorni: g,
          domanda: `La licenza «${r.nome}» di ${p.cliente} si rinnova il ${fmt(per.prossima)}. I dipendenti sono cambiati?`,
          risposte: [
            { esito: "uguali", testo: "No, sono gli stessi" },
            { esito: "cambiati", testo: "Sì: serve un preventivo con la taglia nuova" },
            { esito: "teniamo", testo: "Sì, ma per ora si tiene la licenza" },
          ],
        });
      // 3. la voce annuale senza un contratto a scadenza: ha disdetto?
      if (!fine && per.ogni === "anno" && g >= 0 && g <= GIORNI_DOMANDA_DISDETTA && !giaRisposto(r, perData, "disdetta"))
        out.push({
          id: `voce:${p.id}:${r.id}:${perData}`,
          tipo: "voce",
          p,
          riga: r,
          data: per.prossima,
          perData,
          giorni: g,
          domanda: `«${r.nome}» di ${p.cliente} si rinnova da sola il ${fmt(per.prossima)}. Il cliente ha disdetto?`,
          risposte: [
            { esito: "confermato", testo: "No, si rinnova" },
            { esito: "disdetto", testo: "Sì, ha disdetto" },
          ],
        });
    }
  }
  return out.sort((a, b) => a.data.getTime() - b.data.getTime());
}

/** «Non ha disdetto»: il rinnovo del contratto è confermato. */
export function confermaRinnovoContratto(
  p: PreventivoInviato,
  perFine: string,
  chi: { id?: string; nome?: string } | null | undefined,
) {
  updateInviato(p.id, {
    confermaRinnovo: { perFine, daId: chi?.id, daNome: chi?.nome, at: new Date().toISOString() },
  });
}

/** La risposta su una voce (disdetta o privacy), scritta nel suo periodo. */
export function rispondiSuVoce(
  preventivoId: string,
  rigaId: string,
  esito: Omit<EsitoVoce, "at">,
) {
  const p = getInviato(preventivoId);
  if (!p) return;
  updateInviato(preventivoId, {
    righe: p.righe.map((r) =>
      r.id !== rigaId
        ? r
        : {
            ...r,
            periodo: {
              ...r.periodo,
              esiti: [...(r.periodo?.esiti ?? []), { ...esito, at: new Date().toISOString() }],
              // disdetta: da quel rinnovo in poi la voce non si rinnova più
              ...(esito.domanda === "disdetta" && esito.esito === "disdetto"
                ? { disdettaDal: esito.perData }
                : {}),
            },
          },
    ),
  });
}
