import type { Metadata } from "next";
import Link from "next/link";
import { PaginaLegale, Capitolo, Elenco } from "@/components/pagina-legale";
import { DATI_AZIENDA } from "@/lib/dati-azienda";

export const metadata: Metadata = {
  title: "Termini di servizio · CRM Scalaweb",
  description: "Le condizioni d'uso del CRM Scalaweb.",
};

export default function PaginaTermini() {
  const d = DATI_AZIENDA;
  return (
    <PaginaLegale titolo="Termini e condizioni di servizio">
      <p>
        Questi termini regolano l&apos;uso del <strong>CRM Scalaweb</strong>{" "}
        (l&apos;«Applicazione»), il gestionale di proprietà di{" "}
        {d.ragioneSociale} (P.IVA {d.partitaIva}, sede in {d.sede}) con cui
        l&apos;azienda gestisce clienti, preventivi, progetti e attività
        interne. Usando l&apos;Applicazione si accettano questi termini.
      </p>

      <Capitolo n={1} titolo="Chi può usare l'Applicazione">
        <p>
          L&apos;Applicazione è uno strumento interno e non è in vendita né
          aperta al pubblico. Possono accedervi solo dipendenti e
          collaboratori di Scalaweb, con un account creato
          dall&apos;amministratore. I clienti possono usare soltanto le pagine
          raggiunte con il link personale che ricevono (ad esempio per
          approvare un piano editoriale).
        </p>
      </Capitolo>

      <Capitolo n={2} titolo="Account e credenziali">
        <Elenco>
          <li>ogni account è personale e non può essere ceduto o condiviso;</li>
          <li>
            l&apos;utente custodisce la propria password e segnala subito
            all&apos;amministratore un uso non autorizzato o sospetto;
          </li>
          <li>
            i permessi (sezioni visibili, ruolo, gruppo) li decide Scalaweb e
            possono cambiare in base alle mansioni;
          </li>
          <li>
            i link personali inviati ai clienti valgono come una chiave: non
            vanno inoltrati a terzi.
          </li>
        </Elenco>
      </Capitolo>

      <Capitolo n={3} titolo="Uso consentito">
        <p>
          L&apos;Applicazione si usa solo per le attività di lavoro di
          Scalaweb. Non è consentito:
        </p>
        <Elenco>
          <li>
            estrarre, copiare o portare fuori dati di clienti e contatti per
            scopi diversi dal lavoro;
          </li>
          <li>inserire contenuti illeciti, offensivi o che violano diritti di terzi;</li>
          <li>
            cercare di aggirare i permessi, accedere ad aree non autorizzate o
            compromettere la sicurezza e il funzionamento del sistema;
          </li>
          <li>usare le credenziali dei clienti oltre quanto serve all&apos;incarico ricevuto.</li>
        </Elenco>
      </Capitolo>

      <Capitolo n={4} titolo="Dati e riservatezza">
        <p>
          Le informazioni contenute nell&apos;Applicazione (dati di clienti,
          offerte, contratti, credenziali, documenti) sono riservate. Chi le
          usa si impegna a mantenerle tali anche dopo la fine del rapporto con
          Scalaweb e a inserire dati corretti e aggiornati. Il trattamento dei
          dati personali è descritto nell&apos;
          <Link className="underline" href="/privacy">
            informativa privacy
          </Link>
          .
        </p>
      </Capitolo>

      <Capitolo n={5} titolo="Servizi di terze parti">
        <p>
          L&apos;Applicazione si collega ad alcuni servizi esterni (tra cui
          Google, Microsoft 365 e SharePoint, Meta, Brevo). Quando un utente li
          usa o collega un proprio account, valgono anche i termini e le
          informative di quei fornitori. Scalaweb non risponde dei disservizi
          che dipendono da loro.
        </p>
      </Capitolo>

      <Capitolo n={6} titolo="Disponibilità del servizio">
        <p>
          Scalaweb cura il funzionamento dell&apos;Applicazione ma non ne
          garantisce la disponibilità continua e senza errori. Il servizio può
          essere sospeso per manutenzione, aggiornamenti o motivi di
          sicurezza, anche senza preavviso quando è necessario.
        </p>
      </Capitolo>

      <Capitolo n={7} titolo="Proprietà intellettuale">
        <p>
          Il software, la grafica, i testi e i marchi dell&apos;Applicazione
          appartengono a {d.ragioneSociale} o ai rispettivi titolari. Non
          possono essere copiati, modificati o distribuiti senza
          autorizzazione scritta.
        </p>
      </Capitolo>

      <Capitolo n={8} titolo="Responsabilità">
        <p>
          Nei limiti consentiti dalla legge, Scalaweb non risponde di danni
          indiretti derivanti dall&apos;uso o dall&apos;impossibilità di usare
          l&apos;Applicazione. Resta ferma la responsabilità per dolo o colpa
          grave.
        </p>
      </Capitolo>

      <Capitolo n={9} titolo="Sospensione e chiusura dell'account">
        <p>
          Scalaweb può sospendere o chiudere un account in caso di violazione
          di questi termini, di uso improprio o alla fine della
          collaborazione. Alla chiusura, l&apos;accesso termina e i dati di
          lavoro restano all&apos;azienda.
        </p>
      </Capitolo>

      <Capitolo n={10} titolo="Modifiche ai termini">
        <p>
          Questi termini possono essere aggiornati. La versione valida è
          sempre quella pubblicata a questo indirizzo, con la data di ultimo
          aggiornamento indicata in alto.
        </p>
      </Capitolo>

      <Capitolo n={11} titolo="Legge applicabile e foro competente">
        <p>
          I termini sono regolati dalla legge italiana. Per ogni controversia
          è competente in via esclusiva il Foro di Alessandria, salvo i casi
          in cui la legge preveda un foro diverso e inderogabile.
        </p>
      </Capitolo>

      <Capitolo n={12} titolo="Contatti">
        <p>
          Per qualsiasi domanda su questi termini:{" "}
          <a className="underline" href={`mailto:${d.email}`}>
            {d.email}
          </a>{" "}
          · {d.telefono}.
        </p>
      </Capitolo>
    </PaginaLegale>
  );
}
