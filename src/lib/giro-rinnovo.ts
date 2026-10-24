// 🔁 IL GIRO DELL'ANNO NUOVO (24/10/2026, fase 5 del checkup, passo 3 —
// deciso dall'utente il 24/10). Quando una voce ANNUALE si rinnova, nasce
// da sola il suo lavoro di rinnovo, con gli «step del rinnovo» scritti
// nella scheda del prodotto (diversi da quelli dell'attivazione: per
// PrivacyLab rinnovo della licenza sul portale, verifica annuale col
// cliente, aggiornamento dei documenti). Va nella sveglia di chi lavora
// quella voce; le date degli step le decidono le operative, la consegna è
// il giorno dell'anniversario.
//
// QUANDO NASCE (una volta sola per anniversario, finestra di 30 giorni):
//   · voce dentro un contratto che continua oltre l'anniversario → 30
//     giorni prima (il contratto va avanti, il rinnovo è sicuro)
//   · anniversario alla fine del contratto → quando la Proprietà risponde
//     «non ha disdetto» nella coda decisioni, oppure dopo il rinnovo del
//     contratto (automatico o a mano), che sposta la fine più avanti
//   · voce senza contratto a scadenza → alla risposta «non ha disdetto»,
//     oppure all'anniversario se nessuno ha risposto
//   · disdetta (del contratto o della voce) → mai
import { fineContratto, statoPreventivo, type PreventivoInviato } from "@/lib/archivio-preventivi-store";
import { periodoDi } from "@/lib/periodo-voce";
import type { RigaPreventivo } from "@/lib/preventivo-store";
import type { Lavoro, NuovoLavoro } from "@/lib/lavori-store";
import type { Servizio } from "@/lib/servizi-store";

const GIORNO = 86_400_000;
export const GIORNI_PRIMA_RINNOVO = 30;

export const isoGiorno = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
const giorniDa = (d: Date, oggi: Date) => {
  const a = new Date(oggi);
  a.setHours(0, 0, 0, 0);
  const b = new Date(d);
  b.setHours(0, 0, 0, 0);
  return Math.round((b.getTime() - a.getTime()) / GIORNO);
};

export type RinnovoDaCreare = {
  p: PreventivoInviato;
  riga: RigaPreventivo;
  anniversario: Date;
  /** aaaa-mm-gg: lega il lavoro a QUEL rinnovo */
  rinnovoDel: string;
};

/** Gli anniversari di una voce annuale vicini a oggi (30 giorni indietro e
 *  avanti), escluso l'inizio: è l'attivazione, che ha già il suo lavoro. */
function anniversariVicini(inizio: Date, oggi: Date): Date[] {
  const out: Date[] = [];
  for (let n = 1; n < 100; n++) {
    const x = new Date(inizio);
    x.setMonth(x.getMonth() + 12 * n);
    const g = giorniDa(x, oggi);
    if (g > GIORNI_PRIMA_RINNOVO) break;
    if (g >= -GIORNI_PRIMA_RINNOVO) out.push(x);
  }
  return out;
}

export function rinnoviDaCreare(
  preventivi: PreventivoInviato[],
  lavori: Lavoro[],
  oggi: Date = new Date(),
): RinnovoDaCreare[] {
  const gia = new Set(
    lavori
      .filter((l) => l.rinnovoDel)
      .map((l) => `${l.preventivoId}|${l.rigaId}|${l.rinnovoDel}`),
  );
  const out: RinnovoDaCreare[] = [];
  for (const p of preventivi) {
    if (statoPreventivo(p) !== "accettato") continue;
    const fine = fineContratto(p);
    for (const r of p.righe) {
      if (!r.id) continue;
      const per = periodoDi(p, r, oggi);
      if (per.ogni !== "anno" || !per.inizio) continue;
      const disdettaVoce = r.periodo?.disdettaDal ? new Date(r.periodo.disdettaDal) : null;
      for (const a of anniversariVicini(per.inizio, oggi)) {
        const rinnovoDel = isoGiorno(a);
        if (gia.has(`${p.id}|${r.id}|${rinnovoDel}`)) continue;
        if (disdettaVoce && a >= disdettaVoce) continue;
        const g = giorniDa(a, oggi);
        let si = false;
        if (fine) {
          if (a.getTime() < fine.getTime() - GIORNO) si = g <= GIORNI_PRIMA_RINNOVO; // dentro il contratto
          else if (a.getTime() <= fine.getTime() + 31 * GIORNO)
            // alla fine del contratto: solo se confermato (il rinnovo vero
            // sposta la fine e ricade nel caso di sopra)
            si = !p.disdettaAt && p.confermaRinnovo?.perFine === isoGiorno(fine);
        } else {
          const esito = r.periodo?.esiti?.find((e) => e.domanda === "disdetta" && e.perData === rinnovoDel);
          si = esito ? esito.esito === "confermato" : g <= 0;
        }
        if (si) out.push({ p, riga: r, anniversario: a, rinnovoDel });
      }
    }
  }
  return out;
}

/** Gli step del rinnovo di un prodotto: quelli della sua scheda, oppure
 *  uno solo che dice cosa rinnovare. */
export function stepDelRinnovo(nome: string, scritti: string[] | undefined): string[] {
  const s = (scritti ?? []).map((x) => x.trim()).filter(Boolean);
  return s.length ? s : [`Rinnovare «${nome}»`];
}

/** Il lavoro di rinnovo, pronto per addLavoro: stesso cliente, stessa voce,
 *  le persone che lavorano già quella voce, consegna all'anniversario. */
export function lavoroDiRinnovo(
  x: RinnovoDaCreare,
  lavori: Lavoro[],
  servizio: Servizio | undefined,
): NuovoLavoro {
  const suoi = lavori
    .filter((l) => l.preventivoId === x.p.id && l.rigaId === x.riga.id)
    .sort((a, b) => (b.createdAt ?? "").localeCompare(a.createdAt ?? ""));
  const chi = suoi.find((l) => l.assegnatiA?.length);
  const nome = x.riga.nome;
  return {
    titolo: `Rinnovo ${nome} ${x.anniversario.getFullYear()}`,
    cliente: x.p.cliente,
    clienteId: x.p.contattoId,
    capability: suoi[0]?.capability ?? "marketing",
    assegnatiA: chi?.assegnatiA,
    assegnatiNomi: chi?.assegnatiNomi,
    stato: "da_fare",
    preventivoId: x.p.id,
    servizioCodice: x.riga.codice,
    rigaId: x.riga.id,
    quantita: x.riga.quantita,
    numeroPezzo: 1,
    pezziTotali: 1,
    rinnovoDel: x.rinnovoDel,
    // la consegna: il giorno in cui scade (le date degli step le decidono le operative)
    scadenza: new Date(x.anniversario.getFullYear(), x.anniversario.getMonth(), x.anniversario.getDate(), 12).toISOString(),
    gruppoId: servizio?.gruppoId ?? suoi[0]?.gruppoId,
    specializzazioni: servizio?.specializzazioni ?? suoi[0]?.specializzazioni,
    sezioni: [
      {
        id: crypto.randomUUID(),
        nome: "Rinnovo",
        step: stepDelRinnovo(servizio?.nome ?? nome, servizio?.stepRinnovo).map((testo) => ({
          id: crypto.randomUUID(),
          testo,
          fatto: false,
        })),
      },
    ],
  };
}
