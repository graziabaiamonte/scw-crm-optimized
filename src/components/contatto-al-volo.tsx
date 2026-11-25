"use client";

// IL CONTATTO AL VOLO (09/09/2026) — il pulsante in alto, sempre a
// portata di mano: un nominativo raccolto al telefono o a una fiera si
// segna in dieci secondi, senza andare nell'anagrafica. Nome, un recapito,
// l'azienda se c'è (esistente o nuova, la crea da sé), una prima riga di
// diario e il «risentire il». Obbligatorio solo il nome — regola
// dell'utente: veloce, niente maschere perfette e vuote.
import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { UserPlus, X, Check } from "lucide-react";
import { cn } from "@/lib/utils";
import { useRole } from "@/components/role-context";
import {
  useContatti,
  addContatto,
  relazioneDi,
  zoneVisibili,
} from "@/lib/contatti-store";
import { addPersonaContatto } from "@/lib/persone-store";
import { useAreeOperative } from "@/lib/aree-operative-store";
import { registraStep, pianificaStep, apriOpportunita, alleNove } from "@/lib/vendite";
import { BottoneSalva, AvvisoCampo } from "@/components/bottone-salva";
import { CampoRisentire } from "@/components/diario-contatto";
import {
  AvvisoAziendeSimili,
  useControlloDoppioni,
} from "@/components/avviso-aziende-simili";

export function ContattoAlVolo() {
  const { role } = useRole();
  const aziende = useContatti();
  const [aperto, setAperto] = useState(false);
  const [nome, setNome] = useState("");
  const [telefono, setTelefono] = useState("");
  const [email, setEmail] = useState("");
  const [aziendaTesto, setAziendaTesto] = useState("");
  const [nota, setNota] = useState("");
  const [risentire, setRisentire] = useState("");
  // le AREE OPERATIVE a cui è interessato: per ognuna nasce un'OPPORTUNITÀ
  // con la sua timeline nel calendario vendite
  const aree = useAreeOperative();
  const [areeScelte, setAreeScelte] = useState<string[]>([]);
  const [errore, setErrore] = useState("");
  const [fatto, setFatto] = useState<{ id: string; nome: string } | null>(
    null,
  );
  const scatola = useRef<HTMLDivElement>(null);
  // ESISTE GIÀ? (13/10/2026, il caso Canobbio): conta solo se l'azienda
  // scritta è NUOVA — quella col nome esatto si aggancia già da sé
  const aziendaScritta = aziendaTesto.trim().toLowerCase();
  const nuovaAzienda =
    !!aziendaScritta &&
    !aziende.some(
      (a) =>
        zoneVisibili(role).includes(relazioneDi(a)) &&
        (a.azienda || a.nome).toLowerCase() === aziendaScritta,
    );
  const doppioni = useControlloDoppioni(
    nuovaAzienda ? { nome: aziendaTesto, telefono, email } : { nome: "" },
  );
  const [insistito, setInsistito] = useState(false);

  // si chiude con Esc o cliccando fuori
  useEffect(() => {
    if (!aperto) return;
    const tasto = (e: KeyboardEvent) => {
      if (e.key === "Escape") setAperto(false);
    };
    const fuori = (e: MouseEvent) => {
      if (scatola.current && !scatola.current.contains(e.target as Node))
        setAperto(false);
    };
    document.addEventListener("keydown", tasto);
    document.addEventListener("mousedown", fuori);
    return () => {
      document.removeEventListener("keydown", tasto);
      document.removeEventListener("mousedown", fuori);
    };
  }, [aperto]);

  // gli operativi non fanno vendita: il pulsante non gli serve
  if (role === "operativo") return null;

  const zone = zoneVisibili(role);
  const elenco = aziende
    .filter((a) => zone.includes(relazioneDi(a)))
    .map((a) => ({ id: a.id, nome: a.azienda || a.nome }))
    .sort((a, b) => a.nome.localeCompare(b.nome));

  const azzera = () => {
    setNome("");
    setTelefono("");
    setEmail("");
    setAziendaTesto("");
    setNota("");
    setRisentire("");
    setAreeScelte([]);
    setErrore("");
  };

  const salva = () => {
    if (!nome.trim()) {
      setErrore("Basta il nome, ma quello ci vuole.");
      return;
    }
    setErrore("");
    if (doppioni.daControllare) {
      setInsistito(true);
      return;
    }
    // L'AZIENDA: se il nome scritto è già in anagrafica si aggancia
    // quella; altrimenti nasce un'azienda nuova nella zona Contatti,
    // segnata a freddo, col nominativo come referente.
    let aziendaId: string | undefined;
    let aziendaNome: string | undefined;
    const t = aziendaTesto.trim();
    if (t) {
      const esistente = elenco.find(
        (a) => a.nome.toLowerCase() === t.toLowerCase(),
      );
      if (esistente) {
        aziendaId = esistente.id;
        aziendaNome = esistente.nome;
      } else {
        const nuova = addContatto({
          nome: nome.trim(),
          azienda: t,
          telefono: telefono.trim() || undefined,
          email: email.trim() || undefined,
          tipo: "lead",
          relazione: "contatto",
          stage: "nuovo",
          fonte: "chiamata",
          temperatura: "freddo",
          // le aree scelte qui; se nessuna, l'anagrafica le mette tutte
          // (25/11/2026: niente schede senza area)
          areeOperative: areeScelte.length ? areeScelte : undefined,
        });
        // creata dopo «è un'altra»: lo sa la Proprietà (13/10/2026)
        doppioni.avvisaSeCreata(t);
        aziendaId = nuova.id;
        aziendaNome = t;
      }
    }
    const p = addPersonaContatto({
      nome: nome.trim(),
      aziendaId,
      aziendaNome,
      telefono: telefono.trim() || undefined,
      email: email.trim() || undefined,
      risentireIl: risentire || undefined,
      areeOperative: areeScelte.length ? areeScelte : undefined,
    });
    // le OPPORTUNITÀ: una per area scelta (la prima raccoglie il promemoria)
    const opps = areeScelte.map((areaId) =>
      apriOpportunita({ personaId: p.id, aziendaId, areaId }),
    );
    const opportunitaId = opps[0]?.id;
    // la prima riga del diario, se c'è qualcosa da ricordare; il «risentire
    // il» diventa uno step in programma nel calendario vendite
    if (nota.trim()) {
      registraStep({
        personaId: p.id,
        aziendaId,
        opportunitaId,
        tipo: "nota",
        testo: nota,
        risentireIl: risentire,
      });
    } else if (risentire) {
      pianificaStep({
        personaId: p.id,
        aziendaId,
        opportunitaId,
        tipo: "chiamata",
        quando: alleNove(risentire),
        testo: "Risentire",
      });
    }
    setFatto({ id: p.id, nome: p.nome });
    azzera();
  };

  return (
    <div ref={scatola} className="relative shrink-0">
      <button
        type="button"
        onClick={() => {
          setAperto((v) => !v);
          setFatto(null);
        }}
        aria-label="Contatto al volo"
        title="Contatto al volo: segna un nominativo in dieci secondi"
        className={cn(
          "grid h-9 w-9 place-items-center rounded-lg",
          aperto
            ? "bg-slate-900 text-white"
            : "text-slate-500 hover:bg-slate-100",
        )}
      >
        <UserPlus className="h-5 w-5" />
      </button>

      {aperto && (
        <div className="absolute right-0 top-11 z-50 w-[min(94vw,24rem)] rounded-xl border border-slate-200 bg-white p-3 shadow-lg">
          <div className="mb-2 flex items-center justify-between gap-2">
            <span className="text-sm font-semibold text-slate-800">
              Contatto al volo
            </span>
            <button
              type="button"
              onClick={() => setAperto(false)}
              aria-label="Chiudi"
              className="grid h-7 w-7 place-items-center rounded-lg text-slate-400 hover:bg-slate-100"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          {fatto && (
            <div className="mb-2 flex flex-wrap items-center gap-2 rounded-lg bg-emerald-50 px-2.5 py-1.5 text-xs text-emerald-800">
              <Check className="h-3.5 w-3.5" />
              <span className="font-medium">{fatto.nome}</span> salvato.
              <Link
                href={`/contatti?apri=${fatto.id}`}
                onClick={() => setAperto(false)}
                className="font-medium underline hover:no-underline"
              >
                Apri la scheda
              </Link>
            </div>
          )}

          <form
            onSubmit={(e) => {
              e.preventDefault();
              salva();
            }}
            className="grid gap-2"
          >
            <label className="relative block">
              <input
                value={nome}
                onChange={(e) => {
                  setNome(e.target.value);
                  if (errore) setErrore("");
                }}
                autoFocus
                placeholder="Nome e cognome"
                aria-label="Nome e cognome"
                className={cn("input !py-1.5 text-sm", errore && "border-red-400")}
              />
              <AvvisoCampo testo={errore} />
            </label>
            <div className="grid grid-cols-2 gap-2">
              <input
                value={telefono}
                onChange={(e) => setTelefono(e.target.value)}
                placeholder="Telefono"
                aria-label="Telefono"
                inputMode="tel"
                className="input !py-1.5 text-sm"
              />
              <input
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="Email"
                aria-label="Email"
                inputMode="email"
                className="input !py-1.5 text-sm"
              />
            </div>
            {/* scrivendo si cerca fra le aziende; un nome nuovo la crea */}
            <input
              value={aziendaTesto}
              onChange={(e) => setAziendaTesto(e.target.value)}
              list="aziende-al-volo"
              placeholder="Azienda (esistente o nuova, facoltativa)"
              aria-label="Azienda"
              className="input !py-1.5 text-sm"
            />
            <datalist id="aziende-al-volo">
              {elenco.map((a) => (
                <option key={a.id} value={a.nome} />
              ))}
            </datalist>
            <AvvisoAziendeSimili
              simili={doppioni.simili}
              daControllare={doppioni.daControllare}
              onConferma={doppioni.conferma}
              // «usa quella»: il nome esatto, così il contatto si aggancia
              onScegli={(a) => setAziendaTesto(a.azienda || a.nome)}
              etichettaScegli="Usa quella"
              insistito={insistito}
            />
            <input
              value={nota}
              onChange={(e) => setNota(e.target.value)}
              placeholder="Cosa ci siamo detti… (facoltativo)"
              aria-label="Prima nota"
              className="input !py-1.5 text-sm"
            />
            {/* interessato a… → un'opportunità per area, con la sua timeline */}
            {aree.length > 0 && (
              <div className="flex flex-wrap items-center gap-1">
                <span className="text-xs font-medium text-slate-500">
                  Interessato a
                </span>
                {aree.map((a) => {
                  const attiva = areeScelte.includes(a.id);
                  return (
                    <button
                      key={a.id}
                      type="button"
                      onClick={() =>
                        setAreeScelte(
                          attiva
                            ? areeScelte.filter((x) => x !== a.id)
                            : [...areeScelte, a.id],
                        )
                      }
                      className={cn(
                        "rounded-full border px-2 py-0.5 text-[11px] font-medium",
                        attiva
                          ? "border-blue-700 bg-blue-700 text-white"
                          : "border-slate-200 bg-white text-slate-600 hover:border-slate-400",
                      )}
                    >
                      {a.nome}
                    </button>
                  );
                })}
              </div>
            )}
            <CampoRisentire valore={risentire} onChange={setRisentire} />
            <div className="flex items-center justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => setAperto(false)}
                className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-50"
              >
                Chiudi
              </button>
              <BottoneSalva onSalva={salva} className="!px-3 !py-1.5 !text-xs">
                Salva contatto
              </BottoneSalva>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
