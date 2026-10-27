"use client";

// 🏢 SCEGLI UN'AZIENDA, O CREALA AL VOLO (27/10/2026, richiesta dell'utente:
// «in tutti i punti in cui posso collegare qualcosa a un'azienda, se quella
// che scrivo non c'è spunti fuori aggiungi azienda, così non devo uscire»).
// È la solita casella con ricerca; se il nome scritto non c'è, in fondo
// compare «➕ Aggiungi … come nuova azienda» e si apre qui sotto il modulo
// della nuova azienda (col controllo «Forse esiste già»). Salvata, è già
// scelta.
import { useState } from "react";
import { ComboRicerca } from "@/components/combo-ricerca";
import { NuovaAziendaLampo } from "@/components/nuova-azienda-lampo";
import { useContatti } from "@/lib/contatti-store";

export function ComboAzienda({
  valore,
  onChange,
  dove,
  className,
  ariaLabel = "Azienda",
  placeholder = "Scrivi per cercare…",
  etichettaVuoto = "— nessuna —",
  escludi,
  opzioni: opzioniDate,
}: {
  valore: string;
  /** riceve l'id e il nome dell'azienda scelta o appena creata */
  onChange: (id: string, nome: string) => void;
  /** dove si torna dopo averla creata: «nell'appuntamento», «nel compito»… */
  dove?: string;
  className?: string;
  ariaLabel?: string;
  placeholder?: string;
  etichettaVuoto?: string;
  /** aziende da non proporre (es. quella che si sta unendo) */
  escludi?: string[];
  /** un elenco già pronto (es. solo le aziende di certe zone) */
  opzioni?: { id: string; label: string }[];
}) {
  const aziende = useContatti();
  const [nuova, setNuova] = useState<string | null>(null);
  const opzioni = (
    opzioniDate ?? aziende.map((a) => ({ id: a.id, label: a.azienda || a.nome }))
  ).filter((o) => !escludi?.includes(o.id));
  return (
    <div className="space-y-2">
      <ComboRicerca
        ariaLabel={ariaLabel}
        className={className}
        valore={valore}
        opzioni={opzioni}
        onChange={(id) => onChange(id, opzioni.find((o) => o.id === id)?.label ?? "")}
        placeholder={placeholder}
        etichettaVuoto={etichettaVuoto}
        onCrea={(testo) => setNuova(testo)}
        etichettaCrea={(t) => `➕ Aggiungi «${t}» come nuova azienda`}
      />
      {nuova !== null && (
        <NuovaAziendaLampo
          key={nuova}
          nomeIniziale={nuova}
          dove={dove ?? ""}
          onCreata={(id, nome) => {
            setNuova(null);
            onChange(id, nome);
          }}
          onAnnulla={() => setNuova(null)}
        />
      )}
    </div>
  );
}
