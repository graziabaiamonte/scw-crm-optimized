"use client";

// 📦 IL MOTORE DEGLI ORDINI AI FORNITORI (14/11/2026): tiene allineati i
// costi degli ordini con lo stato dei loro preventivi. Un ordine legato a un
// preventivo non ancora accettato non ha costo; quando il cliente accetta
// (o il preventivo torna indietro) il costo nasce o si toglie da solo —
// vedi `allineaCostiOrdini`. Gira solo nel CRM della Proprietà (gli ordini
// e i costi sono suoi), con un attimo di respiro dopo ogni modifica e solo
// a database collegato, per non lavorare su una copia indietro.
import { useEffect } from "react";
import { useRole } from "@/components/role-context";
import { useSincronizzazione } from "@/lib/sincronizzazione";
import { allineaCostiOrdini, useOrdini } from "@/lib/ordini-store";
import { useArchivioPreventivi } from "@/lib/archivio-preventivi-store";

export function MotoreOrdini() {
  const { role } = useRole();
  if (role !== "admin") return null;
  return <Motore />;
}

function Motore() {
  const ordini = useOrdini();
  const preventivi = useArchivioPreventivi();
  const fase = useSincronizzazione().fase;
  const pronto =
    process.env.NEXT_PUBLIC_AUTH_ATTIVA === "true" ? fase === "attiva" : true;
  useEffect(() => {
    if (!pronto || ordini.length === 0) return;
    const t = setTimeout(() => allineaCostiOrdini(), 1500);
    return () => clearTimeout(t);
  }, [ordini, preventivi, pronto]);
  return null;
}
