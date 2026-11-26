"use client";

// BACKUP DEI DATI — la rete di sicurezza.
// Finché il CRM tiene tutto nel browser (localStorage), l'unica copia che
// sopravvive a un browser pulito, a un PC nuovo o a un errore è un FILE.
// Questa pagina lo scarica in un colpo solo e lo sa rimettere dentro.
// Non è nel menù: ci si arriva scrivendo /backup nell'indirizzo.
//
// Serve anche alla migrazione su Supabase: il file che scarichi qui è quello
// da cui nascono i dati veri nel database.
import { useRef, useState, useSyncExternalStore } from "react";
import Link from "next/link";
import { Download, Upload, ShieldCheck, TriangleAlert } from "lucide-react";
import { leggiLocale } from "@/lib/storage-sicuro";

// Tutto ciò che il CRM salva comincia con "crm-": così il backup prende
// quello che c'è OGGI, comprese le cose aggiunte dopo che questa pagina è
// stata scritta — non c'è un elenco da tenere aggiornato a mano.
const PREFISSO = "crm-";

type Voce = { chiave: string; record: number | null; peso: number };

/** Quante schede ci sono dentro una chiave, se è un elenco. */
function contaRecord(valore: string): number | null {
  try {
    const v = JSON.parse(valore);
    if (Array.isArray(v)) return v.length;
    if (v && typeof v === "object") return Object.keys(v).length;
    return null;
  } catch {
    return null;
  }
}

function leggiTutto(): Voce[] {
  if (typeof window === "undefined") return [];
  const out: Voce[] = [];
  for (let i = 0; i < window.localStorage.length; i += 1) {
    const chiave = window.localStorage.key(i);
    if (!chiave?.startsWith(PREFISSO)) continue;
    // il peso è quello vero nel browser (compresso), le schede si contano
    // sul testo riaperto
    const grezzo = window.localStorage.getItem(chiave) ?? "";
    const valore = leggiLocale(chiave) ?? "";
    out.push({
      chiave,
      record: contaRecord(valore),
      peso: grezzo.length,
    });
  }
  return out.sort((a, b) => b.peso - a.peso);
}

// Il browser è una "fonte esterna" a React: si legge una volta sola e si
// tiene il risultato, altrimenti ad ogni disegno tornerebbe un elenco nuovo
// e la pagina si riscriverebbe all'infinito.
const VUOTO: Voce[] = [];
let fotografia: Voce[] | null = null;
const nonCambia = () => () => {};
const leggiUnaVolta = () => (fotografia ??= leggiTutto());

const kb = (n: number) =>
  n > 1024 ? `${(n / 1024).toFixed(0)} KB` : `${n} byte`;

const oggi = () => new Date().toISOString().slice(0, 10);

export default function PaginaBackup() {
  // sul server il localStorage non esiste: lì l'elenco è vuoto, e si riempie
  // appena la pagina è viva nel browser
  const voci = useSyncExternalStore(nonCambia, leggiUnaVolta, () => VUOTO);
  const [esito, setEsito] = useState<string | null>(null);
  const [errore, setErrore] = useState<string | null>(null);
  const file = useRef<HTMLInputElement>(null);

  const totale = voci.reduce((s, v) => s + v.peso, 0);

  const scarica = () => {
    const dati: Record<string, string> = {};
    for (const v of voci) {
      dati[v.chiave] = leggiLocale(v.chiave) ?? "";
    }
    const blob = new Blob([JSON.stringify(dati, null, 2)], {
      type: "application/json",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `crm-backup-${oggi()}.json`;
    a.click();
    URL.revokeObjectURL(url);
    setEsito(`Scaricato crm-backup-${oggi()}.json — ${voci.length} chiavi.`);
    setErrore(null);
  };

  const ripristina = async (f: File) => {
    setEsito(null);
    setErrore(null);
    try {
      const testo = await f.text();
      const dati = JSON.parse(testo) as Record<string, string>;
      const chiavi = Object.keys(dati).filter((k) => k.startsWith(PREFISSO));
      if (chiavi.length === 0) {
        setErrore("Questo file non sembra un backup del CRM: nessuna chiave.");
        return;
      }
      const ok = window.confirm(
        `Sto per rimettere ${chiavi.length} chiavi dentro questo browser.\n\n` +
          "I dati che ci sono adesso vengono SOSTITUITI da quelli del file. " +
          "Se non sei sicuro, prima scarica un backup di adesso.\n\nProcedo?",
      );
      if (!ok) return;
      for (const k of chiavi) window.localStorage.setItem(k, dati[k]);
      setEsito(
        `Rimesse ${chiavi.length} chiavi. Ricarico la pagina per rileggerle…`,
      );
      setTimeout(() => window.location.reload(), 1200);
    } catch {
      setErrore("Non sono riuscito a leggere il file: è un JSON valido?");
    }
  };

  return (
    <main className="mx-auto max-w-3xl space-y-4 p-6">
      <div>
        <h1 className="flex items-center gap-2 text-xl font-semibold text-slate-900">
          <ShieldCheck className="h-5 w-5" /> Backup dei dati
        </h1>
        <p className="mt-1 text-sm text-slate-600">
          I dati del CRM vivono <strong>dentro questo browser</strong>. Finché
          non sono su Supabase, questo file è l&apos;unica copia che sopravvive
          a un PC nuovo, a una pulizia del browser o a un errore.
        </p>
      </div>

      <div className="rounded-xl border border-slate-200 bg-white p-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="text-sm font-medium text-slate-800">
              {voci.length} chiavi · {kb(totale)} in tutto
            </p>
            <p className="text-xs text-slate-500">
              Il file si chiama <code>crm-backup-{oggi()}.json</code> e finisce
              nella cartella Download.
            </p>
          </div>
          <button
            type="button"
            onClick={scarica}
            disabled={voci.length === 0}
            className="inline-flex items-center gap-2 rounded-lg bg-slate-900 px-4 py-2 text-sm font-medium text-white hover:bg-slate-800 disabled:opacity-40"
          >
            <Download className="h-4 w-4" /> Scarica il backup
          </button>
        </div>

        <table className="mt-4 w-full text-left text-xs">
          <thead className="border-b border-slate-200 text-[10px] uppercase tracking-wide text-slate-500">
            <tr>
              <th className="py-1">Cosa</th>
              <th className="py-1 text-right">Schede</th>
              <th className="py-1 text-right">Peso</th>
            </tr>
          </thead>
          <tbody>
            {voci.map((v) => (
              <tr key={v.chiave} className="border-b border-slate-100">
                <td className="py-1 font-mono text-[11px] text-slate-700">
                  {v.chiave}
                </td>
                <td className="py-1 text-right text-slate-600">
                  {v.record ?? "—"}
                </td>
                <td className="py-1 text-right text-slate-400">{kb(v.peso)}</td>
              </tr>
            ))}
            {voci.length === 0 && (
              <tr>
                <td colSpan={3} className="py-4 text-center text-slate-400">
                  In questo browser non c&apos;è nessun dato del CRM.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      {/* RIPRISTINO — l'altra metà della rete di sicurezza */}
      <div className="rounded-xl border border-amber-200 bg-amber-50 p-4">
        <p className="flex items-center gap-2 text-sm font-medium text-amber-900">
          <Upload className="h-4 w-4" /> Rimettere dentro un backup
        </p>
        <p className="mt-1 text-xs text-amber-900/80">
          Scegli un file scaricato da qui: le sue chiavi sostituiscono quelle
          che ci sono adesso in questo browser. Serve su un PC nuovo, o per
          tornare indietro dopo un pasticcio.
        </p>
        <input
          ref={file}
          type="file"
          accept="application/json,.json"
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) ripristina(f);
            e.target.value = "";
          }}
          className="mt-2 block w-full text-xs file:mr-3 file:rounded-lg file:border-0 file:bg-amber-200 file:px-3 file:py-1.5 file:text-xs file:font-medium file:text-amber-900"
        />
      </div>

      {esito && (
        <p className="rounded-lg bg-emerald-50 px-3 py-2 text-sm text-emerald-800">
          {esito}
        </p>
      )}
      {errore && (
        <p className="flex items-center gap-2 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">
          <TriangleAlert className="h-4 w-4" /> {errore}
        </p>
      )}

      <p className="text-xs text-slate-400">
        <Link href="/" className="underline">
          Torna al CRM
        </Link>{" "}
        · Da qui non si cancella niente: si scarica e si rimette.
      </p>
    </main>
  );
}
