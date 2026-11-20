"use client";

// CLICCA FUORI E SI CHIUDE — vale per tutte le tendine in alto (sveglia,
// rassegna, mail, campana). 01/09/2026, richiesta dell'utente: «se le apro,
// per chiuderle non devo per forza ricliccare sull'icona».
//
// PERCHÉ SERVE UN PEZZO APPOSTA, e non il solito velo invisibile a tutto
// schermo: la testata ha lo sfondo SFOCATO (`backdrop-blur`), e in CSS un
// elemento sfocato diventa il riferimento per tutto quello che sta «fisso»
// dentro di lui. Risultato: un velo `fixed inset-0` messo dentro la testata
// non copriva lo schermo, copriva la striscia della testata — e i click sul
// resto della pagina non incontravano niente. Era il difetto segnalato.
//
// Qui invece si ascolta il click sul documento: niente veli, niente
// impilamenti, e in più cliccando su un'ALTRA icona quella si apre subito
// (col velo, il primo click veniva mangiato dal velo stesso).
import { useEffect, useRef } from "react";

/**
 * Attacca il riferimento al contenitore che racchiude ICONA + TENDINA.
 * L'icona deve stare dentro: altrimenti il click su di lei conterebbe come
 * «fuori» e la tendina si richiuderebbe e riaprirebbe a vuoto.
 *
 * Chiude anche con Esc.
 */
export function useChiudiFuori<T extends HTMLElement>(
  aperto: boolean,
  chiudi: () => void,
) {
  const zona = useRef<T>(null);
  // così l'ascoltatore non va rifatto a ogni disegno
  const chiudiOra = useRef(chiudi);
  chiudiOra.current = chiudi;

  useEffect(() => {
    if (!aperto) return;

    // UNA FINESTRA APERTA SOPRA LA TENDINA (20/11/2026, la nota dello
    // step): sta fuori dalla tendina ma ci appartiene. Chi la apre la marca
    // con data-sopra-tendine: i suoi click e il suo Esc non chiudono la tendina.
    const sopra = () => !!document.querySelector("[data-sopra-tendine]");
    const fuori = (e: Event) => {
      const dove = e.target as Node | null;
      if ((dove as Element | null)?.closest?.("[data-sopra-tendine]")) return;
      if (dove && zona.current && !zona.current.contains(dove)) chiudiOra.current();
    };
    const esc = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !sopra()) chiudiOra.current();
    };

    // `mousedown` e non `click`: si chiude appena si preme, come fanno i
    // menù di Windows e di Outlook. Il tocco sul telefono ha il suo evento.
    document.addEventListener("mousedown", fuori);
    document.addEventListener("touchstart", fuori);
    document.addEventListener("keydown", esc);
    return () => {
      document.removeEventListener("mousedown", fuori);
      document.removeEventListener("touchstart", fuori);
      document.removeEventListener("keydown", esc);
    };
  }, [aperto]);

  return zona;
}
