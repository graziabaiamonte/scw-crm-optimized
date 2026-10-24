// 🗓️ LE SCADENZE IN UN POSTO SOLO (24/10/2026, fase 5 del checkup, passo 1).
//
// Una fonte sola: i preventivi accettati (le commesse) e il periodo di ogni
// loro voce (periodo-voce.ts). Qui finiscono:
//   · la FINE DEI CONTRATTI, con cosa succede (rinnovo automatico, disdetta)
//   · i RINNOVI delle voci che si ripetono ogni 3, 6 o 12 mesi (licenze
//     PrivacyLab, hosting e dominio, email…)
//   · le CONSEGNE delle voci una tantum non ancora finite
// CHI VEDE COSA (decisione dell'utente, 24/10): contratti, consegne e tutto
// ciò che è economico solo la Proprietà; le scadenze TECNICHE (i prodotti
// con la spunta «Scadenza tecnica»: hosting, dominio, email, licenze,
// PrivacyLab…) anche gli operativi, «così si ricordano che c'è da rinnovare».
import {
  fineContratto,
  statoPreventivo,
  type PreventivoInviato,
} from "@/lib/archivio-preventivi-store";
import { periodoDi } from "@/lib/periodo-voce";
import { giornoIso } from "@/lib/scadenze-contratti";
import { statoDi, type Lavoro } from "@/lib/lavori-store";
import type { Servizio } from "@/lib/servizi-store";

export type TipoScadenza = "contratto" | "rinnovo" | "consegna";

export type Scadenza = {
  id: string;
  tipo: TipoScadenza;
  data: Date;
  /** giorni da oggi (negativi = già passata) */
  giorni: number;
  cliente: string;
  preventivoId: string;
  titolo: string;
  /** cosa succede, in una frase */
  nota: string;
  /** la vedono anche gli operativi */
  tecnica: boolean;
};

const giorniDa = (d: Date, oggi: Date) => {
  const a = new Date(oggi);
  a.setHours(0, 0, 0, 0);
  const b = new Date(d);
  b.setHours(0, 0, 0, 0);
  return Math.round((b.getTime() - a.getTime()) / 86_400_000);
};

export function scadenzeDelleCommesse(params: {
  preventivi: PreventivoInviato[];
  lavori: Lavoro[];
  servizioDi: (codice: string) => Servizio | undefined;
  /** fin dove guardare avanti (giorni) */
  avanti?: number;
  /** quanto indietro tenere le già passate (giorni) */
  indietro?: number;
  oggi?: Date;
}): Scadenza[] {
  const oggi = params.oggi ?? new Date();
  const avanti = params.avanti ?? 120;
  const indietro = params.indietro ?? 60;
  const out: Scadenza[] = [];
  const dentro = (g: number) => g <= avanti && g >= -indietro;
  for (const p of params.preventivi) {
    if (statoPreventivo(p) !== "accettato") continue;
    const fine = fineContratto(p);
    const disdetto = !!p.disdettaAt;
    // 1. la fine del contratto
    if (fine) {
      const g = giorniDa(fine, oggi);
      if (dentro(g))
        out.push({
          id: `contratto:${p.id}`,
          tipo: "contratto",
          data: fine,
          giorni: g,
          cliente: p.cliente,
          preventivoId: p.id,
          titolo: "Fine del contratto",
          nota: disdetto
            ? "disdetto: non si rinnova"
            : p.rinnovoAutoMesi
              ? p.confermaRinnovo?.perFine === giornoIso(fine)
                ? `si rinnova per ${p.rinnovoAutoMesi} mesi · confermato da ${p.confermaRinnovo.daNome ?? "?"}`
                : `si rinnova da solo per ${p.rinnovoAutoMesi} mesi · nessuno ha ancora confermato`
              : "nessun rinnovo automatico: va deciso",
          tecnica: false,
        });
    }
    // 2. i rinnovi delle voci e 3. le consegne delle una tantum
    p.righe.forEach((r, i) => {
      const per = periodoDi(p, r, oggi);
      const servizio = params.servizioDi(r.codice);
      const tecnica = !!servizio?.scadenzaTecnica;
      const idVoce = r.id ?? `${r.codice}#${i}`;
      if (per.prossima) {
        // un contratto disdetto non rinnova le sue voci dopo la fine
        if (disdetto && fine && per.prossima >= fine) return;
        const g = giorniDa(per.prossima, oggi);
        if (dentro(g))
          out.push({
            id: `rinnovo:${p.id}:${idVoce}`,
            tipo: "rinnovo",
            data: per.prossima,
            giorni: g,
            cliente: p.cliente,
            preventivoId: p.id,
            titolo: r.nome,
            nota: `${per.testo.split(" · ")[0].toLowerCase()} · da rinnovare`,
            tecnica,
          });
      } else if (per.ogni === "una_volta" && per.fine) {
        // finita? lo dicono i suoi progetti
        const suoi = params.lavori.filter(
          (l) => l.preventivoId === p.id && (l.rigaId ? l.rigaId === idVoce : l.servizioCodice === r.codice),
        );
        if (suoi.length && suoi.every((l) => statoDi(l) === "completato")) return;
        const g = giorniDa(per.fine, oggi);
        if (dentro(g))
          out.push({
            id: `consegna:${p.id}:${idVoce}`,
            tipo: "consegna",
            data: per.fine,
            giorni: g,
            cliente: p.cliente,
            preventivoId: p.id,
            titolo: r.nome,
            nota: suoi.length ? "consegna, lavoro ancora aperto" : "consegna, nessun progetto",
            tecnica,
          });
      }
    });
  }
  return out.sort((a, b) => a.data.getTime() - b.data.getTime());
}
