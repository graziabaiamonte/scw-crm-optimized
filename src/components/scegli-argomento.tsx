"use client";

// Campo "ARGOMENTO": due tendine affiancate — prima CHE COSA (azienda,
// contatto, prodotto/servizio, preventivo, voce di preventivo), poi QUALE.
// Restituisce anche l'azienda a cui la cosa fa capo, così il record resta
// agganciato alla scheda del cliente qualunque argomento si scelga.
import { ComboRicerca } from "@/components/combo-ricerca";
import { ComboAzienda } from "@/components/combo-azienda";
import { useContatti } from "@/lib/contatti-store";
import { usePersone } from "@/lib/persone-store";
import { useServizi } from "@/lib/servizi-store";
import { useArchivioPreventivi } from "@/lib/archivio-preventivi-store";
import {
  ARGOMENTI,
  ARGOMENTO_LABELS,
  type Argomento,
  type ArgomentoTipo,
} from "@/lib/argomenti";

export function ScegliArgomento({
  tipo,
  id,
  onChange,
  etichetta = "Argomento",
  dove,
}: {
  tipo: ArgomentoTipo;
  id: string;
  /** riceve tutto quello che va salvato sul record */
  onChange: (scelta: Argomento & { tipo: ArgomentoTipo; id: string }) => void;
  etichetta?: string;
  /** dove si torna creando un'azienda al volo («nell'appuntamento»…) */
  dove?: string;
}) {
  const aziende = useContatti();
  const persone = usePersone();
  const servizi = useServizi();
  const preventivi = useArchivioPreventivi();

  const opzioni = (() => {
    switch (tipo) {
      case "azienda":
        return aziende.map((a) => ({ id: a.id, label: a.azienda || a.nome }));
      case "contatto":
        return persone.map((p) => ({
          id: p.id,
          label: p.aziendaNome ? `${p.nome} · ${p.aziendaNome}` : p.nome,
        }));
      case "servizio":
        return servizi.map((s) => ({
          id: s.id,
          label: `${s.codice} · ${s.nome}`,
        }));
      case "preventivo":
        return preventivi.map((p) => ({
          id: p.id,
          label: `${p.cliente} · ${new Date(p.data).toLocaleDateString("it-IT")} · ${p.righe.length} voci`,
        }));
      case "voce_preventivo":
        return preventivi.flatMap((p) =>
          p.righe.map((r) => ({
            id: `${p.id}:${r.codice}`,
            label: `${p.cliente} · ${r.nome}`,
          })),
        );
    }
  })();

  // L'azienda di riferimento, ricavata da ciò che si è scelto.
  const aziendaDi = (t: ArgomentoTipo, scelto: string, nomeNuova?: string) => {
    const da = (aziendaId?: string) => {
      const a = aziende.find((x) => x.id === aziendaId);
      // appena creata al volo: non è ancora nell'elenco di questo giro
      if (!a && aziendaId && nomeNuova) return { aziendaId, aziendaNome: nomeNuova };
      return a
        ? { aziendaId: a.id, aziendaNome: a.azienda || a.nome }
        : { aziendaId: undefined, aziendaNome: undefined };
    };
    if (!scelto) return da(undefined);
    switch (t) {
      case "azienda":
        return da(scelto);
      case "contatto":
        return da(persone.find((p) => p.id === scelto)?.aziendaId);
      case "preventivo":
        return da(preventivi.find((p) => p.id === scelto)?.contattoId);
      case "voce_preventivo":
        return da(
          preventivi.find((p) => p.id === scelto.split(":")[0])?.contattoId,
        );
      default:
        return da(undefined);
    }
  };

  const scegli = (t: ArgomentoTipo, scelto: string, nomeNuova?: string) =>
    onChange({
      tipo: t,
      id: scelto,
      collegatoTipo: scelto ? t : undefined,
      collegatoId: scelto || undefined,
      collegatoNome: opzioni.find((o) => o.id === scelto)?.label ?? (scelto ? nomeNuova : undefined),
      ...aziendaDi(t, scelto, nomeNuova),
    });

  return (
    <div className="grid gap-2 sm:grid-cols-2">
      <label className="block">
        <span className="mb-1 block text-xs font-medium text-slate-500">
          {etichetta} <span className="text-slate-400">(facoltativo)</span>
        </span>
        <select
          value={tipo}
          onChange={(e) => scegli(e.target.value as ArgomentoTipo, "")}
          className="input"
        >
          {ARGOMENTI.map((a) => (
            <option key={a} value={a}>
              {ARGOMENTO_LABELS[a]}
            </option>
          ))}
        </select>
      </label>
      <div className="block">
        <span className="mb-1 block text-xs font-medium text-slate-500">
          {ARGOMENTO_LABELS[tipo]}
        </span>
        {/* un'azienda che non c'è si crea qui (27/10/2026) */}
        {tipo === "azienda" ? (
          <ComboAzienda
            ariaLabel={ARGOMENTO_LABELS[tipo]}
            className="[&_button]:py-2 [&_input]:py-2"
            valore={id}
            onChange={(v, nome) => scegli(tipo, v, nome)}
            etichettaVuoto="— Nessuno —"
            dove={dove}
          />
        ) : (
          <ComboRicerca
            ariaLabel={ARGOMENTO_LABELS[tipo]}
            className="[&_button]:py-2 [&_input]:py-2"
            valore={id}
            opzioni={opzioni}
            onChange={(v) => scegli(tipo, v)}
            etichettaVuoto="— Nessuno —"
            placeholder="Scrivi per cercare…"
          />
        )}
      </div>
    </div>
  );
}
