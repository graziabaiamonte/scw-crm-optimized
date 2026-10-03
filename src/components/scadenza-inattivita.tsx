"use client";

// L'USCITA PER INATTIVITÀ (03/10/2026, punto S7 del piano di sicurezza).
// Decisione dell'utente: dopo 4 ORE senza usare il CRM si esce da soli, con
// l'uscita sicura (prima tutto sul database, poi la copia nel browser si
// svuota). L'ultima attività sta in una chiave del browser condivisa fra le
// schede: chi lavora in una scheda tiene vive anche le altre. Se il
// computer era spento o in sospensione da più di 4 ore, al risveglio si
// esce subito.
import { useEffect } from "react";
import { useProfiloVero } from "@/lib/accesso-store";
import { esciInSicurezza } from "@/lib/uscita-sicura";
import { CHIAVE_ULTIMA_ATTIVITA, segnaAttivita } from "@/lib/attivita";

const LIMITE_MS = 4 * 60 * 60 * 1000; // 4 ore
const OGNI_QUANTO_SI_SEGNA = 30_000; // l'attività si scrive al massimo ogni 30 s
const OGNI_QUANTO_SI_CONTROLLA = 60_000;

function ultimaAttivita(): number | null {
  try {
    const v = Number(localStorage.getItem(CHIAVE_ULTIMA_ATTIVITA));
    return Number.isFinite(v) && v > 0 ? v : null;
  } catch {
    return null;
  }
}

export function ScadenzaInattivita() {
  const profilo = useProfiloVero();
  const dentro = !!profilo && profilo.stato === "attivo";

  useEffect(() => {
    if (!dentro) return;
    let uscendo = false;
    let ultimaScritta = 0;

    const controlla = async () => {
      if (uscendo) return;
      const ultima = ultimaAttivita();
      if (ultima == null) {
        segnaAttivita();
        return;
      }
      if (Date.now() - ultima < LIMITE_MS) return;
      uscendo = true;
      const esito = await esciInSicurezza({ motivo: "inattivita" });
      // qualcosa non è salito: si esce lo stesso, tenendo la copia (le
      // modifiche partono al prossimo accesso) — mai lasciare aperto
      if (!esito.ok) await esciInSicurezza({ motivo: "inattivita", tieniCopia: true });
    };

    const attivita = () => {
      const ora = Date.now();
      if (ora - ultimaScritta < OGNI_QUANTO_SI_SEGNA) return;
      ultimaScritta = ora;
      segnaAttivita();
    };

    // appena dentro: se il computer è rimasto fermo troppo, si esce subito
    void controlla();
    const eventi = ["pointerdown", "keydown", "wheel", "touchstart", "mousemove"];
    eventi.forEach((e) => window.addEventListener(e, attivita, { passive: true }));
    const timer = setInterval(() => void controlla(), OGNI_QUANTO_SI_CONTROLLA);
    const alRitorno = () => {
      if (document.visibilityState === "visible") void controlla();
    };
    document.addEventListener("visibilitychange", alRitorno);
    return () => {
      eventi.forEach((e) => window.removeEventListener(e, attivita));
      clearInterval(timer);
      document.removeEventListener("visibilitychange", alRitorno);
    };
  }, [dentro]);

  return null;
}
