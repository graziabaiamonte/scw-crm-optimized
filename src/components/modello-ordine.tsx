"use client";

// 📝 IL MODELLO DELL'ORDINE AI FORNITORI (14/11/2026) — in Super Admin:
// i testi fissi che finiscono nel PDF di ogni ordine (la nota sotto le
// voci, i Termini e Condizioni, il programma ProFast) e l'immagine di
// TIMBRO E FIRMA di Scalaweb, stampata sopra la riga «Firma e timbro
// Scalaweb». Un testo lasciato vuoto = si stampa quello del modello
// cartaceo (Ordine FSW 0034).
import { useState } from "react";
import { BottoneSalva } from "@/components/bottone-salva";
import {
  CONDIZIONE_DEFAULT,
  RICHIESTA_DEFAULT,
  NOTA_DEFAULT,
  PROFAST_DEFAULT,
  TERMINI_DEFAULT,
  setModello,
  useModelloOrdine,
  type ModelloOrdine,
} from "@/lib/ordini-store";

/** L'immagine del timbro non deve pesare troppo: viaggia col database. */
const MAX_BYTE = 600 * 1024;

type Testi = Pick<ModelloOrdine, "nota" | "termini" | "proFast" | "condizione" | "richiesta">;

export function PannelloModelloOrdine() {
  const salvato = useModelloOrdine();
  const [bozza, setBozza] = useState<Testi>({});
  const [fatto, setFatto] = useState(false);
  const [errore, setErrore] = useState("");
  const c: Testi = {
    nota: salvato.nota,
    termini: salvato.termini,
    proFast: salvato.proFast,
    condizione: salvato.condizione,
    richiesta: salvato.richiesta,
    ...bozza,
  };
  const cambiato = Object.keys(bozza).length > 0;

  const salva = () => {
    (Object.keys(bozza) as (keyof Testi)[]).forEach((k) => setModello(k, bozza[k]?.trim() || undefined));
    setBozza({});
    setFatto(true);
    window.setTimeout(() => setFatto(false), 1800);
  };

  const caricaTimbro = (file: File | undefined) => {
    setErrore("");
    if (!file) return;
    if (!/^image\/(png|jpe?g)$/.test(file.type)) {
      setErrore("Serve un'immagine PNG o JPG.");
      return;
    }
    if (file.size > MAX_BYTE) {
      setErrore("L'immagine è troppo pesante (massimo 600 KB): rimpiccioliscila e riprova.");
      return;
    }
    const lettore = new FileReader();
    lettore.onload = () => {
      if (typeof lettore.result === "string") setModello("timbro", lettore.result);
    };
    lettore.readAsDataURL(file);
  };

  const area = (
    chiave: keyof Testi,
    titolo: string,
    spiega: string,
    predefinito: string,
    righe: number,
  ) => (
    <label className="block space-y-1">
      <span className="text-sm font-semibold text-slate-800">{titolo}</span>
      <span className="block text-xs text-slate-500">{spiega}</span>
      <textarea
        rows={righe}
        value={c[chiave] ?? ""}
        placeholder={predefinito}
        onChange={(e) => setBozza((b) => ({ ...b, [chiave]: e.target.value }))}
        className="w-full rounded-md border border-slate-300 px-2 py-1.5 font-mono text-xs leading-relaxed"
      />
      {!c[chiave]?.trim() && (
        <button
          type="button"
          onClick={() => setBozza((b) => ({ ...b, [chiave]: predefinito }))}
          className="text-xs text-blue-700 hover:underline"
        >
          Parti dal testo del modello cartaceo per correggerlo
        </button>
      )}
    </label>
  );

  return (
    <div className="space-y-6">
      <div className="rounded-lg border border-slate-200 bg-white p-4">
        <h2 className="text-base font-semibold text-slate-900">Timbro e firma di Scalaweb</h2>
        <p className="mt-1 text-xs text-slate-500">
          Si stampa sopra la riga «Firma e timbro Scalaweb» di ogni ordine. Va bene una
          foto o una scansione di timbro e firma su <b>sfondo bianco</b> (meglio un PNG
          con lo sfondo trasparente), PNG o JPG fino a 600 KB. La vede solo la Proprietà.
        </p>
        <div className="mt-3 flex flex-wrap items-center gap-4">
          <div className="flex h-28 w-56 items-center justify-center rounded-md border border-dashed border-slate-300 bg-slate-50">
            {salvato.timbro ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={salvato.timbro} alt="Timbro e firma di Scalaweb" className="max-h-24 max-w-52 object-contain" />
            ) : (
              <span className="text-xs text-slate-400">Nessuna immagine</span>
            )}
          </div>
          <div className="space-y-2">
            <label className="inline-flex cursor-pointer items-center rounded-md bg-slate-900 px-3 py-1.5 text-sm font-medium text-white hover:bg-slate-700">
              {salvato.timbro ? "Cambia immagine" : "Carica l'immagine"}
              <input
                type="file"
                accept="image/png,image/jpeg"
                className="hidden"
                onChange={(e) => {
                  caricaTimbro(e.target.files?.[0]);
                  e.target.value = "";
                }}
              />
            </label>
            {salvato.timbro && (
              <button
                type="button"
                onClick={() => setModello("timbro", undefined)}
                className="block text-xs text-red-600 hover:underline"
              >
                Togli l&apos;immagine
              </button>
            )}
            {errore && <p className="text-xs text-red-600">{errore}</p>}
          </div>
        </div>
      </div>

      <div className="space-y-4 rounded-lg border border-slate-200 bg-white p-4">
        <div>
          <h2 className="text-base font-semibold text-slate-900">I testi fissi dell&apos;ordine</h2>
          <p className="mt-1 text-xs text-slate-500">
            Un campo vuoto stampa il testo del modello cartaceo (quello in grigio). Le righe
            che cominciano con «#» escono in grassetto come titoli; una riga vuota lascia
            spazio fra i paragrafi.
          </p>
        </div>
        {area("nota", "Nota sotto le voci", "Il riquadro accanto al totale. Su ogni ordine si può scriverne una diversa.", NOTA_DEFAULT, 3)}
        {area("richiesta", "Riquadro della richiesta d'offerta", "In evidenza sotto i totali della richiesta d'offerta. Il CRM aggiunge da solo la frase sui prezzi (in bianco o proposti) e la data entro cui mandare l'offerta.", RICHIESTA_DEFAULT, 4)}
        {area("condizione", "Clausola dell'ordine condizionato", "In evidenza sotto i totali, solo negli ordini legati a un preventivo che il cliente non ha ancora accettato.", CONDIZIONE_DEFAULT, 4)}
        {area("termini", "Termini e Condizioni generali", "Pagina 1, sotto la tabella.", TERMINI_DEFAULT, 14)}
        {area("proFast", "Programma ProFast", "Pagina 2: si stampa solo negli ordini dove il ProFast è acceso.", PROFAST_DEFAULT, 14)}
        <div className="flex items-center gap-3">
          <BottoneSalva onSalva={salva} disabled={!cambiato}>
            Salva i testi
          </BottoneSalva>
          <span className="text-xs text-slate-500">
            {fatto ? "Salvato." : cambiato ? "Ci sono modifiche da salvare" : "Nessuna modifica in sospeso"}
          </span>
        </div>
      </div>
    </div>
  );
}
