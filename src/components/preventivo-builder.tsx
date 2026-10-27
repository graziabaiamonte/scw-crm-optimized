"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  Trash2,
  Plus,
  FileDown,
  Eraser,
  Check,
  Link2,
  X,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { nomeFileOfferta } from "@/lib/preventivo-pdf";
import { useRole } from "@/components/role-context";
import { useSconti } from "@/lib/sconti-store";
import { useContatti, addContatto, getContatto } from "@/lib/contatti-store";

/** Il nome di oggi dell'azienda (vuoto se non c'è). */
const nomeAziendaViva = (id?: string) => {
  const a = getContatto(id);
  return a ? (a.azienda || a.nome || "").trim() : "";
};
import { BottoneSalva, AvvisoCampo } from "@/components/bottone-salva";
import { DomandaMotivo, ModificaInAttesa, StoricoCommessa } from "@/components/storico-commessa";
import { PeriodoDellaVoce } from "@/components/periodo-voce";
import { AvanzamentoCommessa } from "@/components/avanzamento-commessa";
import { CostiCommessa } from "@/components/costi-commessa";
import {
  cambiamentiDaSalvare,
  registraRevisione,
  proponiRevisione,
  decidiRevisione,
  differenzeDellaProposta,
  inAttesaDi,
  useRevisioni,
  type Differenza,
  type MotivoRevisione,
  type Revisione,
} from "@/lib/revisioni-store";
import { addNotifica } from "@/lib/notifiche-store";
import {
  modalitaPer,
  ricorrenzeDi,
  testoModalita,
  useModalitaPagamento,
} from "@/lib/modalita-pagamento-store";
import { elencoTeam } from "@/lib/team-store";
import type { EsitoCompleta, PreventivoInviato } from "@/lib/archivio-preventivi-store";
import { useGruppi } from "@/lib/gruppi-store";
import { useChiSei } from "@/lib/team-store";
import { ComboRicerca } from "@/components/combo-ricerca";
import {
  AssegnatoA,
  useAssegnatoIniziale,
  avvisaAssegnati,
} from "@/components/assegnato-a";
import { ScegliServizio } from "@/components/scegli-servizio";
import { ObiettiviDelCliente } from "@/components/obiettivi-preventivo";
import { PrivacyDelCliente } from "@/components/privacy-preventivo";
import { eSito, eSitoNuovo, ID_RESTYLING, licenzaDelCliente, propostePrivacy } from "@/lib/privacy-preventivo";
import { useServizi, ricorrenteMensileDi } from "@/lib/servizi-store";
import {
  usePreventivo,
  addRiga,
  aggiornaRiga,
  setQuantita,
  removeRiga,
  setRicorrenzaRiga,
  collegaContatto,
  setSconto,
  setScadenza,
  setDurataMesi,
  setSenzaRaggruppamenti,
  setCondizioniPagamento,
  setObiettivi,
  setIdArchivio,
  resetPreventivo,
  totaliPreventivo,
  totaleRiga,
  ivaDi,
  ALIQUOTE_IVA,
  setScontoRiga,
  setScontoPersonalizzato,
  SCONTO_PERSONALIZZATO,
  pctScontoFinale,
  RICORRENZE,
  RIC_LABELS,
  imponibileRiga,
  totaliPerRicorrenza,
  validitaOfferta,
  caricaPreventivo,
  setModalitaPagamento,
  type Ricorrenza,
  type RigaPreventivo,
} from "@/lib/preventivo-store";
import { useNumeri } from "@/lib/progressivi-store";
import { useImpostazioni } from "@/lib/impostazioni-store";
import {
  archiviaClienteAccettato,
  type EsitoArchivio as EsitoArchivioTipo,
} from "@/lib/archivio-cliente";
import { EsitoArchivio } from "@/components/esito-archivio";
import { ScadenzaDelContratto } from "@/components/avvisi-scadenza-contratti";
import {
  AvvisoAziendeSimili,
  useControlloDoppioni,
} from "@/components/avviso-aziende-simili";
import {
  archiviaPreventivo,
  updateInviato,
  getInviato,
  useArchivioPreventivi,
  cambiaStatoPreventivo,
  ostacoloALasciareAccettato,
  ostacoloAdAccettare,
  completaProgettiDiPreventivo,
  statoPreventivo,
  scadenzaDi,
  STATI_PREVENTIVO,
  STATO_PREV_LABELS,
  STATO_PREV_BADGE,
  type StatoPreventivo,
} from "@/lib/archivio-preventivi-store";

const euro = (n: number) =>
  n.toLocaleString("it-IT", { style: "currency", currency: "EUR" });
// un numero scritto all'italiana (1,91) → 1.91; vuoto o non numero → null
const numIt = (v: string) => {
  const n = Number(v.replace(",", "."));
  return v.trim() === "" || Number.isNaN(n) ? null : n;
};


export function PreventivoBuilder() {
  const { role } = useRole();
  const vedePrezzi = role !== "operativo"; // il preventivista non vede i prezzi
  const prev = usePreventivo();
  const sconti = useSconti();

  // dall'anagrafica Sconti, oppure scritto a mano («Personalizzato»)
  const pct = pctScontoFinale(prev, sconti);
  const personalizzato = prev.scontoId === SCONTO_PERSONALIZZATO;
  // la percentuale come la scrive un italiano: 1,91 e non 1.91
  const pctTxt = String(pct).replace(".", ",");
  const totali = totaliPreventivo(prev.righe, pct);
  const presenti = RICORRENZE.filter((x) =>
    prev.righe.some((r) => r.ricorrenza === x),
  );
  // pannello di ricerca dei prodotti/servizi da inserire
  const [ricerca, setRicerca] = useState(false);
  const contatti = useContatti();

  const vuoto = prev.righe.length === 0;
  // UN RIFERIMENTO, UNA VOCE SOLA (21/09/2026, richiesta dell'utente).
  // I riferimenti servono al cliente per capire, voce per voce, quale
  // problema dell'analisi quel servizio risolve — e decidere se farlo o
  // no. Lo stesso codice su due righe manda all'aria proprio quello. Qui
  // non si blocca niente: si avvisa in rosso e si segnano le righe.
  const rifDoppi = useMemo(() => {
    const dove = new Map<string, { codice: string; voci: string[] }>();
    for (const r of prev.righe) {
      // lo stesso codice scritto due volte sulla stessa riga non è un
      // doppione: la riga è una sola
      const giaQui = new Set<string>();
      for (const c of codiciRiferimento(r.codiceRiferimento)) {
        const k = c.toUpperCase();
        if (giaQui.has(k)) continue;
        giaQui.add(k);
        const v = dove.get(k) ?? { codice: c, voci: [] };
        v.voci.push(r.nome || r.codice);
        dove.set(k, v);
      }
    }
    return [...dove.values()].filter((v) => v.voci.length > 1);
  }, [prev.righe]);
  const rifDoppiCodici = useMemo(
    () => new Set(rifDoppi.map((v) => v.codice.toUpperCase())),
    [rifDoppi],
  );
  // SERVIZI CHE SI RIPETONO OGNI MESE: la durata non è un dettaglio, è il
  // numero di giri mensili che nasceranno per gli operativi. Se manca, va
  // detto qui e non scoperto dopo.
  const servizi = useServizi();
  const ricorrentiInPreventivo = prev.righe.filter((r) => {
    const s = servizi.find((x) => x.codice === r.codice);
    return s ? ricorrenteMensileDi(s) : false;
  });
  const durataMancante =
    ricorrentiInPreventivo.length > 0 && !prev.durataMesi;
  // I MESI SI SCRIVONO SOLO SE CONTANO (28/08/2026, richiesta utente):
  // il campo resta BLOCCATO finche' nel preventivo non c'e' qualcosa che
  // dura nel tempo, cosi' nessuno scrive un numero che non fara' niente.
  // Due casi lo sbloccano, e sono diversi:
  //  - un prodotto con l'interruttore «Si ripete ogni mese» → i mesi
  //    diventano i GIRI mensili degli operativi;
  //  - una voce a CANONE (pagamento diverso da una tantum) → i mesi vanno
  //    nella durata del CONTRATTO (la zona verde del modello), anche se
  //    di lavoro mensile non ce n'e' (un canone di hosting, per dire).
  const canoniInPreventivo = prev.righe.filter(
    (r) => r.ricorrenza !== "una_tantum",
  );
  const durataServe =
    ricorrentiInPreventivo.length > 0 || canoniInPreventivo.length > 0;
  // se il preventivo torna tutto una tantum, un numero rimasto li' dentro
  // finirebbe nel contratto senza motivo: si azzera da se'
  useEffect(() => {
    if (!durataServe && prev.durataMesi != null) setDurataMesi(null);
  }, [durataServe, prev.durataMesi]);
  const inviati = useArchivioPreventivi();
  const gruppi = useGruppi();
  const chiSei = useChiSei();
  const [assegnati, setAssegnati] = useState<string[]>(useAssegnatoIniziale());
  const [salvato, setSalvato] = useState(false);
  // le voci aggiunte a un preventivo GIÀ ACCETTATO (05/10/2026): quante
  // sono andate nella sveglia, oppure perché no
  const [esitoVoci, setEsitoVoci] = useState("");
  // 📸 la modifica di un preventivo GIÀ ACCETTATO (24/10/2026): prima di
  // salvare si chiede il motivo, e nasce una revisione della commessa
  const [domandaMotivo, setDomandaMotivo] = useState<Differenza[] | null>(null);
  // …e se il lavoro è già iniziato e non è la Proprietà a modificarlo, la
  // modifica va confermata (24/10/2026, passo 2)
  const [daConfermare, setDaConfermare] = useState(false);
  const revisioni = useRevisioni();
  // Il cliente è obbligatorio e va preso dall'anagrafica: se manca, invece di
  // non fare nulla il preventivo lo dice.
  const [errCliente, setErrCliente] = useState("");
  // la privacy (20/10/2026): cosa manca per salvare
  const [errPrivacy, setErrPrivacy] = useState("");
  const [nuovaAzienda, setNuovaAzienda] = useState(false);
  // 🔒 LA PRIVACY (20/10/2026): la licenza che il cliente ha già, se nel
  // preventivo c'è un nostro sito (vuole Elmo) e cosa manca per salvare
  const licenzaCliente = licenzaDelCliente(
    prev.clienteId,
    inviati,
    (p) => statoPreventivo(p) === "accettato",
    prev.idArchivio,
  );
  // un sito NUOVO nostro porta Elmo; un lavoro su un sito che c'è già
  // (restyling, modifiche, hosting… o l'obiettivo Restyling) fa chiedere
  // se il banner è a norma (20/10/2026)
  const conSito = prev.righe.some((r) => eSitoNuovo(r.codice));
  const conSitoEsistente =
    prev.righe.some(
      (r) => !eSitoNuovo(r.codice) && eSito(servizi.find((s) => s.codice === r.codice)?.categoria),
    ) || !!prev.obiettivi?.voci.some((v) => v.obiettivoId === ID_RESTYLING);
  const privacyMancante = () => {
    const { blocchi } = propostePrivacy(prev.obiettivi?.privacy ?? {}, {
      codici: prev.righe.map((r) => r.codice),
      conSito,
      conSitoEsistente: conSitoEsistente && !conSito,
      licenzaCliente: licenzaCliente?.taglia,
    });
    setErrPrivacy(blocchi.join(" "));
    if (blocchi.length && typeof window !== "undefined")
      document.getElementById("riquadro-privacy")?.scrollIntoView({ behavior: "smooth", block: "center" });
    return blocchi.length > 0;
  };
  const clienteMancante = () => {
    if (prev.clienteId) return false;
    setErrCliente(
      "Scegli il cliente dall'anagrafica (o crea l'azienda con «Nuova azienda»).",
    );
    if (typeof window !== "undefined")
      window.scrollTo({ top: 0, behavior: "smooth" });
    return true;
  };
  // Esito del passaggio ad "Accettato SÌ" (quanti progetti sono partiti)
  const [esitoProgetti, setEsitoProgetti] = useState("");
  // Esito dell'archivio SharePoint (cartella del cliente creata/riusata)
  const [esitoArchivio, setEsitoArchivio] = useState<EsitoArchivioTipo | null>(null);
  // Il record d'archivio che stiamo modificando (se il preventivo è salvato)
  const inArchivio = inviati.find((p) => p.id === prev.idArchivio);
  // Il numero progressivo (PREV-0003): finisce nel contratto e nel PDF unico.
  const perNumeri = useMemo(
    () => inviati.map((p) => ({ id: p.id, createdAt: p.data })),
    [inviati],
  );
  const numeri = useNumeri("preventivi", perNumeri);
  // IL PDF UNICO preventivo+contratto (sbloccato dalla scrittura SharePoint)
  const [pdfUnicoLavora, setPdfUnicoLavora] = useState(false);
  const [pdfUnicoErr, setPdfUnicoErr] = useState("");

  // ── LE CONDIZIONI DI PAGAMENTO (21/09/2026) ──────────────────────────
  // Da dove arriva il testo, in ordine: quello dell'azienda in anagrafica,
  // altrimenti lo standard di casa. Quello che si vede nel riquadro è
  // sempre il testo DEL PREVENTIVO: il precompilato lo riempie una volta,
  // poi comanda quello che c'è scritto lì.
  const impostazioni = useImpostazioni();
  const daCliente = getContatto(prev.clienteId)?.condizioniPagamento?.trim() || "";
  const daStandard = impostazioni.condizioniPagamentoStandard?.trim() || "";
  const pagamentoTxt = prev.condizioniPagamento ?? "";
  // LE MODALITÀ DI PAGAMENTO (25/10/2026, fase 3, decisione D6): si sceglie
  // dalla tendina — quella su misura del cliente, poi lo standard — e il
  // testo del documento lo scrive il modello. Il testo libero resta solo
  // finché in Super Admin non c'è nessun modello.
  const modalita = useModalitaPagamento();
  const proposte = modalitaPer(modalita, prev.clienteId);
  // Il precompilato scatta solo su un preventivo che NON ha ancora né una
  // modalità né un suo testo. Cambiando preventivo riparte col cliente giusto.
  useEffect(() => {
    if (prev.modalitaId || prev.condizioniPagamento != null) return;
    const m = proposte[0];
    if (m) {
      setModalitaPagamento(m.id, testoModalita(m, ricorrenzeDi(prev.righe)));
      return;
    }
    const testo = daCliente || daStandard;
    if (testo) setCondizioniPagamento(testo);
  }, [prev.modalitaId, prev.condizioniPagamento, proposte, daCliente, daStandard]);
  // IL TESTO SEGUE LE VOCI (27/10/2026): aggiungendo o togliendo un canone,
  // il testo della modalità scelta si riscrive con le parti giuste
  const tipiVoci = [...ricorrenzeDi(prev.righe)].sort().join(",");
  const giaAccettato = !!inArchivio && statoPreventivo(inArchivio) === "accettato";
  useEffect(() => {
    // un preventivo già accettato tiene il testo mandato al cliente
    if (giaAccettato) return;
    const m = modalita.find((x) => x.id === prev.modalitaId);
    if (!m) return;
    const testo = testoModalita(m, new Set(tipiVoci.split(",").filter(Boolean)));
    if (testo !== prev.condizioniPagamento) setModalitaPagamento(m.id, testo);
  }, [tipiVoci, prev.modalitaId, prev.condizioniPagamento, modalita, giaAccettato]);

  const scaricaPdfUnico = async () => {
    if (!inArchivio) return;
    // senza le condizioni di pagamento non si esporta: il documento
    // uscirebbe senza dire come e quando si paga
    if (!pagamentoTxt.trim()) {
      setPdfUnicoErr(
        "Mancano le diciture di pagamento: mettile in Super Admin o sull'anagrafica dell'azienda.",
      );
      return;
    }
    setPdfUnicoErr("");
    setPdfUnicoLavora(true);
    try {
      // Le tabelle del PDF: righe già FORMATTATE qui (stesse funzioni della
      // stampa), il server le disegna soltanto — niente conti doppi.
      //
      // SENZA RAGGRUPPAMENTI (21/09/2026, scelta di questo preventivo): una
      // sezione sola, senza titolo, con tutte le voci nell'ordine in cui
      // stanno nel preventivo. Il PDF, vedendo il titolo vuoto, non annuncia
      // niente e le stampa di seguito.
      const senza = !!prev.senzaRaggruppamenti;
      const perPdf = (r: (typeof prev.righe)[number]) => ({
        nome: r.nome,
        descrizione: r.descrizione || undefined,
        codice: r.codice,
        // il codice di riferimento ha una riga sua nel PDF
        riferimento: r.codiceRiferimento?.trim() || undefined,
        quantita: String(r.quantita),
        prezzo: r.prezzoNetto != null ? euro(r.prezzoNetto) : "-",
        sconto: r.scontoPct ? `-${r.scontoPct}%` : "-",
        iva: `${ivaDi(r)}%`,
        subtot: r.prezzoNetto != null ? euro(imponibileRiga(r)) : "-",
      });
      const sezioni = senza
        ? [{ titolo: "", righe: prev.righe.map(perPdf) }]
        : RICORRENZE.map((ric) => {
        const righe = prev.righe.filter((r) => r.ricorrenza === ric);
        if (righe.length === 0) return null;
        return {
          titolo: RIC_LABELS[ric],
          righe: righe.map((r) => ({
            nome: r.nome,
            descrizione: r.descrizione || undefined,
            codice: r.codice,
            // il codice di riferimento ha una riga sua nel PDF
            riferimento: r.codiceRiferimento?.trim() || undefined,
            quantita: String(r.quantita),
            prezzo: r.prezzoNetto != null ? euro(r.prezzoNetto) : "-",
            sconto: r.scontoPct ? `-${r.scontoPct}%` : "-",
            iva: `${ivaDi(r)}%`,
            subtot: r.prezzoNetto != null ? euro(imponibileRiga(r)) : "-",
          })),
        };
      }).filter((s) => s !== null);
      const perRic = totaliPerRicorrenza(prev.righe);
      // senza raggruppamenti il riepilogo è una riga sola, senza modalità:
      // imponibile, IVA e totale di tutto il preventivo
      const tuttoIntero = totaliPreventivo(prev.righe, pct);
      const riepilogo = senza
        ? [
            {
              modalita: "",
              imponibile: euro(tuttoIntero.imponibile),
              iva: euro(tuttoIntero.iva),
              totale: euro(tuttoIntero.totale),
            },
          ]
        : RICORRENZE.filter((x) => perRic[x] > 0).map((ric) => {
        const t = totaliPreventivo(
          prev.righe.filter((r) => r.ricorrenza === ric),
          pct,
        );
        return {
          modalita: RIC_LABELS[ric],
          imponibile: euro(t.imponibile),
          iva: euro(t.iva),
          totale: euro(t.totale),
        };
      });
      const n = numeri[inArchivio.id];
      // Il contratto si ricava dal PAGAMENTO (regola del 17/08): se c'è
      // anche un solo canone è il Rateale, altrimenti l'Una Tantum.
      const rateale = prev.righe.some((r) => r.ricorrenza !== "una_tantum");
      const risposta = await fetch("/api/contratti/pdf-unico", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          contratto: {
            tipo: rateale ? "rateale" : "una_tantum",
            numero: n ?? 0,
            mesi: prev.durataMesi ?? 12,
            dataInvio: inArchivio.inviatoAt ?? inArchivio.data,
            dataOfferta: inArchivio.data,
          },
          preventivo: {
            numero: n ? `PREV-${String(n).padStart(4, "0")}` : undefined,
            numeroVecchio: inArchivio.numeroVecchio || undefined,
            cliente: nomeAziendaViva(prev.clienteId) || prev.cliente || undefined,
            // la partita IVA del cliente, se sta nella sua anagrafica
            clientePiva: getContatto(prev.clienteId)?.partitaIva?.trim() || undefined,
            dataTxt: new Date(inArchivio.data).toLocaleDateString("it-IT"),
            // regola di casa: ogni offerta vale 15 giorni dall'emissione
            validitaTxt: validitaOfferta(inArchivio.data).toLocaleDateString("it-IT"),
            scadenzaTxt: prev.scadenza
              ? new Date(prev.scadenza).toLocaleDateString("it-IT")
              : undefined,
            sezioni,
            colImponibile:
              pct > 0 ? `Imponibile (sconto -${pctTxt}%)` : "Imponibile",
            riepilogo,
            totaleTxt: euro(totaliPreventivo(prev.righe, pct).totale),
            // il riquadro «Pagamento» in fondo al documento
            pagamentoTxt: pagamentoTxt.trim() || undefined,
          },
        }),
      });
      if (!risposta.ok) {
        const j = await risposta.json().catch(() => null);
        setPdfUnicoErr(
          j?.errore ?? `Il PDF unico non è uscito (errore ${risposta.status}).`,
        );
        return;
      }
      const blob = await risposta.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      // col nome dell'azienda: in una cartella Scaricati piena, «Offerta
      // n. 12» non dice a chi è
      a.download = `${nomeFileOfferta(n, prev.cliente, "preventivo e contratto")}.pdf`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
    } catch {
      setPdfUnicoErr("Il server non risponde: riprova.");
    } finally {
      setPdfUnicoLavora(false);
    }
  };
  // Dati del preventivo così come vanno in archivio.
  const daArchiviare = () => ({
    // il nome si prende DALL'AZIENDA (13/10/2026): un preventivo aperto
    // prima di una rinomina non rimette più il nome vecchio
    cliente:
      nomeAziendaViva(prev.clienteId) || prev.cliente || "(cliente non indicato)",
    contattoId: prev.clienteId,
    righe: prev.righe,
    scontoPct: pct,
    // scritto a mano: in archivio resta solo la percentuale
    scontoId: personalizzato ? undefined : prev.scontoId || undefined,
    scadenza: prev.scadenza,
    durataMesi: prev.durataMesi,
    assegnatiA: assegnati,
    // come va impaginato il documento: viaggia col preventivo
    senzaRaggruppamenti: prev.senzaRaggruppamenti || undefined,
    // le condizioni di pagamento sono fotografate qui: cambiare domani lo
    // standard di casa non riscrive i preventivi già fatti
    condizioniPagamento: pagamentoTxt.trim() || undefined,
    // la modalità di pagamento della tendina (25/10/2026, fase 3)
    modalitaId: prev.modalitaId,
    // gli obiettivi del cliente (18/10/2026)
    obiettivi: prev.obiettivi?.voci.length || prev.obiettivi?.privacy ? prev.obiettivi : undefined,
  });

  // Salva senza inviare: il preventivo compare in elenco come BOZZA.
  const salva = () => {
    if (clienteMancante()) return;
    if (privacyMancante()) return;
    // GIÀ ACCETTATO E CAMBIATO (voci, quantità, prezzi, sconti, durata,
    // nomi): prima il motivo. Le descrizioni e i testi non chiedono niente.
    if (inArchivio && statoPreventivo(inArchivio) === "accettato") {
      const d = daArchiviare();
      const diff = cambiamentiDaSalvare(inArchivio.id, inArchivio, {
        righe: d.righe,
        durataMesi: d.durataMesi,
        scontoPct: d.scontoPct,
      });
      if (diff.length > 0) {
        const serveConferma = !proprieta && !!ostacoloALasciareAccettato(inArchivio);
        // una modifica alla volta: la prossima dopo che la Proprietà ha deciso
        const gia = inAttesaDi(revisioni, inArchivio.id);
        if (serveConferma && gia) {
          setEsitoVoci(
            `⏳ C'è già una modifica in attesa di conferma (di ${gia.creatoDaNome ?? "?"}): la prossima si potrà mandare dopo che la Proprietà ha deciso.`,
          );
          return;
        }
        setDaConfermare(serveConferma);
        setDomandaMotivo(diff);
        return;
      }
    }
    salvaDavvero();
  };
  // chi è della Proprietà: conferma le modifiche e le sue valgono subito
  const proprieta = role === "admin";
  const testoSveglia = (e: EsitoCompleta, prima: string) => {
    const pezzi = [
      e.nati > 0 ? `${e.nati} ${e.nati === 1 ? "progetto nuovo" : "progetti nuovi"}` : "",
      (e.rinominati ?? 0) > 0 ? `${e.rinominati} ${e.rinominati === 1 ? "progetto rinominato" : "progetti rinominati"}` : "",
      e.aggiunti > 0 ? `${e.aggiunti} ${e.aggiunti === 1 ? "mese aggiunto" : "mesi aggiunti"}` : "",
      e.tolti > 0 ? `${e.tolti} ${e.tolti === 1 ? "progetto tolto" : "progetti tolti"} (nessuno li aveva toccati)` : "",
      e.tenuti > 0 ? `${e.tenuti} ${e.tenuti === 1 ? "progetto tenuto perché già lavorato" : "progetti tenuti perché già lavorati"}` : "",
    ].filter(Boolean);
    if (e.ostacolo) return `${prima}, ma le voci nuove non sono andate nella sveglia. ${e.ostacolo}`;
    if (pezzi.length) return `${prima}. Sveglia aggiornata: ${pezzi.join(" · ")}.`;
    return prima === "Salvato" ? "" : `${prima}.`;
  };
  // la fine del contratto segue la durata nuova (08/10/2026)
  const fineSeDurataCambia = (p: PreventivoInviato, mesi: number | null | undefined) =>
    mesi && mesi !== p.durataMesi
      ? {
          contrattoFine: scadenzaDi(
            p.contrattoInizio ?? p.accettatoAt ?? new Date().toISOString(),
            mesi,
          ).toISOString(),
        }
      : {};
  const avvisa = (perIds: string[], testo: string, id: string) =>
    addNotifica({
      tipo: "preventivo",
      testo,
      daNome: chiSei?.nome,
      perIds: perIds.filter((x) => x && x !== chiSei?.id),
      href: `/preventivi?apri=${id}`,
    });
  // 🙋 LA PROPRIETÀ DECIDE sulla modifica in attesa (24/10/2026, passo 2)
  const confermaModifica = (rev: Revisione) => {
    if (!inArchivio || !rev.proposta) return;
    const prop = rev.proposta as Partial<PreventivoInviato>;
    const differenze = differenzeDellaProposta(rev, inArchivio);
    updateInviato(inArchivio.id, {
      ...prop,
      ...fineSeDurataCambia(inArchivio, prop.durataMesi),
    });
    decidiRevisione(rev.id, "valida", chiSei, differenze);
    const e = completaProgettiDiPreventivo(inArchivio.id);
    // l'editor riprende il preventivo com'è adesso
    const ora = getInviato(inArchivio.id);
    if (ora) caricaPreventivo({ ...ora, data: ora.destinazione ? ora.data : undefined });
    if (rev.creatoDaId)
      avvisa([rev.creatoDaId], `La tua modifica al preventivo di ${inArchivio.cliente} è stata confermata`, inArchivio.id);
    setEsitoVoci(testoSveglia(e, "✓ Modifica confermata"));
  };
  const rifiutaModifica = (rev: Revisione) => {
    if (!inArchivio) return;
    decidiRevisione(rev.id, "rifiutata", chiSei);
    if (rev.creatoDaId)
      avvisa([rev.creatoDaId], `La tua modifica al preventivo di ${inArchivio.cliente} non è stata confermata: il preventivo resta com'era`, inArchivio.id);
    setEsitoVoci("Modifica rifiutata: il preventivo resta com'era.");
  };
  const salvaDavvero = (motivo?: { tipo: MotivoRevisione; testo: string }) => {
    setDomandaMotivo(null);
    // com'era prima di salvare: serve alla revisione
    const primaDiSalvare = inArchivio;
    let id = prev.idArchivio;
    setEsitoVoci("");
    // LAVORO GIÀ INIZIATO E NON È LA PROPRIETÀ: il preventivo non cambia,
    // la modifica va in attesa e la Proprietà riceve l'avviso
    if (motivo && daConfermare && primaDiSalvare) {
      setDaConfermare(false);
      const rev = proponiRevisione({
        prima: primaDiSalvare,
        proposta: daArchiviare(),
        motivoTipo: motivo.tipo,
        motivo: motivo.testo,
        chi: chiSei,
      });
      if (rev) {
        avvisa(
          elencoTeam().filter((x) => x.ruolo === "admin").map((x) => x.id),
          `${chiSei?.nome ?? "Qualcuno"} chiede di modificare il preventivo accettato di ${primaDiSalvare.cliente}: va confermato`,
          primaDiSalvare.id,
        );
        setEsitoVoci("📨 Modifica mandata alla Proprietà: finché non la conferma valgono il preventivo e i progetti di adesso.");
      }
      return;
    }
    if (id) {
      // DURATA CAMBIATA SU UN CONTRATTO GIÀ ACCETTATO (08/10/2026): la fine
      // scritta segue (inizio + mesi nuovi), e con lei i giri
      updateInviato(id, {
        ...daArchiviare(),
        ...(inArchivio && statoPreventivo(inArchivio) === "accettato"
          ? fineSeDurataCambia(inArchivio, prev.durataMesi)
          : {}),
      });
      // la revisione della commessa, col motivo scelto
      const dopo = getInviato(id);
      if (motivo && primaDiSalvare && dopo)
        registraRevisione({
          prima: primaDiSalvare,
          dopo,
          motivoTipo: motivo.tipo,
          motivo: motivo.testo,
          chi: chiSei,
        });
      // GIÀ ACCETTATO: le voci nuove diventano subito progetti nella
      // sveglia; quelle che avevano già il loro progetto non si toccano
      if (inArchivio && statoPreventivo(inArchivio) === "accettato") {
        const e = completaProgettiDiPreventivo(id);
        setEsitoVoci(testoSveglia(e, "Salvato"));
      }
    } else {
      // primo salvataggio: nasce "Da finire" (lo stato si cambia in elenco).
      // Nessuna destinazione: non è ancora stato mandato a nessuno.
      const nuovo = archiviaPreventivo({
        ...daArchiviare(),
        stato: "da_finire",
      });
      id = nuovo.id;
      setIdArchivio(nuovo.id);
    }
    // Chi è in "Assegnato a" lo trova nella campana (prima l'avviso partiva
    // dai pulsanti "Invia", che non ci sono più). Nel testo c'è anche lo
    // STATO, così chi lo riceve capisce subito cosa deve farci: finirlo,
    // mandarlo, o niente perché è già accettato.
    const statoOra = inArchivio ? statoPreventivo(inArchivio) : "da_finire";
    avvisaAssegnati({
      ids: assegnati,
      gruppi,
      tipo: "preventivo",
      cosa: `preventivo per ${prev.cliente || "cliente"} (${prev.righe.length} voci) — ${STATO_PREV_LABELS[statoOra]}`,
      azione: prev.idArchivio ? "modificato" : "creato",
      href: `/preventivi?apri=${id}`,
      daId: chiSei?.id,
      daNome: chiSei?.nome,
    });
    setSalvato(true);
    window.setTimeout(() => setSalvato(false), 2500);
  };

  return (
    <section className="space-y-3 rounded-xl border border-slate-200 bg-white p-4">
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-sm font-semibold text-slate-800">
          Preventivo in composizione
          {prev.righe.length > 0 && (
            <span className="ml-2 rounded-full bg-slate-100 px-2 text-xs font-medium text-slate-500">
              {prev.righe.length}
            </span>
          )}
        </h2>
        {!vuoto && (
          <button
            type="button"
            onClick={resetPreventivo}
            className="inline-flex items-center gap-1 text-xs text-slate-400 hover:text-red-600"
          >
            <Eraser className="h-3.5 w-3.5" /> Svuota
          </button>
        )}
      </div>

      {/* 🙋 la modifica che aspetta la conferma della Proprietà (passo 2) */}
      {(() => {
        const rev = inArchivio ? inAttesaDi(revisioni, inArchivio.id) : undefined;
        return rev && inArchivio ? (
          <ModificaInAttesa
            rev={rev}
            differenze={differenzeDellaProposta(rev, inArchivio)}
            prezzi={vedePrezzi}
            puoDecidere={proprieta}
            onConferma={() => confermaModifica(rev)}
            onRifiuta={() => rifiutaModifica(rev)}
          />
        ) : null;
      })()}

      {/* Cliente — collegato a un'anagrafica (così parte la catena
          contatto → cliente → contratto → rinnovo) */}
      <div className="space-y-1.5">
        <span className="block text-xs font-medium text-slate-500">
          Cliente <span className="text-red-500">*</span>
        </span>
        {/* Si può scrivere per cercare il cliente, oltre a scorrere l'elenco */}
        {/* Si sceglie SOLO dall'anagrafica: se l'azienda non c'è, si crea al
            volo qui accanto e finisce comunque in anagrafica Aziende. */}
        <div className="flex flex-wrap items-center gap-2">
          <div className="min-w-56 flex-1">
            <ComboRicerca
              ariaLabel="Cliente"
              className="[&_button]:py-2 [&_input]:py-2"
              valore={prev.clienteId ?? ""}
              opzioni={contatti.map((c) => ({
                id: c.id,
                label: `${c.azienda || c.nome}${c.azienda && c.nome ? ` · ${c.nome}` : ""}`,
              }))}
              onChange={(id) => {
                const c = contatti.find((x) => x.id === id);
                if (c) {
                  collegaContatto(id, c.azienda || c.nome);
                  setErrCliente("");
                }
              }}
              etichettaVuoto="— Scegli l'azienda —"
              placeholder="Scrivi per cercare…"
            />
          </div>
          <button
            type="button"
            onClick={() => setNuovaAzienda((v) => !v)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
          >
            {nuovaAzienda ? (
              <>
                <X className="h-4 w-4" /> Annulla
              </>
            ) : (
              <>
                <Plus className="h-4 w-4" /> Nuova azienda
              </>
            )}
          </button>
        </div>
        {errCliente && (
          <p className="rounded-md bg-red-50 px-2 py-1 text-xs font-medium text-red-600">
            {errCliente}
          </p>
        )}
        {nuovaAzienda && (
          <NuovaAziendaLampo
            onCreata={(id, nome) => {
              collegaContatto(id, nome);
              setErrCliente("");
              setNuovaAzienda(false);
            }}
            onAnnulla={() => setNuovaAzienda(false)}
          />
        )}
        {prev.clienteId && !nuovaAzienda && (
          <p className="flex items-center gap-1.5 text-xs text-emerald-600">
            <Link2 className="h-3.5 w-3.5" /> Collegato all&apos;anagrafica
            {/* `ritorno` riporta QUI, sul preventivo aperto, quando esci
                dalla scheda dell'azienda */}
            <Link
              href={`/vendita/${prev.clienteId}?ritorno=${encodeURIComponent(
                "/preventivi?apri=" + (prev.idArchivio ?? "bozza"),
              )}`}
              className="text-slate-400 underline hover:text-slate-600"
            >
              apri la scheda
            </Link>
          </p>
        )}

        <div className="grid gap-3 sm:grid-cols-2">
          {/* IL NUMERO DI PRIMA (02/09/2026): caricando i preventivi vecchi,
              quelli avevano già una numerazione e il cliente li conosce con
              QUELLA. Il numero nuovo lo fa il CRM da sé: questo si affianca,
              non lo sostituisce, e finisce nel PDF come «Vostro
              riferimento». Testo libero: le vecchie numerazioni erano di
              ogni forma («2019/42», «A-17»). */}
          {inArchivio && (
            <label className="block">
              <span className="mb-1 block text-xs font-medium text-slate-500">
                Numero del vecchio preventivo
                <span className="ml-1 font-normal text-slate-400">
                  · solo per quelli caricati dallo storico
                </span>
              </span>
              <input
                value={inArchivio.numeroVecchio ?? ""}
                onChange={(e) =>
                  updateInviato(inArchivio.id, {
                    numeroVecchio: e.target.value.trim() || undefined,
                  })
                }
                placeholder="Es. 2019/42"
                className="input"
              />
            </label>
          )}
          {/* Scadenza lavori: se accettato, i compiti andranno eseguiti ENTRO
              questa data (obbligatoria per generare i compiti operativi). */}
          <label className="block">
            <span className="mb-1 block text-xs font-medium text-slate-500">
              Scadenza esecuzione lavori
              {!prev.scadenza && (
                <span className="ml-1 font-normal text-amber-600">
                  · serve per accettare il preventivo
                </span>
              )}
            </span>
            <input
              type="date"
              value={prev.scadenza ? prev.scadenza.slice(0, 10) : ""}
              onChange={(e) =>
                setScadenza(
                  e.target.value ? new Date(e.target.value).toISOString() : "",
                )
              }
              className="input max-w-xs"
            />
            <span className="mt-0.5 block text-[11px] text-slate-400">
              È l'unica data del preventivo: vale come consegna per le voci
              una tantum e per le campagne. Sui canoni i giri partono dal mese
              in cui accetti e questa resta la scadenza dell'intero contratto.
            </span>
          </label>

          {/* Durata del contratto: è il numero che il contratto si porta
              dentro (la zona verde del modello Word). */}
          <label className="block">
            <span className="mb-1 block text-xs font-medium text-slate-500">
              Durata del contratto (mesi)
            </span>
            <input
              type="number"
              min={1}
              step={1}
              inputMode="numeric"
              disabled={!durataServe}
              placeholder={durataServe ? "es. 24" : "—"}
              title={
                durataServe
                  ? undefined
                  : "Si sblocca con una voce a canone o un prodotto che si ripete ogni mese"
              }
              value={prev.durataMesi ?? ""}
              onChange={(e) =>
                setDurataMesi(
                  e.target.value === "" ? null : Number(e.target.value),
                )
              }
              className={cn(
                "input max-w-xs",
                durataMancante && "border-amber-400 bg-amber-50",
                !durataServe &&
                  "cursor-not-allowed bg-slate-100 text-slate-400",
              )}
            />
            <span className="mt-0.5 block text-[11px] text-slate-400">
              {durataServe ? (
                <>
                  Quanti mesi dura l&apos;impegno: finisce nel contratto
                  {ricorrentiInPreventivo.length > 0
                    ? " ed è il numero di giri mensili che nascono per gli operativi."
                    : "."}
                </>
              ) : (
                <>
                  Bloccato: tutte le voci sono <strong>una tantum</strong>, i
                  mesi non avrebbero effetto. Si sblocca da sé con una voce a{" "}
                  <strong>canone</strong> o con un prodotto che ha
                  l&apos;interruttore «Si ripete ogni mese».
                </>
              )}
            </span>
            {durataMancante && (
              <span className="mt-1 block rounded-md bg-amber-50 px-2 py-1 text-[11px] font-medium text-amber-800">
                Serve la durata:{" "}
                {ricorrentiInPreventivo.length === 1
                  ? `«${ricorrentiInPreventivo[0].nome}» si ripete`
                  : `${ricorrentiInPreventivo.length} voci si ripetono`}{" "}
                ogni mese, e da questo numero nascono i piani mensili degli
                operativi. Senza, all&apos;accettazione nascerà un mese solo.
              </span>
            )}
          </label>
        </div>
      </div>

      {/* ── GLI OBIETTIVI DEL CLIENTE (18/10/2026): prima gli obiettivi,
          poi i prodotti che il CRM propone per raggiungerli ─────────── */}
      <ObiettiviDelCliente
        obiettivi={prev.obiettivi}
        codiciInPreventivo={prev.righe.map((r) => r.codice)}
        onCambia={setObiettivi}
        onAggiungi={(s) =>
          addRiga({
            codice: s.codice,
            nome: s.nome,
            ricorrenza: (s.ricorrenza as Ricorrenza) || "una_tantum",
            prezzoNetto: s.prezzoNetto ?? null,
            descrizione: s.descrizione,
          })
        }
      />

      {/* ── LA PRIVACY (20/10/2026): domande e prodotti PrivacyLab nella
          taglia del cliente ─────────────────────────────────────────── */}
      <div id="riquadro-privacy" className="space-y-1">
        {errPrivacy && (
          <p className="rounded-md bg-red-50 px-2 py-1 text-xs font-medium text-red-600">
            Non salvato. {errPrivacy}
          </p>
        )}
        <PrivacyDelCliente
          obiettivi={prev.obiettivi}
          codiciInPreventivo={prev.righe.map((r) => r.codice)}
          conSito={conSito}
          conSitoEsistente={conSitoEsistente}
          licenzaCliente={licenzaCliente}
          onCambia={(o) => {
            setObiettivi(o);
            setErrPrivacy("");
          }}
          onAggiungi={(s, quantita) => {
            addRiga(
              {
                codice: s.codice,
                nome: s.nome,
                ricorrenza: (s.ricorrenza as Ricorrenza) || "una_tantum",
                prezzoNetto: s.prezzoNetto ?? null,
                descrizione: s.descrizione,
              },
              quantita,
            );
            setErrPrivacy("");
          }}
        />
      </div>

      {/* ── LISTA PRODOTTI ─────────────────────────────────────────────── */}
      {vuoto ? (
        <div className="rounded-lg border border-dashed border-slate-200 px-4 py-6 text-center text-sm text-slate-400">
          Nessuna voce: aggiungila qui sotto con «+ Aggiungi nuova voce».
        </div>
      ) : (
        <>
          {rifDoppi.length > 0 && (
            <div className="rounded-lg bg-red-50 px-3 py-2 text-[11px] text-red-700">
              <p className="font-medium">
                Lo stesso riferimento è su più voci: chi legge il preventivo
                non capisce quale servizio risolve quale problema.
              </p>
              <ul className="mt-1 space-y-0.5">
                {rifDoppi.map((d) => (
                  <li key={d.codice}>
                    <span className="font-mono font-medium">{d.codice}</span>{" "}
                    su {d.voci.join(" · ")}
                  </li>
                ))}
              </ul>
            </div>
          )}
          <ul className="space-y-2">
            {prev.righe.map((r) => (
              <RigaVoce
                key={r.id ?? r.codice}
                r={r}
                vedePrezzi={vedePrezzi}
                sconti={sconti}
                rifDoppiCodici={rifDoppiCodici}
                periodo={
                  // 📅 il periodo della voce, solo sui preventivi accettati
                  inArchivio && r.id ? (
                    <PeriodoDellaVoce p={inArchivio} r={r} puoCorreggere={role === "admin"} />
                  ) : null
                }
              />
            ))}
          </ul>
        </>
      )}

      {/* Inserimento voci: si CERCANO nell'anagrafica Prodotti/Servizi */}
      {ricerca ? (
        <ScegliServizio
          vedePrezzi={vedePrezzi}
          giaInseriti={prev.righe.map((r) => r.codice)}
          onScelto={(s) =>
            addRiga({
              codice: s.codice,
              nome: s.nome,
              ricorrenza: (s.ricorrenza as Ricorrenza) || "una_tantum",
              prezzoNetto: s.prezzoNetto ?? null,
              descrizione: s.descrizione,
            })
          }
          onChiudi={() => setRicerca(false)}
        />
      ) : (
        <button
          type="button"
          onClick={() => setRicerca(true)}
          className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-3 py-2 text-sm font-medium text-white hover:bg-blue-700"
        >
          <Plus className="h-4 w-4" /> Aggiungi nuova voce
        </button>
      )}

      {/* CHIUSURA DEL PREVENTIVO — riquadro a parte, staccato dall'elenco
          delle voci: sconto finale e totali sono un'altra cosa. */}
      {!vuoto && (
        <div className="space-y-3 rounded-xl border border-slate-200 bg-slate-50/70 p-3">
          <span className="block text-xs font-semibold uppercase tracking-wide text-slate-500">
            Chiusura del preventivo
          </span>
          {/* Sconto FINALE su tutto (in più rispetto a quelli di riga) */}
          {vedePrezzi && (
            <div className="flex flex-wrap items-end gap-2">
              <label className="block">
                <span className="mb-1 block text-xs font-medium text-slate-500">
                  Sconto finale (su tutto il preventivo)
                </span>
                <select
                  value={prev.scontoId}
                  onChange={(e) => setSconto(e.target.value)}
                  className="input max-w-xs"
                >
                  <option value="">Nessuno</option>
                  {sconti.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.nome} (-{s.percentuale}%)
                    </option>
                  ))}
                  {/* PERCENTUALE LIBERA (10/09/2026, richiesta utente): una
                      cifra che in tendina non c'è, es. 1,91% */}
                  <option value={SCONTO_PERSONALIZZATO}>
                    Personalizzato… (scrivi la percentuale)
                  </option>
                </select>
              </label>
              {personalizzato && (
                <label className="block">
                  <span className="mb-1 block text-xs font-medium text-slate-500">
                    Percentuale (anche con la virgola)
                  </span>
                  <span className="flex items-center gap-1">
                    <input
                      type="text"
                      inputMode="decimal"
                      defaultValue={
                        prev.scontoPct != null ? String(prev.scontoPct).replace(".", ",") : ""
                      }
                      placeholder="es. 1,91"
                      aria-label="Sconto finale personalizzato in percentuale"
                      onChange={(e) => {
                        const n = numIt(e.target.value);
                        setScontoPersonalizzato(n == null ? undefined : n);
                      }}
                      className="input w-28 text-right"
                    />
                    <span className="text-sm text-slate-500">%</span>
                  </span>
                </label>
              )}
            </div>
          )}

          {/* Riepilogo per modalità di pagamento + totale da pagare */}
          {vedePrezzi ? (
            <div className="space-y-2">
              <div className="overflow-x-auto rounded-lg border border-slate-200">
                <table className="w-full text-sm">
                  <thead className="bg-slate-50 text-xs text-slate-500">
                    <tr>
                      <th className="px-3 py-2 text-left font-medium">
                        Modalità
                      </th>
                      <th className="px-3 py-2 text-right font-medium">
                        Imponibile{pct > 0 ? ` (-${pctTxt}%)` : ""}
                      </th>
                      <th className="px-3 py-2 text-right font-medium">IVA</th>
                      <th className="px-3 py-2 text-right font-medium">
                        Totale
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {presenti.map((ric) => {
                      const t = totaliPreventivo(
                        prev.righe.filter((r) => r.ricorrenza === ric),
                        pct,
                      );
                      return (
                        <tr key={ric} className="border-t border-slate-100">
                          <td className="px-3 py-2 text-slate-600">
                            {RIC_LABELS[ric]}
                          </td>
                          <td className="px-3 py-2 text-right">
                            {euro(t.imponibile)}
                          </td>
                          <td className="px-3 py-2 text-right text-slate-500">
                            {euro(t.iva)}
                          </td>
                          <td className="px-3 py-2 text-right font-semibold">
                            {euro(t.totale)}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                  {/* LA RIGA DEL TOTALE (31/08/2026): imponibile, IVA e
                      totale di tutto il preventivo, sotto le modalita'. */}
                  <tfoot>
                    <tr className="border-t-2 border-slate-300 bg-slate-50">
                      <td className="px-3 py-2 text-xs font-semibold uppercase tracking-wide text-slate-500">
                        Totale
                      </td>
                      <td className="px-3 py-2 text-right font-semibold">
                        {euro(totali.imponibile)}
                      </td>
                      <td className="px-3 py-2 text-right text-slate-500">
                        {euro(totali.iva)}
                      </td>
                      <td className="px-3 py-2 text-right font-semibold">
                        {euro(totali.totale)}
                      </td>
                    </tr>
                  </tfoot>
                </table>
              </div>
              {/* Il totale NON è nero: si confondeva con i pulsanti. Fascia
                  verde tenue, che è anche il colore dei soldi. */}
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-emerald-900">
                <span className="text-sm font-medium">
                  Totale da pagare
                  {totali.sconto > 0 && (
                    <span className="ml-2 text-xs font-normal text-emerald-700">
                      sconto finale −{euro(totali.sconto)}
                    </span>
                  )}
                </span>
                <span className="text-lg font-semibold">
                  {euro(totali.totale)}
                </span>
              </div>
            </div>
          ) : (
            <p className="text-xs text-slate-400">
              {prev.righe.length} voci. I totali sono visibili al venditore in
              fase finale.
            </p>
          )}

          {/* Azioni: invia + PDF */}
          {prev.inviatoA && (
            <div className="flex items-center gap-1.5 rounded-lg bg-emerald-50 px-3 py-2 text-sm text-emerald-700">
              <Check className="h-4 w-4" /> Inviato al {prev.inviatoA}
              {prev.inviatoAt &&
                ` il ${new Date(prev.inviatoAt).toLocaleString("it-IT", {
                  day: "2-digit",
                  month: "2-digit",
                  hour: "2-digit",
                  minute: "2-digit",
                })}`}
            </div>
          )}
          {/* Chi va informato del preventivo */}
          <AssegnatoA value={assegnati} onChange={setAssegnati} />

          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={salva}
              className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3 py-2 text-sm font-medium text-white hover:bg-slate-800"
            >
              <Check className="h-4 w-4" />
              {prev.idArchivio ? "Salva modifiche" : "Salva preventivo"}
            </button>
            {domandaMotivo && (
              <DomandaMotivo
                differenze={domandaMotivo}
                prezzi={vedePrezzi}
                daConfermare={daConfermare}
                onConferma={(tipo, testo) => salvaDavvero({ tipo, testo })}
                onAnnulla={() => setDomandaMotivo(null)}
              />
            )}
            {salvato && !esitoVoci && (
              <span className="self-center text-xs font-medium text-emerald-700">
                Salvato.
              </span>
            )}
            {esitoVoci && (
              <span
                className={cn(
                  "self-center text-xs font-medium",
                  esitoVoci.includes("non sono andate") ? "text-red-700" : "text-emerald-700",
                )}
              >
                {esitoVoci}
              </span>
            )}
            {/* COME IMPAGINARE IL DOCUMENTO (21/09/2026, richiesta
                dell'utente): con i raggruppamenti per pagamento, come è
                sempre stato, oppure tutte le voci di seguito e un totale
                unico. È una scelta DI QUESTO preventivo: si salva con lui,
                e per cambiarla si rimette la spunta e si risalva. */}
            {/* IL PAGAMENTO (21/09/2026, richiesta dell'utente): il testo
                che chiude il documento — modalità, tempi e clausole.
                Arriva precompilato dall'anagrafica del cliente, o dallo
                standard di Super Admin se il cliente non ne ha uno; qui si
                corregge, e salvando diventa di QUESTO preventivo. Se non
                c'è da nessuna parte, l'esportazione è bloccata. */}
            {proposte.length > 0 ? (
              <div className="w-full rounded-lg border border-slate-200 px-2.5 py-2">
                <div className="mb-1 flex flex-wrap items-center gap-2">
                  <span className="text-[11px] font-medium text-slate-500">
                    Modalità di pagamento
                  </span>
                  <select
                    value={prev.modalitaId ?? ""}
                    onChange={(e) => {
                      const m = modalita.find((x) => x.id === e.target.value);
                      if (m) setModalitaPagamento(m.id, testoModalita(m, ricorrenzeDi(prev.righe)));
                    }}
                    aria-label="Modalità di pagamento"
                    className="rounded-lg border border-slate-200 bg-white px-2 py-1 text-xs"
                  >
                    {!prev.modalitaId && <option value="">Scegli la modalità…</option>}
                    {proposte.map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.nome}
                        {m.clienteId ? " (su misura)" : m.standard ? " (standard)" : ""}
                      </option>
                    ))}
                  </select>
                  <span className="text-[11px] text-slate-400">
                    i modelli si creano in Super Admin › Modalità di pagamento
                  </span>
                </div>
                <p className="whitespace-pre-line text-xs text-slate-700">{pagamentoTxt || "—"}</p>
                {!prev.modalitaId && pagamentoTxt.trim() && (
                  <p className="mt-1 text-[11px] font-medium text-amber-700">
                    Testo scritto a mano prima delle modalità: scegli la modalità dalla
                    tendina (il testo si riscrive da solo).
                  </p>
                )}
                {!pagamentoTxt.trim() && (
                  <p className="mt-1 text-[11px] font-medium text-red-600">
                    Scegli la modalità di pagamento: finché manca, il documento non si esporta.
                  </p>
                )}
              </div>
            ) : (
              <div className="w-full rounded-lg border border-slate-200 px-2.5 py-2">
                <div className="mb-1 flex flex-wrap items-baseline gap-2">
                  <span className="text-[11px] font-medium text-slate-500">
                    Condizioni di pagamento
                  </span>
                  <span className="text-[11px] text-slate-400">
                    {daCliente
                      ? "precompilate dall'anagrafica del cliente"
                      : daStandard
                        ? "precompilate dallo standard di Super Admin"
                        : "scrivile qui: finiscono in fondo al documento"}
                  </span>
                  {daCliente && (
                    <button
                      type="button"
                      onClick={() => setCondizioniPagamento(daCliente)}
                      className="text-[11px] font-medium text-blue-600 hover:underline"
                    >
                      riprendi dal cliente
                    </button>
                  )}
                </div>
                <textarea
                  value={pagamentoTxt}
                  onChange={(e) => setCondizioniPagamento(e.target.value)}
                  rows={3}
                  placeholder="Es. 50% all'ordine, saldo alla consegna. Bonifico a 30 giorni data fattura."
                  className="input w-full text-xs"
                />
                {/* MANCANO DA TUTTE LE PARTI (21/09/2026, richiesta
                    dell'utente): l'avviso non dice «scrivile qui» ma manda a
                    metterle dove restano — in Super Admin, o sull'azienda se
                    quel cliente ha condizioni sue. Qui si può comunque
                    correggerle per questo preventivo soltanto. */}
                {!pagamentoTxt.trim() && (
                  <p className="mt-1 text-[11px] font-medium text-red-600">
                    Mancano le diciture di pagamento: vanno messe in Super
                    Admin come standard di casa, e sull&apos;anagrafica
                    dell&apos;azienda se questo cliente ne ha di sue. Finché
                    mancano, il documento non si esporta.
                  </p>
                )}
              </div>
            )}
            <fieldset className="flex flex-wrap items-center gap-2 rounded-lg border border-slate-200 px-2.5 py-1.5">
              <legend className="px-1 text-[11px] font-medium text-slate-500">
                Nel documento
              </legend>
              {(
                [
                  [false, "Con raggruppamenti"],
                  [true, "Senza raggruppamenti"],
                ] as const
              ).map(([senza, label]) => (
                <label
                  key={label}
                  className="inline-flex cursor-pointer items-center gap-1.5 text-xs text-slate-700"
                >
                  <input
                    type="radio"
                    name="raggruppamenti"
                    checked={!!prev.senzaRaggruppamenti === senza}
                    onChange={() => setSenzaRaggruppamenti(senza)}
                    className="h-3.5 w-3.5"
                  />
                  {label}
                </label>
              ))}
              <span className="text-[11px] text-slate-400">
                «Senza» toglie «Una tantum», «Canone annuale» e fa un totale
                unico. Da salvare.
              </span>
            </fieldset>
            {/* I pulsanti "Invia al cliente/capo/venditore" sono stati tolti
                da qui: semmai l'invio si farà dall'elenco, scegliendo uno o
                più preventivi. Il PDF invece resta. */}
            {/* senza le diciture di pagamento la stampa è chiusa: il
                documento uscirebbe senza dire come e quando si paga */}
            {pagamentoTxt.trim() ? (
              <a
                href="/stampa-preventivo"
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3 py-2 text-sm font-medium text-white hover:bg-slate-800"
              >
                <FileDown className="h-4 w-4" /> Scarica PDF
              </a>
            ) : (
              <span
                title="Mancano le diciture di pagamento: mettile in Super Admin o sull'anagrafica dell'azienda"
                className="inline-flex cursor-not-allowed items-center gap-1.5 rounded-lg bg-slate-200 px-3 py-2 text-sm font-medium text-slate-400"
              >
                <FileDown className="h-4 w-4" /> Scarica PDF
              </span>
            )}
            {/* IL PDF UNICO: preventivo + contratto compilato in un file
                solo (il contratto lo sceglie il Pagamento: canoni → Rateale).
                Solo per preventivi SALVATI: servono numero e date. */}
            {inArchivio && vedePrezzi && (
              <button
                type="button"
                onClick={scaricaPdfUnico}
                disabled={pdfUnicoLavora}
                title="Un solo PDF col preventivo e il contratto compilato dal modello SharePoint"
                className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-3 py-2 text-sm font-medium text-white hover:bg-blue-700 disabled:opacity-50"
              >
                <FileDown className="h-4 w-4" />
                {pdfUnicoLavora
                  ? "Preparo il PDF…"
                  : "PDF unico (con contratto)"}
              </button>
            )}
            {pdfUnicoErr && (
              <span className="self-center text-xs font-medium text-red-600">
                {pdfUnicoErr}
              </span>
            )}
          </div>

          {/* Il vecchio "Chiudi vinto → Produzione" è stato tolto: l'unico
              interruttore è la tendina dello stato qui sotto. */}
        </div>
      )}

      {/* A CHE PUNTO È: la stessa identica tendina dell'elenco preventivi.
          Mettendo "Accettato SÌ" partono i progetti per gli operativi, che
          da lì in poi si lavorano dalla sveglia ⏰. */}
      {inArchivio && (
        <div className="flex flex-wrap items-center gap-2 border-t border-slate-100 pt-3">
          <span className="text-xs font-medium text-slate-500">
            Accettato dal cliente?
          </span>
          <select
            value={statoPreventivo(inArchivio)}
            onChange={(e) => {
              const nuovo = e.target.value as StatoPreventivo;
              // SENZA LA DATA DI CONSEGNA NON SI ACCETTA (02/09/2026): è
              // l'unica che il CRM mette a calendario, e vale per tutto
              // quello che il preventivo contiene.
              const ostacolo =
                nuovo === "accettato" ? ostacoloAdAccettare(inArchivio) : "";
              if (ostacolo) {
                setEsitoProgetti(`⚠️ ${ostacolo}`);
                return;
              }
              // già accettato e ci si lavora: non torna indietro (20/10/2026)
              const fermo =
                nuovo !== "accettato" ? ostacoloALasciareAccettato(inArchivio) : "";
              if (fermo) {
                setEsitoProgetti(`⛔ ${fermo}`);
                return;
              }
              const creati = cambiaStatoPreventivo(inArchivio.id, nuovo);
              setEsitoProgetti(
                nuovo === "accettato"
                  ? creati > 0
                    ? `✓ Generati ${creati} progetti: li trovi nella sveglia ⏰`
                    : "✓ Accettato. I progetti erano già stati generati."
                  : "",
              );
              // …e su SharePoint nasce (o si ritrova) la cartella del
              // cliente, col preventivo senza prezzi dentro.
              if (nuovo === "accettato") {
                setEsitoArchivio({ testo: "📂 Preparo la cartella del cliente su SharePoint…" });
                archiviaClienteAccettato(inArchivio, numeri[inArchivio.id]).then(
                  setEsitoArchivio,
                );
              }
            }}
            aria-label="Stato del preventivo"
            className={cn(
              "rounded-full border-0 px-3 py-1.5 text-xs font-medium",
              STATO_PREV_BADGE[statoPreventivo(inArchivio)],
            )}
          >
            {STATI_PREVENTIVO.map((s) => (
              <option key={s} value={s}>
                {STATO_PREV_LABELS[s]}
              </option>
            ))}
          </select>
          {/* La data di invio la timbra da sé il passaggio a "Inviato": è
              quella che il contratto scrive in "OFFERTA del …". */}
          {inArchivio.inviatoAt && (
            <span className="text-xs text-slate-500">
              inviato il{" "}
              {new Date(inArchivio.inviatoAt).toLocaleDateString("it-IT")}
            </span>
          )}
          {esitoProgetti && (
            <span className="text-xs font-medium text-emerald-700">
              {esitoProgetti}
            </span>
          )}
          {esitoArchivio && (
            <span className="text-xs font-medium text-slate-600">
              <EsitoArchivio esito={esitoArchivio} onEsito={setEsitoArchivio} />
            </span>
          )}
        </div>
      )}
      {/* ⏳ da quando a quando vale il contratto, e il rinnovo (08/10/2026) */}
      {inArchivio && <ScadenzaDelContratto p={inArchivio} />}
      {/* 📈 l'avanzamento della commessa (24/10/2026, fase 2) */}
      {inArchivio && statoPreventivo(inArchivio) === "accettato" && (
        <AvanzamentoCommessa p={inArchivio} prezzi={role === "admin"} />
      )}
      {/* 💸 i costi della commessa: acquisti e costi extra (25/10/2026, fase 4) */}
      {inArchivio && statoPreventivo(inArchivio) === "accettato" && role === "admin" && (
        <CostiCommessa p={inArchivio} />
      )}
      {/* 📸 la fotografia della commessa e le sue revisioni (24/10/2026) */}
      {inArchivio && statoPreventivo(inArchivio) === "accettato" && (
        <StoricoCommessa preventivoId={inArchivio.id} prezzi={vedePrezzi} />
      )}
    </section>
  );
}

// ── Una voce del preventivo ─────────────────────────────────────────────
// Come sulla carta: codice, nome, descrizione, quantità, prezzo netto,
// sconto %, IVA e importo totale della riga.
/** I riferimenti si scrivono a mano in un campo solo — «C-01, C-04» — e qui
 *  si spezzano nei codici veri, per poterli contare uno per uno. */
function codiciRiferimento(testo?: string): string[] {
  return (testo ?? "")
    .split(/[,;\n]+/)
    .map((c) => c.trim())
    .filter(Boolean);
}

function RigaVoce({
  r,
  vedePrezzi,
  sconti,
  rifDoppiCodici,
  periodo,
}: {
  r: RigaPreventivo;
  /** la riga del periodo della voce (preventivi accettati, 24/10/2026) */
  periodo?: React.ReactNode;
  vedePrezzi: boolean;
  sconti: { id: string; nome: string; percentuale: number }[];
  /** i codici che compaiono su più di una voce: qui servono a tingere di
   *  rosso le righe colpevoli, così si vede subito dove mettere mano */
  rifDoppiCodici: Set<string>;
}) {
  const rifDoppio = codiciRiferimento(r.codiceRiferimento).some((c) =>
    rifDoppiCodici.has(c.toUpperCase()),
  );
  // I numeri si scrivono anche con la virgola.
  const num = (v: string) => {
    const n = Number(v.replace(",", "."));
    return v.trim() === "" || Number.isNaN(n) ? null : n;
  };

  return (
    <li className="space-y-2 rounded-xl border border-slate-200 bg-white p-3">
      <div className="grid gap-2 sm:grid-cols-12">
        {/* CODICE DI RIFERIMENTO (19/09/2026, richiesta dell'utente): un
            codice libero accanto a quello del prodotto, si scrive a mano e
            finisce nel PDF sotto al codice.
            PIÙ LARGO (23/09/2026, richiesta dell'utente): da quando ci
            finiscono i codici dell'analisi ne porta anche quattro — «S-02,
            S-03, S-04, M-04» — e in due colonne se ne leggeva solo
            l'inizio. Le colonne che gli mancavano le ha date il codice del
            prodotto, che è di sola lettura e non ha più una colonna sua:
            sta in piccolo accanto all'etichetta del nome. Le due colonne
            liberate vanno tutte al riferimento (da 2 a 4), così il nome
            resta largo com'era e il riferimento raddoppia. */}
        <label className="sm:col-span-4">
          <span className="mb-1 block text-[11px] font-medium text-slate-400">
            Codice di riferimento
          </span>
          <input
            value={r.codiceRiferimento ?? ""}
            onChange={(e) =>
              aggiornaRiga(r.id ?? r.codice, {
                codiceRiferimento: e.target.value || undefined,
              })
            }
            placeholder="es. rif. cliente"
            title={
              rifDoppio
                ? "Questo riferimento sta anche su un'altra voce del preventivo"
                : r.codiceRiferimento || undefined
            }
            className={cn(
              // ⚠️ I PUNTI ESCLAMATIVI SERVONO DAVVERO: `.input` sta in
              // globals.css fuori dai layer e in Tailwind 4 batte le
              // utility normali. Senza il !, `text-xs` non faceva niente
              // e il campo scriveva a 14px invece che a 12 — ed è per
              // questo che quattro codici non ci stavano. Col carattere
              // giusto e due pixel di bordo in meno ci stanno anche su
              // uno schermo da 1024.
              "input px-2! font-mono text-xs!",
              rifDoppio && "border-red-400 bg-red-50",
            )}
          />
        </label>
        <label className="sm:col-span-4">
          <span className="mb-1 flex items-baseline gap-2 text-[11px] font-medium text-slate-400">
            <span className="shrink-0">Nome prodotto</span>
            <span
              className="min-w-0 flex-1 truncate text-right font-mono text-[10px] font-normal text-slate-400"
              title={`Codice prodotto: ${r.codice}`}
            >
              {r.codice}
            </span>
          </span>
          {/* IL NOME NON SI CAMBIA (27/10/2026, richiesta dell'utente): resta
              quello del catalogo. Si cambia in Prodotti/Servizi; quello che
              il cliente legge in più va nella descrizione qui sotto. */}
          <input
            value={r.nome}
            readOnly
            title="Il nome viene dal catalogo e non si cambia qui: per spiegare meglio usa la descrizione"
            className="input cursor-default bg-slate-50 text-slate-700"
          />
        </label>
        <label className="sm:col-span-2">
          <span className="mb-1 block text-[11px] font-medium text-slate-400">
            Pagamento
          </span>
          <select
            value={r.ricorrenza}
            onChange={(e) =>
              setRicorrenzaRiga(r.id ?? r.codice, e.target.value as Ricorrenza)
            }
            className="input"
          >
            {RICORRENZE.map((x) => (
              <option key={x} value={x}>
                {RIC_LABELS[x]}
              </option>
            ))}
          </select>
        </label>
        <label className="sm:col-span-1">
          <span className="mb-1 block text-[11px] font-medium text-slate-400">
            Q.tà
          </span>
          <input
            value={r.quantita}
            onChange={(e) => setQuantita(r.id ?? r.codice, Math.max(1, num(e.target.value) ?? 1))}
            inputMode="numeric"
            className="input text-right"
            title="Ogni pezzo diventerà un progetto a sé per gli operativi"
          />
        </label>
        <div className="flex items-end justify-end sm:col-span-1">
          <button
            type="button"
            onClick={() => removeRiga(r.id ?? r.codice)}
            aria-label={`Rimuovi ${r.nome || r.codice}`}
            title="Rimuovi la voce"
            className="mb-1 grid h-9 w-9 place-items-center rounded-lg text-slate-400 hover:bg-red-50 hover:text-red-600"
          >
            <Trash2 className="h-4 w-4" />
          </button>
        </div>
      </div>

      <div className="grid gap-2 sm:grid-cols-12">
        <label className="sm:col-span-6">
          <span className="mb-1 block text-[11px] font-medium text-slate-400">
            Descrizione
          </span>
          <textarea
            value={r.descrizione ?? ""}
            onChange={(e) =>
              aggiornaRiga(r.id ?? r.codice, {
                descrizione: e.target.value || undefined,
              })
            }
            rows={2}
            placeholder="Cosa comprende questa voce (lo legge il cliente)…"
            className="input resize-none text-xs"
          />
        </label>

        {vedePrezzi && (
          <>
            <label className="sm:col-span-2">
              <span className="mb-1 block text-[11px] font-medium text-slate-400">
                Prezzo netto
              </span>
              <input
                value={r.prezzoNetto ?? ""}
                onChange={(e) =>
                  aggiornaRiga(r.id ?? r.codice, { prezzoNetto: num(e.target.value) })
                }
                inputMode="decimal"
                placeholder="0"
                className="input text-right"
              />
            </label>
            <div className="sm:col-span-2">
              <span className="mb-1 block text-[11px] font-medium text-slate-400">
                Sconto %
              </span>
              <input
                value={r.scontoPct ?? ""}
                onChange={(e) => {
                  const n = num(e.target.value);
                  aggiornaRiga(r.id ?? r.codice, {
                    scontoPct: n == null ? undefined : Math.min(100, Math.max(0, n)),
                    scontoId: undefined, // scritto a mano: non è più quello dell'anagrafica
                  });
                }}
                inputMode="decimal"
                placeholder="0"
                className="input text-right"
              />
              {sconti.length > 0 && (
                <select
                  value={r.scontoId ?? ""}
                  onChange={(e) => {
                    const s = sconti.find((x) => x.id === e.target.value);
                    setScontoRiga(r.id ?? r.codice, s?.id ?? "", s?.percentuale ?? 0);
                  }}
                  aria-label={`Sconto da anagrafica su ${r.nome || r.codice}`}
                  title="Sconti dell'anagrafica"
                  className="mt-1 w-full rounded-md border border-slate-200 bg-white px-1 py-0.5 text-[10px] text-slate-500"
                >
                  <option value="">— da anagrafica —</option>
                  {sconti.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.nome} −{s.percentuale}%
                    </option>
                  ))}
                </select>
              )}
            </div>
            <label className="sm:col-span-1">
              <span className="mb-1 block text-[11px] font-medium text-slate-400">
                IVA
              </span>
              <select
                value={ivaDi(r)}
                onChange={(e) =>
                  aggiornaRiga(r.id ?? r.codice, { iva: Number(e.target.value) })
                }
                className="input px-1"
              >
                {ALIQUOTE_IVA.map((a) => (
                  <option key={a} value={a}>
                    {a}%
                  </option>
                ))}
              </select>
            </label>
            <div className="sm:col-span-1">
              <span className="mb-1 block text-[11px] font-medium text-slate-400">
                Importo
              </span>
              <span className="block pt-2 text-right text-sm font-semibold text-slate-800">
                {euro(totaleRiga(r))}
              </span>
              {/* L'IMPONIBILE della voce (31/08/2026, richiesta utente):
                  prezzo x quantita' meno lo sconto di riga, IVA esclusa. */}
              <span className="block text-right text-[10px] text-slate-500">
                imponibile {euro(imponibileRiga(r))}
              </span>
              {!!r.scontoPct && r.prezzoNetto != null && (
                <span className="block text-right text-[10px] text-slate-400 line-through">
                  {euro(r.prezzoNetto * r.quantita)}
                </span>
              )}
            </div>
          </>
        )}
      </div>
      {periodo}
    </li>
  );
}

// ── Nuova azienda SENZA uscire dal preventivo ───────────────────────────
// L'azienda finisce nell'anagrafica Aziende (stesso archivio della pagina
// Aziende) e viene subito collegata al preventivo che stai preparando. I
// campi che mancano si completano poi nella scheda dell'azienda.
function NuovaAziendaLampo({
  onCreata,
  onAnnulla,
}: {
  onCreata: (id: string, nome: string) => void;
  onAnnulla: () => void;
}) {
  const gruppi = useGruppi();
  const chiSei = useChiSei();
  const [ragione, setRagione] = useState("");
  const [telefono, setTelefono] = useState("");
  const [email, setEmail] = useState("");
  const [assegnati, setAssegnati] = useState<string[]>(useAssegnatoIniziale());
  const [errore, setErrore] = useState("");
  // ESISTE GIÀ? (13/10/2026, il caso Canobbio: due aziende, due cartelle)
  const doppioni = useControlloDoppioni({ nome: ragione, telefono, email });
  const [insistito, setInsistito] = useState(false);

  const salva = () => {
    if (!ragione.trim()) {
      setErrore("Scrivi la ragione sociale per salvare.");
      return;
    }
    setErrore("");
    if (doppioni.daControllare) {
      setInsistito(true);
      return;
    }
    const creata = addContatto({
      tipo: "lead",
      relazione: "contatto",
      nome: "",
      azienda: ragione.trim(),
      telefono: telefono.trim() || undefined,
      email: email.trim() || undefined,
      assegnatiA: assegnati,
      stage: "nuovo",
    });
    // creata dopo «è un'altra»: lo sa la Proprietà (13/10/2026)
    doppioni.avvisaSeCreata(ragione);
    avvisaAssegnati({
      ids: assegnati,
      gruppi,
      tipo: "azienda",
      cosa: ragione.trim(),
      azione: "creato",
      href: creata ? `/vendita/${creata.id}` : "/aziende",
      daId: chiSei?.id,
      daNome: chiSei?.nome,
    });
    if (creata) onCreata(creata.id, ragione.trim());
  };

  return (
    <div className="grid gap-3 rounded-xl border-2 border-emerald-200 bg-emerald-50/40 p-3 sm:grid-cols-3">
      <p className="text-xs text-emerald-800 sm:col-span-3">
        Nuova azienda in anagrafica: appena salvata torni qui col preventivo
        già collegato.
      </p>
      <label className="relative block">
        <span className="mb-1 block text-xs font-medium text-slate-500">
          Ragione sociale *
        </span>
        <input
          value={ragione}
          onChange={(e) => {
            setRagione(e.target.value);
            if (errore) setErrore("");
          }}
          autoFocus
          placeholder="Es. Rossi SRL"
          className={cn("input", errore && "border-red-400")}
        />
        <AvvisoCampo testo={errore} />
      </label>
      <label className="block">
        <span className="mb-1 block text-xs font-medium text-slate-500">
          Telefono
        </span>
        <input
          value={telefono}
          onChange={(e) => setTelefono(e.target.value)}
          className="input"
        />
      </label>
      <label className="block">
        <span className="mb-1 block text-xs font-medium text-slate-500">
          Email
        </span>
        <input
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          className="input"
        />
      </label>
      {doppioni.simili.length > 0 && (
        <div className="sm:col-span-3">
          <AvvisoAziendeSimili
            simili={doppioni.simili}
            daControllare={doppioni.daControllare}
            onConferma={doppioni.conferma}
            // dal preventivo si collega quella che c'è già, senza crearne
            // un'altra (e un'altra cartella su SharePoint)
            onScegli={(a) => onCreata(a.id, a.azienda || a.nome)}
            etichettaScegli="Usa quella nel preventivo"
            insistito={insistito}
          />
        </div>
      )}
      <div className="sm:col-span-3">
        <AssegnatoA value={assegnati} onChange={setAssegnati} />
      </div>
      <div className="flex items-end justify-end gap-2 sm:col-span-3">
        <button
          type="button"
          onClick={onAnnulla}
          className="rounded-lg border border-slate-200 bg-white px-4 py-2 text-sm font-medium text-slate-600 hover:bg-slate-50"
        >
          Annulla
        </button>
        <BottoneSalva onSalva={salva}>Salva e usa nel preventivo</BottoneSalva>
      </div>
    </div>
  );
}
