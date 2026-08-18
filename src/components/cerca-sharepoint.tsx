"use client";

// MASCHERA DI RICERCA DOCUMENTI su SharePoint.
// Il file resta su SharePoint: nel CRM si salva solo il COLLEGAMENTO.
// Oggi la ricerca apre SharePoint sul punto giusto (basta l'indirizzo del
// sito); quando l'azienda ci darà le credenziali Microsoft, la ricerca
// diventerà interna e comparirà qui l'elenco dei file: il resto del giro
// (scegli → Incorpora) non cambia.
import { useState } from "react";
import { Search, ExternalLink, Link2, X, FileText } from "lucide-react";
import { cn } from "@/lib/utils";
import { BottoneSalva, AvvisoCampo } from "@/components/bottone-salva";
import { useImpostazioni, ricercaSharepoint } from "@/lib/impostazioni-store";
import { nomeDaLink } from "@/lib/documenti-store";

export function CercaSharepoint({
  onIncorpora,
  onAnnulla,
}: {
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

      {/* 1. cerca il file su SharePoint */}
      <div className="space-y-1.5">
        <span className="block text-xs font-medium text-slate-500">
          1. Cerca il file su SharePoint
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

      {/* 2. incolla l'indirizzo e incorpora */}
      {/* uno sotto l'altro: la maschera vive anche nella colonna stretta */}
      <div className="grid gap-2">
        <label className="relative block">
          <span className="mb-1 block text-xs font-medium text-slate-500">
            2. Indirizzo del file (link) *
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
