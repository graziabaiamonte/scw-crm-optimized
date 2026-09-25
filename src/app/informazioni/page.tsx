import type { Metadata } from "next";
import Link from "next/link";
import { PaginaLegale, Capitolo, Elenco } from "@/components/pagina-legale";
import { DATI_AZIENDA } from "@/lib/dati-azienda";

// LA PAGINA DI PRESENTAZIONE PUBBLICA (25/09/2026). Google Cloud, per
// verificare l'app «Scalaweb Reporting CRM», vuole una home page che si apra
// senza login e che spieghi a cosa serve l'app: la radice del CRM porta al
// login, quindi la home page indicata a Google è questa. Il riassunto in
// inglese in fondo è per i revisori di Google.

export const metadata: Metadata = {
  title: "CRM Scalaweb · Cos'è e a cosa serve",
  description:
    "Il CRM interno di Scalaweb S.r.l.: clienti, preventivi, progetti e report dei risultati di marketing.",
};

export default function PaginaInformazioni() {
  const d = DATI_AZIENDA;
  return (
    <PaginaLegale titolo="CRM Scalaweb — cos'è e a cosa serve">
      <p>
        Il <strong>CRM Scalaweb</strong> è il gestionale interno di{" "}
        {d.ragioneSociale}, agenzia digitale con sede a Quattordio (AL). Lo
        usano i dipendenti e i collaboratori dell&apos;agenzia per seguire i
        clienti dal primo contatto fino ai risultati del lavoro svolto. Non è
        in vendita e non è aperto al pubblico: si accede solo con un account
        creato dall&apos;amministratore.
      </p>

      <Capitolo n={1} titolo="Cosa fa">
        <Elenco>
          <li>
            <strong>Clienti e contatti:</strong> anagrafiche di aziende e
            referenti, storico delle attività commerciali.
          </li>
          <li>
            <strong>Preventivi e contratti:</strong> offerte, condizioni e
            documenti collegati.
          </li>
          <li>
            <strong>Progetti e calendario:</strong> le attività del team, le
            scadenze e gli appuntamenti.
          </li>
          <li>
            <strong>Report dei risultati:</strong> i numeri delle attività di
            marketing svolte per i clienti (sito, social, campagne,
            newsletter), raccolti in un report mensile da consegnare al
            cliente.
          </li>
        </Elenco>
      </Capitolo>

      <Capitolo n={2} titolo="Perché si collega a Google">
        <p>
          Per preparare i report, il CRM può collegarsi in{" "}
          <strong>sola lettura</strong> agli account Google dei clienti che
          Scalaweb gestisce per loro conto, e leggerne le statistiche:
        </p>
        <Elenco>
          <li>Google Analytics — visite e comportamento sul sito;</li>
          <li>Google Search Console — presenza del sito nelle ricerche;</li>
          <li>Google Ads — andamento delle campagne pubblicitarie;</li>
          <li>Google Business Profile — visualizzazioni e interazioni della scheda.</li>
        </Elenco>
        <p>
          I dati servono solo a comporre i report del cliente a cui
          appartengono. Il CRM non modifica niente negli account Google, non
          vende né cede i dati e non li usa per pubblicità. Il collegamento si
          può revocare in qualsiasi momento. Tutti i dettagli sono
          nell&apos;
          <Link className="underline" href="/privacy">
            informativa privacy
          </Link>{" "}
          (punto 8) e nei{" "}
          <Link className="underline" href="/termini">
            termini di servizio
          </Link>
          .
        </p>
      </Capitolo>

      <Capitolo n={3} titolo="Accesso">
        <p>
          Gli utenti autorizzati entrano dalla{" "}
          <Link className="underline" href="/login">
            pagina di accesso
          </Link>
          . Per informazioni: <a className="underline" href={`mailto:${d.email}`}>{d.email}</a>{" "}
          · {d.telefono}.
        </p>
      </Capitolo>

      <section lang="en" className="space-y-3 rounded-xl border border-slate-200 bg-slate-50 p-4">
        <h2 className="text-base font-semibold text-slate-900">In English</h2>
        <p>
          <strong>Scalaweb Reporting CRM</strong> is the internal CRM of{" "}
          {d.ragioneSociale}, a digital agency in Italy. Staff use it to manage
          clients, quotes, projects and schedules, and to produce monthly
          performance reports for the clients the agency works for.
        </p>
        <p>
          The app connects to Google with <strong>read-only</strong> access to
          the Google Analytics, Search Console, Google Ads and Business Profile
          accounts that Scalaweb manages on behalf of its clients, in order to
          include their statistics in those clients&apos; reports. Google user
          data is used only for this purpose, is never sold, never used for
          advertising and never used to train AI models, in accordance with the
          Google API Services User Data Policy, including the Limited Use
          requirements. See our{" "}
          <Link className="underline" href="/privacy">
            privacy policy
          </Link>{" "}
          and{" "}
          <Link className="underline" href="/termini">
            terms of service
          </Link>
          .
        </p>
      </section>
    </PaginaLegale>
  );
}
