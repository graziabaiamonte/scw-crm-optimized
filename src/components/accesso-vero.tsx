"use client";

// L'AGGANCIO TRA IL LOGIN VERO E IL CRM.
// Se c'è una sessione Supabase, questo componente legge il profilo
// (`mio_profilo`: ruolo, stato, specializzazioni) e lo IMPONE all'app:
// ruolo e "chi sei" non si scelgono più a mano, li dice l'account.
// Se non c'è nessuna sessione, non fa niente: vale il selettore finto,
// finché l'interruttore NEXT_PUBLIC_AUTH_ATTIVA non chiude la porta.
import { useEffect } from "react";
import { usePathname, useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { useRole } from "@/components/role-context";
import { setChiSei } from "@/lib/team-store";
import { setProfiloVero } from "@/lib/accesso-store";
import type { Capability, Role } from "@/lib/roles";
import { DUE_PASSAGGI_ATTIVI, PAGINA_VERIFICA } from "@/lib/due-passaggi";

type Profilo = {
  id: string;
  nome: string;
  email: string | null;
  ruolo: Role;
  stato: "in_attesa" | "attivo" | "sospeso";
  accesso_totale: boolean;
  specializzazioni: Capability[] | null;
};

export function AccessoVero() {
  const { impostaDaPersona } = useRole();
  const router = useRouter();
  const percorso = usePathname();

  useEffect(() => {
    const supabase = createClient();
    let vivo = true;

    const applica = async () => {
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (!vivo) return;
      if (!user) {
        setProfiloVero(null); // nessun login: si va come oggi
        return;
      }

      // IL SECONDO PASSAGGIO (03/10/2026): finché non c'è il codice
      // dell'app, niente profilo e niente sincronizzazione — si va alla
      // pagina della verifica (la porta del server fa lo stesso)
      if (DUE_PASSAGGI_ATTIVI) {
        const { data: livello } =
          await supabase.auth.mfa.getAuthenticatorAssuranceLevel();
        if (!vivo) return;
        if (livello?.currentLevel !== "aal2") {
          // le pagine pubbliche restano leggibili anche a metà accesso
          const libere = [
            PAGINA_VERIFICA,
            "/esci",
            "/login",
            "/in-attesa",
            "/reimposta-password",
            "/piano-cliente",
            "/privacy",
            "/termini",
            "/informazioni",
          ];
          if (!libere.some((x) => window.location.pathname.startsWith(x)))
            router.replace(PAGINA_VERIFICA);
          return;
        }
      }

      const { data, error } = await supabase.rpc("mio_profilo");
      if (!vivo) return;
      // errore di rete/servizio: non si decide niente su un dato mancante
      if (error) return;
      const p = (data as Profilo[] | null)?.[0];
      if (!p) {
        // SESSIONE VERA MA NESSUNA SCHEDA COLLEGATA (20/08/2026: successo
        // al capo — tendina finta e nessun Esci, «non mi permette di
        // uscire»): meglio dirlo chiaro che restare a metà.
        if (!percorso.startsWith("/in-attesa")) router.replace("/in-attesa");
        return;
      }

      setProfiloVero({
        id: p.id,
        nome: p.nome,
        email: p.email,
        ruolo: p.ruolo,
        stato: p.stato,
        accessoTotale: p.accesso_totale,
        specializzazioni: p.specializzazioni ?? [],
      });

      if (p.stato !== "attivo") {
        // account non ancora approvato (o sospeso): fuori dalle pagine
        if (!percorso.startsWith("/in-attesa")) router.replace("/in-attesa");
        return;
      }

      // ruolo, specializzazioni e "chi sei" arrivano dall'account:
      // un venditore NON può vedere il CRM da CEO o da operativo
      impostaDaPersona(p.ruolo, p.specializzazioni ?? undefined);
      setChiSei(p.id);

      // COL LOGIN SI ACCENDE LA SINCRONIZZAZIONE: il database è la fonte,
      // il browser la cache. Se la fusione iniziale ha cambiato i dati
      // locali, una ricarica sola per rileggerli (il segnalibro evita il
      // giro a vuoto: alla seconda passata la fusione non cambia niente).
      // PRIMA della sincronizzazione: via gli eventuali orfani locali
      // (report/widget di persone eliminate) e i report/widget DI ALTRI
      // rimasti in questo browser (cambio di utente sulla stessa macchina):
      // il database li rifiuterebbe a ogni spinta, spia rossa fissa.
      const {
        riparaOrfaniReportWidget,
        riparaPerUtente,
        bonificaFineCollaudo,
        bonificaContattiProva,
        ripartenzaScadenze,
        azzeraPerLeProve,
        ripartenzaDateDecise,
        rimuoviCancellatePerSempre,
        scollegaAziendeMorte,
      } = await import("@/lib/riparazioni");
      // via il lavoro di prova rimasto in QUESTO browser (una volta sola):
      // la fusione poi riscarica dal database solo ciò che esiste davvero
      bonificaFineCollaudo();
      bonificaContattiProva();
      ripartenzaScadenze();
      azzeraPerLeProve();
      ripartenzaDateDecise();
      // e le righe cancellate apposta, che l'unione farebbe risorgere
      rimuoviCancellatePerSempre();
      // e via i collegamenti ad aziende/persone che non esistono più:
      // una riga avvelenata fa fallire la spinta di tutta la sua tabella
      scollegaAziendeMorte();
      riparaOrfaniReportWidget();
      riparaPerUtente(p.id, p.ruolo === "admin");

      // LE RICORRENZE SENZA FINE si allungano da sole (08/09/2026): un
      // «per sempre» in realtà è un elenco di copie lungo due anni, e a
      // ogni accesso si controlla se sta per finire. Ognuno tiene avanti
      // le proprie, così cinque browser non riscrivono le stesse righe.
      const { prolungaSerieCompiti } = await import("@/lib/compiti-store");
      const { prolungaSerieEventi } = await import("@/lib/eventi-store");
      prolungaSerieCompiti(p.id);
      prolungaSerieEventi(p.id);

      const { avviaSincronizzazione } = await import("@/lib/sincronizzazione");
      const cambiato = await avviaSincronizzazione();
      if (cambiato && !sessionStorage.getItem("crm-sync-ricaricato")) {
        sessionStorage.setItem("crm-sync-ricaricato", "1");
        window.location.reload();
      }
    };

    applica();
    // Si riapplica a ogni cambio di sessione (login/logout, anche in
    // un'altra scheda). ⚠️ MAI chiamare Supabase direttamente dentro questa
    // notifica: la libreria tiene un lucchetto durante il login, e una
    // chiamata da qui dentro lo aspetterebbe all'infinito (il pulsante
    // «Entra» resterebbe su "Un attimo…"). Il setTimeout la sposta fuori.
    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange(() => {
      setTimeout(() => {
        if (vivo) applica();
      }, 0);
    });
    return () => {
      vivo = false;
      subscription.unsubscribe();
    };
    // impostaDaPersona/router sono stabili; il percorso serve solo al redirect
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return null;
}
