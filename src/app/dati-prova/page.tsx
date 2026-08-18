"use client";

// ⚠️ PAGINA TEMPORANEA — solo per provare il CRM con dei dati finti.
// Non è nel menù: ci si arriva scrivendo /dati-prova nell'indirizzo.
// Tutti i record creati qui hanno "PROVA" nel nome, così si cancellano
// tutti insieme col pulsante rosso. Quando non serve più, si elimina il
// file src/app/dati-prova/page.tsx e non resta niente in giro.
import { useState } from "react";
import Link from "next/link";
import { useContatti, addContatto, removeContatto } from "@/lib/contatti-store";
import {
  usePersone,
  addPersonaContatto,
  removePersonaContatto,
} from "@/lib/persone-store";
import {
  useServizi,
  addServizio,
  updateServizio,
  removeServizio,
  getServizioByCodice,
} from "@/lib/servizi-store";
import {
  useArchivioPreventivi,
  archiviaPreventivo,
  removeInviato,
} from "@/lib/archivio-preventivi-store";
import {
  useLavori,
  generaTaskDaPreventivo,
  removeLavoro,
  updateLavoro,
  titoloProgetto,
  stepDi,
} from "@/lib/lavori-store";
// contratti/eventi/compiti non si creano più: servono solo per ripulire
// quelli generati dalle versioni precedenti di questa pagina.
import { useContratti, removeContratto } from "@/lib/contratti-store";
import { useTickets, addTicket, removeTicket } from "@/lib/tickets-store";
import { useEventi, removeEvento } from "@/lib/eventi-store";
import { useCompiti, removeCompito } from "@/lib/compiti-store";
import { useTeam, useChiSei } from "@/lib/team-store";
import { useGruppi } from "@/lib/gruppi-store";
import { avvisaAssegnati } from "@/components/assegnato-a";
import { leggiLocale, salvaLocale } from "@/lib/storage-sicuro";
import {
  usePiani,
  trovaOCreaPiano,
  addRigaPiano,
  updateRigaPiano,
  updatePiano,
  removePiano,
} from "@/lib/piani-store";

// Il marchio che riconosce i dati finti.
const M = "PROVA";
const eDiProva = (t?: string) => (t ?? "").includes(M);

// Date comode: oggi + n giorni, con l'ora indicata.
function giorno(n: number, ora = 9, minuti = 0): string {
  const d = new Date();
  d.setDate(d.getDate() + n);
  d.setHours(ora, minuti, 0, 0);
  return d.toISOString();
}

export default function DatiProvaPage() {
  const contatti = useContatti();
  const persone = usePersone();
  const servizi = useServizi();
  const preventivi = useArchivioPreventivi();
  const lavori = useLavori();
  const piani = usePiani();
  const contratti = useContratti();
  const tickets = useTickets();
  const eventi = useEventi();
  const compiti = useCompiti();
  const team = useTeam();
  const gruppi = useGruppi();
  const chiSei = useChiSei();
  const [esito, setEsito] = useState<string[]>([]);

  // ── Quanti dati di prova ci sono adesso ────────────────────────────────
  const conteggio = {
    aziende: contatti.filter((c) => eDiProva(c.azienda) || eDiProva(c.nome))
      .length,
    contatti: persone.filter((p) => eDiProva(p.nome)).length,
    servizi: servizi.filter((s) => eDiProva(s.nome)).length,
    preventivi: preventivi.filter((p) => eDiProva(p.cliente)).length,
    progetti: lavori.filter((l) => eDiProva(l.cliente) || eDiProva(l.titolo))
      .length,
    contratti: contratti.filter((c) => eDiProva(c.clienteNome)).length,
    comunicazioni: tickets.filter((t) => eDiProva(t.titolo)).length,
    eventi: eventi.filter((e) => eDiProva(e.titolo)).length,
    compiti: compiti.filter((c) => eDiProva(c.titolo)).length,
    "piani mensili": piani.filter(
      (x) => eDiProva(x.clienteNome) || eDiProva(x.servizioNome),
    ).length,
  };
  const totale = Object.values(conteggio).reduce((a, b) => a + b, 0);

  // ── Cancella TUTTO quello che ha "PROVA" nel nome ──────────────────────
  const cancella = () => {
    contatti
      .filter((c) => eDiProva(c.azienda) || eDiProva(c.nome))
      .forEach((c) => removeContatto(c.id));
    persone.filter((p) => eDiProva(p.nome)).forEach((p) => removePersonaContatto(p.id));
    servizi.filter((s) => eDiProva(s.nome)).forEach((s) => removeServizio(s.id));
    preventivi.filter((p) => eDiProva(p.cliente)).forEach((p) => removeInviato(p.id));
    piani
      .filter((x) => eDiProva(x.clienteNome) || eDiProva(x.servizioNome))
      .forEach((x) => removePiano(x.id));
    lavori
      .filter((l) => eDiProva(l.cliente) || eDiProva(l.titolo))
      .forEach((l) => removeLavoro(l.id));
    contratti.filter((c) => eDiProva(c.clienteNome)).forEach((c) => removeContratto(c.id));
    tickets.filter((t) => eDiProva(t.titolo)).forEach((t) => removeTicket(t.id));
    eventi.filter((e) => eDiProva(e.titolo)).forEach((e) => removeEvento(e.id));
    compiti.filter((c) => eDiProva(c.titolo)).forEach((c) => removeCompito(c.id));
    // Le notifiche non hanno una funzione di cancellazione: si filtrano qui.
    try {
      const raw = leggiLocale("crm-notifiche");
      if (raw) {
        const pulite = (JSON.parse(raw) as { testo?: string }[]).filter(
          (n) => !eDiProva(n.testo),
        );
        salvaLocale("crm-notifiche", JSON.stringify(pulite));
      }
    } catch {
      // se il formato cambia, meglio non bloccare la cancellazione
    }
  };

  // ── Crea due record per ogni voce di menù ──────────────────────────────
  const crea = () => {
    cancella(); // niente doppioni se lo premi due volte
    const righe: string[] = [];

    // 1) AZIENDE — una cliente e un lead da ricontattare (esce anche in "Oggi")
    const alfa = addContatto({
      nome: "Marco Rossi",
      azienda: `${M} Alfa SRL`,
      telefono: "0541 111111",
      email: "info@prova-alfa.it",
      citta: "Rimini",
      provincia: "RN",
      relazione: "cliente",
      tipo: "da_fare",
      settori: ["Ristorazione"],
      note: "Cliente di prova per il collaudo del CRM.",
      clienteDal: giorno(-60),
    });
    const beta = addContatto({
      nome: "Giulia Bianchi",
      azienda: `${M} Beta SPA`,
      telefono: "0541 222222",
      email: "info@prova-beta.it",
      citta: "Riccione",
      provincia: "RN",
      relazione: "contatto",
      tipo: "chiamare",
      stage: "proposta",
      temperatura: "caldo",
      valorePotenziale: 3500,
      // niente `quando`: un appuntamento sul lead finirebbe in calendario
      note: "Lead di prova: da richiamare per il preventivo.",
    });
    righe.push("2 aziende (Alfa cliente, Beta lead da richiamare oggi)");

    // 2) CONTATTI — le persone dentro le due aziende
    addPersonaContatto({
      nome: `${M} Marco Rossi`,
      aziendaId: alfa.id,
      aziendaNome: alfa.azienda,
      ruolo: "Titolare",
      telefono: "333 1111111",
      email: "marco@prova-alfa.it",
    });
    addPersonaContatto({
      nome: `${M} Giulia Bianchi`,
      aziendaId: beta.id,
      aziendaNome: beta.azienda,
      ruolo: "Responsabile marketing",
      telefono: "333 2222222",
      email: "giulia@prova-beta.it",
    });
    righe.push("2 contatti (uno per azienda)");

    // 3) PRODOTTI/SERVIZI — due servizi finti CON le sezioni di step, così i
    //    progetti che nascono dal preventivo hanno davvero qualcosa da fare.
    const logo = addServizio({
      codice: `${M}LOGO`,
      nome: `${M} Logo aziendale`,
      categoria: "GRAFICA",
      ricorrenza: "una_tantum",
      descrizione:
        "Studio del marchio: analisi, tre proposte grafiche, revisione con il cliente e consegna dei file esecutivi.",
      prezzoNetto: 650,
      prezzoAcquisto: 120,
      sezioni: [
        {
          id: crypto.randomUUID(),
          nome: "Check-list di AVVIO",
          bloccante: true,
          step: ["Ricevuto il materiale dal cliente", "Brief confermato"],
        },
        {
          id: crypto.randomUUID(),
          nome: "Lavorazione",
          step: ["Tre bozze grafiche", "Revisione col cliente", "Esecutivi vettoriali"],
        },
        {
          id: crypto.randomUUID(),
          nome: "Check-list di CHIUSURA",
          step: ["Consegna dei file finali", "Archiviazione nella cartella cliente"],
        },
      ],
    });
    const sito = addServizio({
      codice: `${M}SITO`,
      nome: `${M} Sito web vetrina`,
      categoria: "SVILUPPO",
      ricorrenza: "una_tantum",
      descrizione:
        "Sito vetrina responsive: struttura, grafica, sviluppo, form di contatto e pubblicazione online.",
      prezzoNetto: 2100,
      prezzoAcquisto: 300,
      sezioni: [
        {
          id: crypto.randomUUID(),
          nome: "Check-list di AVVIO",
          bloccante: true,
          step: ["Dominio e hosting attivi", "Testi e foto ricevuti"],
        },
        {
          id: crypto.randomUUID(),
          nome: "Lavorazione",
          step: [
            "Struttura delle pagine",
            "Grafica",
            "Sviluppo e versione mobile",
            "Form di contatto",
          ],
        },
        {
          id: crypto.randomUUID(),
          nome: "Check-list di CHIUSURA",
          step: ["Prova finale", "Pubblicazione online"],
        },
      ],
    });
    righe.push("2 prodotti/servizi con check-list di avvio, lavorazione e chiusura");

    // 4) PREVENTIVI — due, accettati, con consegne diverse
    const p1 = archiviaPreventivo({
      cliente: alfa.azienda!,
      contattoId: alfa.id,
      destinazione: "cliente",
      stato: "accettato",
      scontoPct: 0,
      scadenza: giorno(20, 18, 0),
      righe: [
        {
          codice: logo.codice,
          nome: logo.nome,
          ricorrenza: "una_tantum",
          prezzoNetto: 650,
          quantita: 2, // due pezzi → due progetti numerati
          descrizione: logo.descrizione,
          iva: 22,
          scadenza: giorno(12, 18, 0), // consegna della riga, più stretta
        },
      ],
    });
    const p2 = archiviaPreventivo({
      cliente: beta.azienda!,
      contattoId: beta.id,
      destinazione: "cliente",
      stato: "accettato",
      scontoPct: 5,
      scadenza: giorno(30, 18, 0),
      righe: [
        {
          codice: sito.codice,
          nome: sito.nome,
          ricorrenza: "una_tantum",
          prezzoNetto: 2100,
          quantita: 1,
          descrizione: sito.descrizione,
          iva: 22,
        },
      ],
    });
    righe.push("2 preventivi accettati (Alfa: 2 loghi · Beta: 1 sito)");

    // 5) PROGETTI — generati dal MOTORE vero, uno per pezzo venduto
    const squadra = team.map((p) => ({
      id: p.id,
      nome: p.nome,
      ruolo: p.ruolo as string,
      capabilities: p.capabilities as string[] | undefined,
    }));
    const creati1 = generaTaskDaPreventivo({
      preventivoId: p1.id,
      clienteNome: alfa.azienda!,
      clienteId: alfa.id,
      scadenza: giorno(20, 18, 0),
      righe: p1.righe.map((r) => ({
        codice: r.codice,
        nome: r.nome,
        quantita: r.quantita,
        scadenza: r.scadenza,
      })),
      team: squadra,
      creatoDaId: chiSei?.id,
      creatoDaNome: chiSei?.nome ?? "Dati di prova",
    });
    const creati2 = generaTaskDaPreventivo({
      preventivoId: p2.id,
      clienteNome: beta.azienda!,
      clienteId: beta.id,
      scadenza: giorno(30, 18, 0),
      righe: p2.righe.map((r) => ({
        codice: r.codice,
        nome: r.nome,
        quantita: r.quantita,
        scadenza: r.scadenza,
      })),
      team: squadra,
      creatoDaId: chiSei?.id,
      creatoDaNome: chiSei?.nome ?? "Dati di prova",
    });
    const tuttiCreati = [...creati1, ...creati2];
    righe.push(
      `${tuttiCreati.length} progetti con ${tuttiCreati.reduce((n, l) => n + stepDi(l).length, 0)} step da programmare (sveglia ⏰)`,
    );

    // 5-bis) PIANI MENSILI — un canone con due mesi già impostati: il primo
    // approvato e archiviato, il secondo in preparazione. Serve a vedere come
    // si presentano nella sveglia ⏰ e come si aprono uno per uno.
    // `getServizioByCodice` legge il dato FRESCO: `servizi` è la fotografia
    // di prima della pulizia e faceva credere che il servizio ci fosse già.
    const social =
      getServizioByCodice("PROVASOCIAL") ??
      addServizio({
        codice: "PROVASOCIAL",
        nome: `${M} Gestione social mensile`,
        categoria: "Marketing Canone",
        ricorrenza: "mensile",
        descrizione:
          "Canone mensile: piano editoriale, contenuti e pubblicazione sui canali del cliente.",
        prezzoNetto: 400,
        // il contratto Rateale/Mensile si ricava da `ricorrenza: "mensile"`
        ricorrenteMensile: true,
        giorniPreparazione: 15,
        giorniOkCliente: 5,
        sezioni: [
          {
            id: crypto.randomUUID(),
            nome: "Check-list di AVVIO",
            bloccante: true,
            step: ["Accessi ai profili social ricevuti"],
          },
          {
            id: crypto.randomUUID(),
            nome: "Lavorazione",
            step: [
              "Creazione contenuti (grafiche e testi)",
              "Programmazione post",
              "Interazione e risposta ai messaggi",
            ],
          },
          {
            id: crypto.randomUUID(),
            nome: "Check-list di CHIUSURA",
            step: ["Post pubblicati", "Report inviato al cliente"],
          },
        ],
        assegnatiA: chiSei ? [chiSei.id] : [],
      });
    // l'interruttore e le tappe anche se il servizio esisteva già
    updateServizio(social.id, {
      ricorrenteMensile: true,
      giorniPreparazione: 15,
      giorniOkCliente: 5,
    });
    const p3 = archiviaPreventivo({
      cliente: beta.azienda!,
      contattoId: beta.id,
      destinazione: "cliente",
      stato: "accettato",
      scontoPct: 0,
      scadenza: giorno(28, 18, 0),
      durataMesi: 12,
      righe: [
        {
          codice: social.codice,
          nome: social.nome,
          ricorrenza: "mensile",
          prezzoNetto: 400,
          quantita: 1,
          descrizione: social.descrizione,
        },
      ],
      assegnatiA: chiSei ? [chiSei.id] : [],
    });
    const giri = generaTaskDaPreventivo({
      preventivoId: p3.id,
      clienteNome: beta.azienda!,
      clienteId: beta.id,
      scadenza: giorno(28, 18, 0),
      durataMesi: 12,
      righe: [
        { codice: social.codice, nome: social.nome, quantita: 1 },
      ],
      team: squadra,
      creatoDaId: chiSei?.id,
      creatoDaNome: chiSei?.nome ?? "Dati di prova",
    });
    // i due mesi con il piano (il primo giro è il mese di avvio, senza piano)
    const conPiano = giri.filter((l) => l.mese && !l.giroDiAvvio).slice(0, 2);
    const CONTENUTI: [string, string, string][] = [
      ["Tecnico", "5 curiosità sul prodotto che pochi conoscono", "Carosello"],
      ["Educativo", "Come si scegle il servizio giusto: guida rapida", "Immagine"],
      ["Trend di settore", "Dove va il mercato nei prossimi mesi", "Reels"],
      ["Prodotti/Servizi", "Il servizio del mese raccontato dai clienti", "Immagine"],
    ];
    conPiano.forEach((giro, indice) => {
      // i giri di prova si vedono SUBITO nella sveglia, senza aspettare che
      // si apra la loro finestra (è un esempio da guardare adesso)
      updateLavoro(giro.id, { apreIl: undefined });
      const piano = trovaOCreaPiano({
        lavoroId: giro.id,
        clienteId: beta.id,
        clienteNome: beta.azienda!,
        servizioCodice: social.codice,
        servizioNome: social.nome,
        mese: giro.mese!,
        scadenzaInvio: giro.scadenzaInvio,
        scadenzaOk: giro.scadenzaOk,
        scadenzaPiano: giro.scadenzaPiano,
        creatoDaId: chiSei?.id,
        creatoDaNome: chiSei?.nome ?? "Dati di prova",
      });
      const primoMese = indice === 0;
      CONTENUTI.forEach((c, n) => {
        const [argomento, contenuto, tipologia] = c;
        const r = addRigaPiano(piano.id);
        const giornoDelMese = 4 + n * 7;
        const [anno, mese] = giro.mese!.split("-").map(Number);
        updateRigaPiano(piano.id, r.id, {
          data: new Date(anno, mese - 1, giornoDelMese, 10, 0).toISOString(),
          argomento,
          contenuto,
          tipologia,
          canali: n % 2 === 0 ? ["Facebook", "Instagram"] : ["LinkedIn"],
          nomeMedia: `grafica-${n + 1}.jpg`,
          // il primo mese è andato: righe pubblicate; il secondo aspetta l'ok
          stato: primoMese ? "pubblicato" : "da_approvare",
          approvataDalCliente: primoMese ? true : undefined,
          noteCliente:
            !primoMese && n === 1
              ? "Sposterei questo post alla settimana dopo"
              : undefined,
        });
      });
      if (primoMese) {
        // primo mese: mandato, approvato e chiuso
        updatePiano(piano.id, {
          stato: "approvato",
          inviatoAt: giro.scadenzaInvio,
          rispostaAt: giro.scadenzaOk,
          approvatoAt: giro.scadenzaOk,
        });
      } else {
        // secondo mese: mandato al cliente, che ha chiesto una modifica
        updatePiano(piano.id, {
          stato: "da_rivedere",
          inviatoAt: giro.scadenzaInvio,
          rispostaAt: new Date().toISOString(),
          giriDiModifiche: 1,
          noteCliente: "Nel complesso va bene, solo una data da spostare.",
        });
      }
    });
    righe.push(
      `1 canone da 12 mesi: mese di avvio + ${conPiano.length} piani mensili (il primo approvato, il secondo con modifiche chieste)`,
    );

    // 6) COMUNICAZIONI — due notifiche collegate alle aziende
    const tk1 = addTicket({
      titolo: `${M} Il cliente chiede una variante del logo`,
      descrizione: "Telefonata di Marco: vorrebbe vedere anche una versione in bianco e nero.",
      collegatoTipo: "azienda",
      collegatoId: alfa.id,
      collegatoNome: alfa.azienda,
      aziendaId: alfa.id,
      aziendaNome: alfa.azienda,
      stato: "aperto",
      priorita: "media",
      assegnatiA: chiSei ? [chiSei.id] : [],
      creatoDaId: chiSei?.id,
      creatoDaNome: chiSei?.nome ?? "Dati di prova",
    });
    const tk2 = addTicket({
      titolo: `${M} Beta chiede i tempi di pubblicazione`,
      descrizione: "Da richiamare per confermare la data di messa online del sito.",
      collegatoTipo: "azienda",
      collegatoId: beta.id,
      collegatoNome: beta.azienda,
      aziendaId: beta.id,
      aziendaNome: beta.azienda,
      stato: "in_lavorazione",
      priorita: "alta",
      assegnatiA: chiSei ? [chiSei.id] : [],
      creatoDaId: chiSei?.id,
      creatoDaNome: chiSei?.nome ?? "Dati di prova",
    });
    // La notifica nella campana la fa la maschera, non lo store: qui va
    // richiamata a mano, altrimenti la comunicazione risulta assegnata ma
    // non avvisa nessuno.
    // Nell'href ci va l'ID della comunicazione, come fa la maschera vera:
    // "Dettagli" deve aprire PROPRIO quella (e da lì la campana ne legge la
    // priorità), non l'elenco.
    [tk1, tk2].forEach((t) =>
      avvisaAssegnati({
        ids: chiSei ? [chiSei.id] : [],
        gruppi,
        tipo: "ticket",
        cosa: t.titolo,
        azione: "creato",
        href: `/assistenza?apri=${t.id}`,
        daId: chiSei?.id,
        daNome: chiSei?.nome ?? "Dati di prova",
      }),
    );
    righe.push("2 comunicazioni (con l'avviso nella campana 🔔)");

    // NIENTE appuntamenti, compiti o contratti di prova: il calendario deve
    // restare vuoto, così si vede solo il flusso preventivo accettato →
    // progetti → step (richiesta dell'utente).
    righe.push("calendario lasciato vuoto apposta");

    setEsito(righe);
  };

  const progettiProva = lavori.filter(
    (l) => eDiProva(l.cliente) || eDiProva(l.titolo),
  );

  return (
    <div className="mx-auto max-w-3xl space-y-5 p-6">
      <div>
        <h1 className="text-2xl font-semibold text-slate-900">
          Dati di prova
        </h1>
        <p className="text-sm text-slate-500">
          Pagina temporanea, fuori dal menù. Crea due record finti per ogni
          anagrafica — tutti con <strong>{M}</strong> nel nome — così si può
          guardare come vengono calendario, sveglia e report. Il pulsante rosso
          li toglie tutti.
        </p>
      </div>

      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          onClick={crea}
          className="rounded-lg bg-emerald-600 px-4 py-2 text-sm font-medium text-white hover:bg-emerald-700"
        >
          Crea i dati di prova
        </button>
        <button
          type="button"
          onClick={() => {
            cancella();
            setEsito(["Dati di prova cancellati."]);
          }}
          className="rounded-lg bg-red-600 px-4 py-2 text-sm font-medium text-white hover:bg-red-700"
        >
          Cancella i dati di prova
        </button>
        <Link
          href="/calendario"
          className="rounded-lg border border-slate-200 px-4 py-2 text-sm font-medium text-slate-600 hover:bg-slate-50"
        >
          Vai al CRM →
        </Link>
      </div>

      <div className="rounded-xl border border-slate-200 bg-white p-4">
        <span className="text-sm font-semibold text-slate-800">
          Dati di prova presenti adesso ({totale})
        </span>
        <ul className="mt-2 grid gap-1 text-sm text-slate-600 sm:grid-cols-2">
          {Object.entries(conteggio).map(([k, v]) => (
            <li key={k}>
              {k}: <strong>{v}</strong>
            </li>
          ))}
        </ul>
      </div>

      {esito.length > 0 && (
        <ul className="rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-900">
          {esito.map((r) => (
            <li key={r}>✓ {r}</li>
          ))}
        </ul>
      )}

      {progettiProva.length > 0 && (
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <span className="text-sm font-semibold text-slate-800">
            Progetti generati (li trovi nella sveglia ⏰)
          </span>
          <ul className="mt-2 space-y-1 text-sm text-slate-600">
            {progettiProva.map((l) => (
              <li key={l.id}>
                {titoloProgetto(l)} — {stepDi(l).length} step · consegna{" "}
                {l.scadenza
                  ? new Date(l.scadenza).toLocaleDateString("it-IT")
                  : "—"}{" "}
                · a:{" "}
                {l.assegnatiNomi?.join(", ") || (
                  <span className="text-amber-600">nessuno (lo vede il capo)</span>
                )}
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
