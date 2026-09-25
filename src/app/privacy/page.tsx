import type { Metadata } from "next";
import { PaginaLegale, Capitolo, Elenco } from "@/components/pagina-legale";
import { DATI_AZIENDA } from "@/lib/dati-azienda";

export const metadata: Metadata = {
  title: "Informativa privacy · CRM Scalaweb",
  description:
    "Come Scalaweb S.r.l. tratta i dati personali gestiti nel CRM Scalaweb.",
};

export default function PaginaPrivacy() {
  const d = DATI_AZIENDA;
  return (
    <PaginaLegale titolo="Informativa sul trattamento dei dati personali">
      <p>
        Questa informativa, resa ai sensi degli articoli 13 e 14 del
        Regolamento (UE) 2016/679 («GDPR») e del D.Lgs. 196/2003, spiega come
        vengono trattati i dati personali gestiti tramite il{" "}
        <strong>CRM Scalaweb</strong>, il gestionale interno con cui{" "}
        {d.ragioneSociale} segue clienti, preventivi, progetti e attività del
        proprio team.
      </p>

      <Capitolo n={1} titolo="Titolare del trattamento">
        <p>
          {d.ragioneSociale}, P.IVA {d.partitaIva}, con sede in {d.sede}.
          Telefono {d.telefono}, email{" "}
          <a className="underline" href={`mailto:${d.email}`}>
            {d.email}
          </a>
          . A questo indirizzo si possono inviare tutte le richieste relative
          ai dati personali.
        </p>
      </Capitolo>

      <Capitolo n={2} titolo="A chi si rivolge">
        <p>
          Il CRM non è un servizio aperto al pubblico: vi accedono solo
          dipendenti e collaboratori di Scalaweb, con un account personale
          creato dall&apos;amministratore. L&apos;informativa riguarda:
        </p>
        <Elenco>
          <li>gli utenti del CRM (dipendenti e collaboratori);</li>
          <li>
            i referenti di clienti, potenziali clienti, fornitori e partner le
            cui informazioni sono registrate nel CRM;
          </li>
          <li>gli iscritti alle newsletter gestite dal CRM;</li>
          <li>
            i clienti che usano il link personale per approvare i propri piani
            editoriali.
          </li>
        </Elenco>
      </Capitolo>

      <Capitolo n={3} titolo="Quali dati trattiamo">
        <Elenco>
          <li>
            <strong>Aziende e contatti:</strong> ragione sociale, partita IVA e
            codice fiscale, indirizzi, dati di fatturazione (codice SDI, PEC),
            nome e cognome dei referenti, ruolo, email, telefono.
          </li>
          <li>
            <strong>Attività commerciale e operativa:</strong> opportunità,
            preventivi, contratti, progetti, appuntamenti, compiti, note e la
            corrispondenza di lavoro collegata.
          </li>
          <li>
            <strong>Documenti:</strong> contratti e documenti dei clienti,
            archiviati nello spazio Microsoft SharePoint aziendale.
          </li>
          <li>
            <strong>Credenziali di servizio:</strong> accessi ai servizi
            digitali dei clienti (siti, hosting, social) che ci vengono
            affidati per svolgere il lavoro, conservati in forma cifrata e
            visibili solo a chi ne ha bisogno.
          </li>
          <li>
            <strong>Newsletter:</strong> indirizzo email, nome, stato
            dell&apos;iscrizione e statistiche di invio (aperture, clic,
            disiscrizioni).
          </li>
          <li>
            <strong>Risultati di marketing:</strong> dati statistici aggregati
            delle pagine e delle campagne pubblicitarie dei clienti (ad esempio
            Facebook e Instagram), usati per i report.
          </li>
          <li>
            <strong>Utenti del CRM:</strong> nome, email aziendale, ruolo e
            gruppo, calendario e attività assegnate, e il registro tecnico di
            chi ha modificato o cancellato cosa e quando.
          </li>
        </Elenco>
        <p>
          Non trattiamo categorie particolari di dati (salute, opinioni
          politiche, dati biometrici e simili) né dati giudiziari.
        </p>
      </Capitolo>

      <Capitolo n={4} titolo="Perché li trattiamo e su quale base giuridica">
        <Elenco>
          <li>
            Preparare offerte, stipulare ed eseguire i contratti con i clienti:
            esecuzione del contratto o di misure precontrattuali (art. 6.1.b
            GDPR).
          </li>
          <li>
            Adempiere agli obblighi fiscali, contabili e di legge: obbligo
            legale (art. 6.1.c).
          </li>
          <li>
            Organizzare il lavoro del team, gestire i rapporti commerciali con
            aziende e professionisti, proteggere il sistema e tenere traccia
            delle modifiche: legittimo interesse del Titolare (art. 6.1.f).
          </li>
          <li>
            Inviare newsletter: consenso dell&apos;interessato (art. 6.1.a),
            revocabile in ogni momento dal link presente in ogni email.
          </li>
        </Elenco>
      </Capitolo>

      <Capitolo n={5} titolo="Come li proteggiamo">
        <Elenco>
          <li>accesso solo con credenziali personali e connessione cifrata (HTTPS);</li>
          <li>
            permessi per ruolo e per gruppo: ognuno vede solo le sezioni che
            gli servono;
          </li>
          <li>regole di accesso applicate direttamente sul database;</li>
          <li>cifratura delle credenziali di servizio dei clienti;</li>
          <li>registro delle modifiche e delle cancellazioni.</li>
        </Elenco>
      </Capitolo>

      <Capitolo n={6} titolo="A chi possono essere comunicati">
        <p>
          I dati non vengono venduti né diffusi. Sono accessibili al personale
          autorizzato di Scalaweb e ai fornitori tecnici che ci aiutano a far
          funzionare il CRM, nominati responsabili del trattamento (art. 28
          GDPR):
        </p>
        <Elenco>
          <li>Supabase: database e autenticazione, su server nell&apos;Unione Europea;</li>
          <li>Vercel: hosting dell&apos;applicazione;</li>
          <li>Microsoft: archiviazione dei documenti su SharePoint / Microsoft 365;</li>
          <li>Brevo: invio delle newsletter;</li>
          <li>Meta Platforms: lettura delle statistiche delle pagine e campagne dei clienti;</li>
          <li>Google: servizi di mappe e servizi Google eventualmente collegati (vedi punto 8).</li>
        </Elenco>
        <p>
          Possono inoltre essere comunicati a consulenti fiscali e legali e
          alle autorità, quando la legge lo richiede.
        </p>
      </Capitolo>

      <Capitolo n={7} titolo="Trasferimenti fuori dall'Unione Europea">
        <p>
          Alcuni fornitori (Vercel, Microsoft, Meta, Google) possono trattare
          dati negli Stati Uniti. In questi casi il trasferimento avviene
          verso società aderenti all&apos;EU-U.S. Data Privacy Framework o
          sulla base delle Clausole Contrattuali Standard approvate dalla
          Commissione Europea.
        </p>
      </Capitolo>

      <Capitolo n={8} titolo="Dati provenienti dagli account Google">
        <p>
          Per preparare i report dei risultati, un utente del CRM può
          collegare in <strong>sola lettura</strong> gli account Google che
          Scalaweb gestisce per conto dei propri clienti — Google Analytics,
          Google Search Console, Google Ads e Google Business Profile. Il CRM
          accede soltanto alle statistiche necessarie ai report, e solo con le
          autorizzazioni che l&apos;utente approva nella schermata di consenso
          di Google. Non modifica niente negli account collegati.
        </p>
        <Elenco>
          <li>
            I dati ricevuti dalle API di Google vengono usati solo per comporre
            e mostrare i report del cliente a cui appartengono.
          </li>
          <li>
            Non vengono venduti, non vengono usati per pubblicità e non vengono
            ceduti a terzi, salvo quanto necessario a far funzionare il
            servizio o richiesto dalla legge.
          </li>
          <li>
            Non vengono usati per sviluppare, migliorare o addestrare modelli
            di intelligenza artificiale generalisti.
          </li>
          <li>
            Li vedono solo il personale di Scalaweb che prepara il report e il
            cliente a cui il report è destinato; nessun altro, salvo per
            motivi di sicurezza o quando la legge lo richiede.
          </li>
        </Elenco>
        <p>
          L&apos;uso e il trasferimento ad altre applicazioni delle
          informazioni ricevute dalle API di Google rispettano le{" "}
          <a
            className="underline"
            href="https://developers.google.com/terms/api-services-user-data-policy"
            target="_blank"
            rel="noreferrer"
          >
            Google API Services User Data Policy
          </a>
          , compresi i requisiti di uso limitato («Limited Use»).
          L&apos;utente può revocare l&apos;accesso in ogni momento dalla
          pagina{" "}
          <a
            className="underline"
            href="https://myaccount.google.com/permissions"
            target="_blank"
            rel="noreferrer"
          >
            myaccount.google.com/permissions
          </a>
          ; i dati già copiati nel CRM vengono cancellati su richiesta.
        </p>
      </Capitolo>

      <Capitolo n={9} titolo="Per quanto tempo li conserviamo">
        <Elenco>
          <li>
            dati di clienti, contratti e fatturazione: per la durata del
            rapporto e poi per 10 anni, come previsto dalla legge;
          </li>
          <li>
            potenziali clienti che non hanno concluso un contratto: fino a 24
            mesi dall&apos;ultimo contatto;
          </li>
          <li>newsletter: fino alla disiscrizione;</li>
          <li>
            account degli utenti del CRM: per la durata della collaborazione;
            il registro delle modifiche resta per il tempo necessario a
            ricostruire chi ha fatto cosa.
          </li>
        </Elenco>
      </Capitolo>

      <Capitolo n={10} titolo="Cookie e memoria del browser">
        <p>
          Il CRM usa solo cookie tecnici, indispensabili per mantenere la
          sessione dopo il login, e la memoria locale del browser per
          lavorare più velocemente. Non usa cookie di profilazione né
          strumenti di tracciamento pubblicitario.
        </p>
      </Capitolo>

      <Capitolo n={11} titolo="I diritti dell'interessato">
        <p>
          In ogni momento si può chiedere l&apos;accesso ai propri dati, la
          rettifica, la cancellazione, la limitazione del trattamento, la
          portabilità e ci si può opporre al trattamento (articoli 15-22
          GDPR). Il consenso alla newsletter si può revocare in qualsiasi
          momento. Basta scrivere a{" "}
          <a className="underline" href={`mailto:${d.email}`}>
            {d.email}
          </a>
          .
        </p>
        <p>
          Si ha inoltre il diritto di proporre reclamo al Garante per la
          protezione dei dati personali (
          <a
            className="underline"
            href="https://www.garanteprivacy.it"
            target="_blank"
            rel="noreferrer"
          >
            www.garanteprivacy.it
          </a>
          ).
        </p>
      </Capitolo>

      <Capitolo n={12} titolo="Modifiche a questa informativa">
        <p>
          L&apos;informativa può essere aggiornata quando cambiano le funzioni
          del CRM o la normativa. La versione valida è sempre quella
          pubblicata a questo indirizzo, con la data di ultimo aggiornamento
          indicata in alto.
        </p>
      </Capitolo>
    </PaginaLegale>
  );
}
