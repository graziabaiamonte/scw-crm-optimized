"use client";

// 📅 IL MOTORE DELLO SCADENZIARIO (10/10/2026): gira solo nel CRM di Stefano
// (è l'unico che legge le scadenze) e tiene allineati i compiti nei
// calendari delle persone — vedi `allineaCompitiScadenziario`. Parte quando
// cambia qualcosa (scadenze, spunte, compiti) con un attimo di respiro, così
// una raffica di modifiche fa un giro solo, e una volta all'ora per i giorni
// che entrano nella finestra dei 60.
import { useEffect } from "react";
import { useChiSei } from "@/lib/team-store";
import { useCompiti } from "@/lib/compiti-store";
import { useCosti } from "@/lib/costi-store";
import { getContatto } from "@/lib/contatti-store";
import { allineaPagamentiFornitori } from "@/lib/pagamenti-fornitori";
import { useSincronizzazione } from "@/lib/sincronizzazione";
import {
  STEFANO_ID,
  useAttivitaScadenze,
  useEsecuzioniScadenze,
  allineaCompitiScadenziario,
} from "@/lib/scadenziario";

export function MotoreScadenziario() {
  const chiSei = useChiSei();
  if (chiSei?.id !== STEFANO_ID) return null;
  return <Motore nome={chiSei.nome} />;
}

function Motore({ nome }: { nome: string }) {
  const attivita = useAttivitaScadenze();
  const esecuzioni = useEsecuzioniScadenze();
  const compiti = useCompiti();
  const costi = useCosti();
  // finché il CRM sta scaricando dal database non si tocca niente: con una
  // copia locale indietro si rimetterebbe «da fare» un compito appena
  // spuntato da qualcuno
  // (col login acceso si aspetta il database collegato; senza login — le
  // prove in locale — non c'è niente da aspettare)
  const fase = useSincronizzazione().fase;
  const pronto =
    process.env.NEXT_PUBLIC_AUTH_ATTIVA === "true" ? fase === "attiva" : true;
  useEffect(() => {
    if (!pronto) return;
    const t = setTimeout(() => {
      // 07/11/2026: prima i pagamenti ai fornitori (costi «da pagare entro»
      // → scadenze), poi le scadenze → compiti nel calendario
      allineaPagamentiFornitori(costi, (id) => {
        const a = getContatto(id);
        return a ? a.azienda || a.nome : "";
      }, nome);
      allineaCompitiScadenziario();
    }, 1500);
    return () => clearTimeout(t);
  }, [attivita, esecuzioni, compiti, costi, pronto, nome]);

  useEffect(() => {
    if (!pronto) return;
    const t = setInterval(() => allineaCompitiScadenziario(), 60 * 60 * 1000);
    return () => clearInterval(t);
  }, [pronto]);

  return null;
}
