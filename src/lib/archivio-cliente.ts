"use client";

// IL PONTE VERSO L'ARCHIVIO CLIENTI — quando un preventivo passa ad
// «Accettato SÌ», da qui parte la chiamata che fa nascere su SharePoint
// la cartella del cliente (copia del modello «A) Standard Cliente») con
// dentro, in Condivisa/Documenti:
//   · la SCHEDA D'ORDINE (i servizi dell'offerta, senza prezzi)
//   · il CONTRATTO compilato in PDF
// NIENTE PREZZI IN AUTOMATICO (scelta dell'utente): la parte economica
// se la scarica lui col «PDF unico» e la archivia a mano. Anche i report
// restano manuali. Risponde con una frase pronta da mostrare a video.
// LA CARTELLA COLLEGATA (13/10/2026): si usa quella che l'azienda si
// ricorda, qualunque nome abbia; se non c'è e su SharePoint ce ne sono di
// SIMILI non si crea niente e si sceglie (il caso Canobbio).
import { RICORRENZE, RIC_LABELS } from "@/lib/preventivo-store";
import {
  getInviato,
  segnaArchiviato,
  type PreventivoInviato,
} from "@/lib/archivio-preventivi-store";
import { getContatto, collegaCartellaSp } from "@/lib/contatti-store";
import { avvisaCollegamenti } from "@/lib/avvisi-collegamenti";

export type CartellaArchivio = { id: string; nome: string; url?: string };

/** L'esito da mostrare. Con `simili` il CRM non ha creato niente: su
 *  SharePoint ci sono cartelle che somigliano al cliente e si sceglie;
 *  `rifai` riparte con quella scelta o con una nuova. */
export type EsitoArchivio = {
  testo: string;
  simili?: CartellaArchivio[];
  rifai?: (scelta: {
    cartellaId?: string;
    nuova?: boolean;
  }) => Promise<EsitoArchivio>;
};

export async function archiviaClienteAccettato(
  p: PreventivoInviato,
  numero?: number,
  scelta: { cartellaId?: string; nuova?: boolean } = {},
): Promise<EsitoArchivio> {
  const testo = (t: string): EsitoArchivio => ({ testo: t });
  // UNA VOLTA SOLA (24/10/2026, fase 0 del checkup): se la cartella era
  // già stata preparata, scheda d'ordine e contratto restano come sono —
  // magari li si è già sistemati o firmati. La scelta fatta a mano fra le
  // cartelle simili (`scelta`) invece si fa sempre.
  const gia = getInviato(p.id)?.archiviatoAt ?? p.archiviatoAt;
  if (gia && !scelta.cartellaId && !scelta.nuova)
    return testo(
      `📂 La cartella del cliente su SharePoint era già pronta dal ${new Date(gia).toLocaleDateString("it-IT")}: scheda d'ordine e contratto non li riscrivo.`,
    );
  const azienda = getContatto(p.contattoId);
  try {
    const numeroTxt = numero
      ? `PREV-${String(numero).padStart(4, "0")}`
      : undefined;

    // la SCHEDA D'ORDINE: voci senza la parte economica. Segue la stessa
    // scelta del preventivo: con i raggruppamenti per pagamento, oppure
    // tutte le voci di seguito senza titoli (21/09/2026).
    const perScheda = (r: (typeof p.righe)[number]) => ({
      nome: r.nome,
      descrizione: r.descrizione || undefined,
      codice: r.codice,
      // il codice di riferimento ha una riga sua nel PDF
      riferimento: r.codiceRiferimento?.trim() || undefined,
      quantita: String(r.quantita),
    });
    const sezioni = p.senzaRaggruppamenti
      ? [{ titolo: "", righe: p.righe.map(perScheda) }]
      : RICORRENZE.map((ric) => {
          const righe = p.righe.filter((r) => r.ricorrenza === ric);
          if (righe.length === 0) return null;
          return { titolo: RIC_LABELS[ric], righe: righe.map(perScheda) };
        }).filter((s) => s !== null);

    // il CONTRATTO: il tipo lo sceglie il Pagamento (canoni → Rateale)
    const rateale = p.righe.some((r) => r.ricorrenza !== "una_tantum");

    const risposta = await fetch("/api/archivio/accettato", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        cliente: p.cliente,
        cartellaId: scelta.cartellaId ?? azienda?.cartellaSpId,
        nuova: scelta.nuova,
        preventivo: {
          numero: numeroTxt,
          numeroVecchio: p.numeroVecchio || undefined,
          cliente: p.cliente,
          clientePiva: azienda?.partitaIva?.trim() || undefined,
          dataTxt: new Date(p.data).toLocaleDateString("it-IT"),
          scadenzaTxt: p.scadenza
            ? new Date(p.scadenza).toLocaleDateString("it-IT")
            : undefined,
          sezioni,
        },
        contratto: {
          tipo: rateale ? "rateale" : "una_tantum",
          numero: numero ?? 0,
          mesi: p.durataMesi ?? 12,
          dataInvio: p.inviatoAt ?? p.data,
          dataOfferta: p.data,
        },
      }),
    });
    const j = await risposta.json().catch(() => null);
    if (!j?.ok) {
      return testo(
        `⚠️ Archivio SharePoint: ${j?.errore ?? "qualcosa non ha risposto"}.`,
      );
    }

    // NESSUNA CARTELLA COL NOME ESATTO, MA CE NE SONO DI SIMILI: non si è
    // creato né depositato niente. Si sceglie qui, e lo sa anche la
    // Proprietà.
    if (Array.isArray(j.daScegliere)) {
      const simili = j.daScegliere as CartellaArchivio[];
      const quali = simili.map((c) => `«${c.nome}»`).join(", ");
      avvisaCollegamenti({
        chiave: `accettato-senza-cartella:${p.id}`,
        tipo: "preventivo",
        testo: `Preventivo accettato di «${p.cliente}»: su SharePoint non c'è la sua cartella, ma ce ${simili.length === 1 ? "n'è una simile" : "ne sono di simili"} (${quali}). Va scelta: per ora non è stato creato né depositato niente.`,
        href: `/preventivi?apri=${p.id}`,
      });
      return {
        testo: `⚠️ Su SharePoint non c'è la cartella «${p.cliente}», ma ce ${simili.length === 1 ? "n'è una simile" : "ne sono di simili"}. Non ho creato niente: è una di queste?`,
        simili,
        rifai: (s) => archiviaClienteAccettato(p, numero, s),
      };
    }

    // la cartella usata resta collegata all'azienda per sempre
    const cartella = j.cartella as CartellaArchivio | undefined;
    if (cartella) collegaCartellaSp(p.contattoId, cartella);
    // da qui in poi non si riscrive più
    segnaArchiviato(p.id);

    const pezzi = ["scheda d'ordine", j.contrattoOk ? "contratto" : null]
      .filter(Boolean)
      .join(" + ");
    const dove = j.cartellaCreata
      ? "Creata su SharePoint la cartella del cliente"
      : "Cartella del cliente già su SharePoint";
    const nome =
      cartella?.nome && cartella.nome !== p.cliente ? ` «${cartella.nome}»` : "";
    const avvisi = (j.avvisi as string[] | undefined)?.length
      ? ` ⚠️ ${j.avvisi.join(" · ")}`
      : "";
    return testo(`📂 ${dove}${nome}: dentro ${pezzi}.${avvisi}`);
  } catch {
    return testo(
      "⚠️ Archivio SharePoint non raggiungibile: la cartella non è stata creata.",
    );
  }
}
