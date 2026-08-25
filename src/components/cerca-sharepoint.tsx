"use client";

// MASCHERA DI RICERCA DOCUMENTI su SharePoint.
// Il file resta su SharePoint: nel CRM si salva solo il COLLEGAMENTO.
// Dal 25/08/2026 la promessa è mantenuta: con le credenziali Microsoft
// dell'archivio si SFOGLIA «Progetti Attivi» direttamente qui dentro —
// un click sul file e il collegamento si compila da solo. La ricerca
// esterna e l'incolla-link a mano restano come strade di riserva.
import { useEffect, useState } from "react";
import {
  Search,
  ExternalLink,
  Link2,
  X,
  FileText,
  Folder,
  ChevronRight,
  Check,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { BottoneSalva, AvvisoCampo } from "@/components/bottone-salva";
import { useImpostazioni, ricercaSharepoint } from "@/lib/impostazioni-store";
import { nomeDaLink } from "@/lib/documenti-store";

export function CercaSharepoint({
  cartellaIniziale,
  onIncorpora,
  onAnnulla,
}: {
  /** la cartella del cliente in «Progetti Attivi»: si parte da lì */
  cartellaIniziale?: string;
  onIncorpora: (d: {
    link: string;
    nome: string;
    descrizione?: string;
  }) => void;
  onAnnulla: () => void;
}) {
  const { sharepointUrl } = useImpostazioni();
  const [cerca, setCerca] = useState("");
  const [link, setLink] = useState("");
  const [nome, setNome] = useState("");
  const [descrizione, setDescrizione] = useState("");
  const [errore, setErrore] = useState("");

  const urlRicerca = ricercaSharepoint(sharepointUrl, cerca);

  // Incollando l'indirizzo, il nome del file si compila da solo.
  const cambiaLink = (v: string) => {
    setLink(v);
    if (errore) setErrore("");
    if (v.trim() && !nome.trim()) setNome(nomeDaLink(v));
  };

  const incorpora = () => {
    if (!link.trim()) {
      setErrore("Serve l'indirizzo del file su SharePoint.");
      return;
    }
    setErrore("");
    onIncorpora({
      link: link.trim(),
      nome: nome.trim() || nomeDaLink(link),
      descrizione: descrizione.trim() || undefined,
    });
  };

  return (
    <div className="space-y-3 rounded-xl border-2 border-blue-200 bg-blue-50/50 p-3">
      <div className="flex items-center justify-between gap-2">
        <span className="flex items-center gap-1.5 text-sm font-semibold text-slate-800">
          <FileText className="h-4 w-4" /> Collega un documento da SharePoint
        </span>
        <button
          type="button"
          onClick={onAnnulla}
          aria-label="Chiudi"
          className="grid h-8 w-8 place-items-center rounded-lg text-slate-400 hover:bg-white"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      {/* 1. SFOGLIA L'ARCHIVIO dentro al CRM (25/08/2026): un click sul
          file e il collegamento si compila da solo */}
      <div className="space-y-1.5">
        <span className="block text-xs font-medium text-slate-500">
          1. Sfoglia l&apos;archivio e clicca il file
        </span>
        <SfogliaArchivio
          iniziale={cartellaIniziale}
          scelto={link}
          onScegli={(f) => {
            setLink(f.link);
            setNome(f.nome);
            setErrore("");
          }}
        />
      </div>

      {/* 2. oppure cerca su SharePoint e incolla il link a mano */}
      <div className="space-y-1.5">
        <span className="block text-xs font-medium text-slate-500">
          2. Oppure cerca su SharePoint e incolla il link
        </span>
        <div className="flex flex-wrap gap-2">
          <span className="flex min-w-56 flex-1 items-center gap-2 rounded-lg border border-slate-200 bg-white px-3">
            <Search className="h-4 w-4 shrink-0 text-slate-400" />
            <input
              value={cerca}
              onChange={(e) => setCerca(e.target.value)}
              placeholder="Nome del file, cliente, argomento…"
              className="w-full py-2 text-sm outline-none"
            />
          </span>
          {urlRicerca ? (
            <a
              href={urlRicerca}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-3 py-2 text-sm font-medium text-white hover:bg-blue-700"
            >
              <ExternalLink className="h-4 w-4" /> Cerca su SharePoint
            </a>
          ) : (
            <span className="rounded-lg bg-amber-100 px-3 py-2 text-xs text-amber-800">
              Indirizzo SharePoint non impostato: lo mette il capo in{" "}
              <strong>Super Admin → Documenti</strong>.
            </span>
          )}
        </div>
        <p className="text-[11px] text-slate-500">
          Si apre SharePoint in un&apos;altra scheda: trovato il file, copia il
          suo indirizzo (Condividi → Copia collegamento) e incollalo qui sotto.
        </p>
      </div>

      {/* 3. il collegamento (compilato dal click, o incollato a mano) */}
      {/* uno sotto l'altro: la maschera vive anche nella colonna stretta */}
      <div className="grid gap-2">
        <label className="relative block">
          <span className="mb-1 block text-xs font-medium text-slate-500">
            3. Indirizzo del file (link) *
          </span>
          <span className="flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-3">
            <Link2 className="h-4 w-4 shrink-0 text-slate-400" />
            <input
              value={link}
              onChange={(e) => cambiaLink(e.target.value)}
              placeholder="https://azienda.sharepoint.com/…/Preventivo Rossi.pdf"
              className={cn(
                "w-full py-2 text-sm outline-none",
                errore && "text-red-600",
              )}
            />
          </span>
          <AvvisoCampo testo={errore} />
        </label>
        <label className="block">
          <span className="mb-1 block text-xs font-medium text-slate-500">
            Nome del file
          </span>
          <input
            value={nome}
            onChange={(e) => setNome(e.target.value)}
            placeholder="Si compila da solo dall'indirizzo"
            className="input"
          />
        </label>
        <label className="block">
          <span className="mb-1 block text-xs font-medium text-slate-500">
            Descrizione
          </span>
          <input
            value={descrizione}
            onChange={(e) => setDescrizione(e.target.value)}
            placeholder="A cosa serve questo documento…"
            className="input"
          />
        </label>
      </div>

      <div className="flex justify-end gap-2">
        <button
          type="button"
          onClick={onAnnulla}
          className="rounded-lg border border-slate-200 bg-white px-4 py-2 text-sm font-medium text-slate-600 hover:bg-slate-50"
        >
          Annulla
        </button>
        <BottoneSalva onSalva={incorpora}>Incorpora</BottoneSalva>
      </div>
    </div>
  );
}

// ── LO SFOGLIA-ARCHIVIO (25/08/2026) ────────────────────────────────────
// Naviga la raccolta «Progetti Attivi» dentro al CRM: cartelle cliccabili,
// briciole per risalire, click sul file = collegamento compilato. Se la
// cartella del cliente non si trova (nomi non allineati), si riparte
// dalla radice dell'archivio.
function SfogliaArchivio({
  iniziale,
  scelto,
  onScegli,
}: {
  iniziale?: string;
  /** il link già scelto: la riga corrispondente mostra la spunta */
  scelto?: string;
  onScegli: (f: { link: string; nome: string }) => void;
}) {
  const [percorso, setPercorso] = useState<string[]>(
    iniziale ? [iniziale] : [],
  );
  const [voci, setVoci] = useState<
    { nome: string; cartella: boolean; link?: string }[]
  >([]);
  const [stato, setStato] = useState<"carico" | "ok" | "errore">("carico");
  const [errore, setErrore] = useState("");
  const [ripiegato, setRipiegato] = useState(false);

  useEffect(() => {
    let vivo = true;
    setStato("carico");
    (async () => {
      try {
        const r = await fetch("/api/archivio/sfoglia", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ percorso }),
        });
        const j = await r.json();
        if (!vivo) return;
        if (!j.ok) {
          // la cartella del cliente non c'è: si riparte dalla radice
          if (percorso.length > 0 && !ripiegato) {
            setRipiegato(true);
            setPercorso([]);
            return;
          }
          setErrore(j.errore ?? "L'archivio non risponde.");
          setStato("errore");
          return;
        }
        setVoci(j.voci ?? []);
        setStato("ok");
      } catch {
        if (vivo) {
          setErrore("L'archivio SharePoint non risponde.");
          setStato("errore");
        }
      }
    })();
    return () => {
      vivo = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- il ripiego cambia il percorso, che è già in dipendenza
  }, [percorso]);

  return (
    <div className="rounded-lg border border-slate-200 bg-white">
      {/* le briciole: Archivio / Cliente / Cartella… */}
      <div className="flex flex-wrap items-center gap-0.5 border-b border-slate-100 px-2 py-1 text-[11px]">
        <button
          type="button"
          onClick={() => setPercorso([])}
          className={cn(
            "rounded px-1 py-0.5 font-medium",
            percorso.length === 0
              ? "text-slate-700"
              : "text-blue-700 hover:underline",
          )}
        >
          Archivio
        </button>
        {percorso.map((p, i) => (
          <span key={i} className="flex items-center gap-0.5">
            <ChevronRight className="h-3 w-3 text-slate-300" />
            <button
              type="button"
              onClick={() => setPercorso(percorso.slice(0, i + 1))}
              className={cn(
                "max-w-[9rem] truncate rounded px-1 py-0.5 font-medium",
                i === percorso.length - 1
                  ? "text-slate-700"
                  : "text-blue-700 hover:underline",
              )}
            >
              {p}
            </button>
          </span>
        ))}
      </div>
      {ripiegato && (
        <p className="border-b border-slate-100 px-2 py-1 text-[10px] text-amber-700">
          La cartella del cliente non c&apos;è con questo nome: eccoti alla
          radice dell&apos;archivio.
        </p>
      )}

      <div className="max-h-52 overflow-y-auto p-1">
        {stato === "carico" && (
          <p className="px-2 py-2 text-xs text-slate-400">
            Leggo l&apos;archivio…
          </p>
        )}
        {stato === "errore" && (
          <p className="px-2 py-2 text-xs text-red-600">{errore}</p>
        )}
        {stato === "ok" && voci.length === 0 && (
          <p className="px-2 py-2 text-xs text-slate-400">Cartella vuota.</p>
        )}
        {stato === "ok" &&
          voci.map((v) =>
            v.cartella ? (
              <button
                key={v.nome}
                type="button"
                onClick={() => setPercorso([...percorso, v.nome])}
                className="flex w-full items-center gap-1.5 rounded px-2 py-1 text-left text-xs text-slate-700 hover:bg-slate-50"
              >
                <Folder className="h-3.5 w-3.5 shrink-0 text-amber-500" />
                <span className="min-w-0 flex-1 truncate">{v.nome}</span>
                <ChevronRight className="h-3 w-3 shrink-0 text-slate-300" />
              </button>
            ) : (
              <button
                key={v.nome}
                type="button"
                onClick={() =>
                  v.link && onScegli({ link: v.link, nome: v.nome })
                }
                disabled={!v.link}
                title="Clicca per collegare questo file"
                className={cn(
                  "flex w-full items-center gap-1.5 rounded px-2 py-1 text-left text-xs hover:bg-blue-50",
                  scelto && v.link === scelto
                    ? "bg-blue-50 font-medium text-blue-800"
                    : "text-slate-700",
                )}
              >
                <FileText className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                <span className="min-w-0 flex-1 truncate">{v.nome}</span>
                {scelto && v.link === scelto && (
                  <Check className="h-3.5 w-3.5 shrink-0 text-emerald-600" />
                )}
              </button>
            ),
          )}
      </div>
    </div>
  );
}
