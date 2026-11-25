"use client";

// ➕ NUOVA AZIENDA AL VOLO (21/09/2026 nel preventivo; dal 27/10/2026 in
// tutti i punti dove si collega qualcosa a un'azienda, richiesta
// dell'utente: «se l'azienda che scrivo non è presente spunti fuori
// aggiungi azienda, così non devo uscire»). Ragione sociale (già scritta
// nella ricerca), telefono, email, chi la segue; prima di salvare il
// controllo «Forse esiste già» (13/10/2026, il caso Canobbio).
import { useState } from "react";
import { cn } from "@/lib/utils";
import { SceltaAree, erroreAree } from "@/components/scelta-aree";
import { addContatto } from "@/lib/contatti-store";
import { useGruppi } from "@/lib/gruppi-store";
import { useChiSei } from "@/lib/team-store";
import { BottoneSalva, AvvisoCampo } from "@/components/bottone-salva";
import {
  AssegnatoA,
  useAssegnatoIniziale,
  avvisaAssegnati,
} from "@/components/assegnato-a";
import {
  AvvisoAziendeSimili,
  useControlloDoppioni,
} from "@/components/avviso-aziende-simili";

export function NuovaAziendaLampo({
  onCreata,
  onAnnulla,
  nomeIniziale = "",
  dove = "nel preventivo",
}: {
  onCreata: (id: string, nome: string) => void;
  onAnnulla: () => void;
  /** il nome già scritto nella casella di ricerca (27/10/2026) */
  nomeIniziale?: string;
  /** dove si torna: «nel preventivo», «nell'appuntamento»… */
  dove?: string;
}) {
  const gruppi = useGruppi();
  const chiSei = useChiSei();
  const [ragione, setRagione] = useState(nomeIniziale);
  const [telefono, setTelefono] = useState("");
  const [email, setEmail] = useState("");
  const [assegnati, setAssegnati] = useState<string[]>(useAssegnatoIniziale());
  const [errore, setErrore] = useState("");
  // le aree operative: almeno una (25/11/2026)
  const [aree, setAree] = useState<string[]>([]);
  const [provato, setProvato] = useState(false);
  // ESISTE GIÀ? (13/10/2026, il caso Canobbio: due aziende, due cartelle)
  const doppioni = useControlloDoppioni({ nome: ragione, telefono, email });
  const [insistito, setInsistito] = useState(false);

  const salva = () => {
    if (!ragione.trim()) {
      setErrore("Scrivi la ragione sociale per salvare.");
      return;
    }
    if (erroreAree(aree)) {
      setProvato(true);
      return;
    }
    setErrore("");
    if (doppioni.daControllare) {
      setInsistito(true);
      return;
    }
    const creata = addContatto({
      tipo: "lead",
      relazione: "contatto",
      nome: "",
      azienda: ragione.trim(),
      telefono: telefono.trim() || undefined,
      email: email.trim() || undefined,
      areeOperative: aree,
      assegnatiA: assegnati,
      stage: "nuovo",
    });
    // creata dopo «è un'altra»: lo sa la Proprietà (13/10/2026)
    doppioni.avvisaSeCreata(ragione);
    avvisaAssegnati({
      ids: assegnati,
      gruppi,
      tipo: "azienda",
      cosa: ragione.trim(),
      azione: "creato",
      href: creata ? `/vendita/${creata.id}` : "/aziende",
      daId: chiSei?.id,
      daNome: chiSei?.nome,
    });
    if (creata) onCreata(creata.id, ragione.trim());
  };

  return (
    <div className="grid gap-3 rounded-xl border-2 border-emerald-200 bg-emerald-50/40 p-3 sm:grid-cols-3">
      <p className="text-xs text-emerald-800 sm:col-span-3">
        Nuova azienda in anagrafica: appena salvata torni qui, già collegata
        {dove ? ` ${dove}` : ""}.
      </p>
      <label className="relative block">
        <span className="mb-1 block text-xs font-medium text-slate-500">
          Ragione sociale *
        </span>
        <input
          value={ragione}
          onChange={(e) => {
            setRagione(e.target.value);
            if (errore) setErrore("");
          }}
          autoFocus
          placeholder="Es. Rossi SRL"
          className={cn("input", errore && "border-red-400")}
        />
        <AvvisoCampo testo={errore} />
      </label>
      <label className="block">
        <span className="mb-1 block text-xs font-medium text-slate-500">
          Telefono
        </span>
        <input
          value={telefono}
          onChange={(e) => setTelefono(e.target.value)}
          className="input"
        />
      </label>
      <label className="block">
        <span className="mb-1 block text-xs font-medium text-slate-500">
          Email
        </span>
        <input
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          className="input"
        />
      </label>
      {doppioni.simili.length > 0 && (
        <div className="sm:col-span-3">
          <AvvisoAziendeSimili
            simili={doppioni.simili}
            daControllare={doppioni.daControllare}
            onConferma={doppioni.conferma}
            // dal preventivo si collega quella che c'è già, senza crearne
            // un'altra (e un'altra cartella su SharePoint)
            onScegli={(a) => onCreata(a.id, a.azienda || a.nome)}
            etichettaScegli={`Usa quella ${dove}`.trim()}
            insistito={insistito}
          />
        </div>
      )}
      <div className="sm:col-span-3">
        <SceltaAree value={aree} onChange={setAree} mostraErrore={provato} compatta />
      </div>
      <div className="sm:col-span-3">
        <AssegnatoA value={assegnati} onChange={setAssegnati} />
      </div>
      <div className="flex items-end justify-end gap-2 sm:col-span-3">
        <button
          type="button"
          onClick={onAnnulla}
          className="rounded-lg border border-slate-200 bg-white px-4 py-2 text-sm font-medium text-slate-600 hover:bg-slate-50"
        >
          Annulla
        </button>
        <BottoneSalva onSalva={salva}>{`Salva e usa ${dove}`.trim()}</BottoneSalva>
      </div>
    </div>
  );
}
