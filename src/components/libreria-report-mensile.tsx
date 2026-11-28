"use client";

// 📄 SUPER ADMIN › REPORT MENSILE (28/11/2026): la libreria del report
// mensile del cliente. Due elenchi:
//  · ATTIVITÀ: il testo standard di ogni servizio, con i PREFISSI dei codici
//    che lo fanno proporre (es. «SWGBP, SWCREGBP» = Google Business Profile);
//  · CONSIGLI DEGLI ESPERTI: le proposte pronte (offerte, novità) che
//    l'operativo sceglie e adatta al cliente.
// Ogni voce ha la sua bozza e il suo «Salva»; «Ritira» la toglie dalle
// proposte senza cancellarla.
import { useState } from "react";
import { cn } from "@/lib/utils";
import {
  nuovoTestoReport,
  salvaTestoReport,
  useTestiReport,
  type TestoReport,
  type TipoTesto,
} from "@/lib/report-mensili-store";

export function PannelloReportMensile() {
  const [tipo, setTipo] = useState<TipoTesto>("attivita");
  const [nuovo, setNuovo] = useState("");
  const [mostraRitirati, setMostraRitirati] = useState(false);
  const testi = useTestiReport()
    .filter((t) => t.tipo === tipo && (mostraRitirati || !t.ritirato))
    .sort((a, b) => a.ordine - b.ordine);
  return (
    <div className="max-w-4xl space-y-3">
      <p className="text-sm text-slate-500">
        I testi del <b>Report mensile del cliente</b> (Report › Marketing). Le <b>attività</b> si propongono da sole
        quando il cliente ha nel mese un servizio coi prefissi indicati; i <b>consigli</b> l&apos;operativo li sceglie e
        li adatta. Per il <b>grassetto</b> si scrive **così**.
      </p>
      <div className="flex flex-wrap items-center gap-2">
        {(["attivita", "consiglio"] as const).map((t) => (
          <button
            key={t}
            type="button"
            onClick={() => setTipo(t)}
            className={cn(
              "rounded-lg px-3 py-1.5 text-sm font-medium",
              tipo === t ? "bg-slate-900 text-white" : "bg-slate-100 text-slate-700 hover:bg-slate-200",
            )}
          >
            {t === "attivita" ? "Testi delle attività" : "Consigli degli esperti"}
          </button>
        ))}
        <label className="ml-auto flex items-center gap-1.5 text-xs text-slate-500">
          <input type="checkbox" checked={mostraRitirati} onChange={(e) => setMostraRitirati(e.target.checked)} />
          Mostra anche i ritirati
        </label>
      </div>
      <div className="flex gap-2">
        <input
          value={nuovo}
          onChange={(e) => setNuovo(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && nuovo.trim()) {
              nuovoTestoReport(tipo, nuovo);
              setNuovo("");
            }
          }}
          placeholder={tipo === "attivita" ? "Nuova attività (es. GESTIONE TIKTOK)" : "Nuovo consiglio (es. Servizio fotografico di primavera)"}
          className="input flex-1 py-1.5 text-sm"
        />
        <button
          type="button"
          disabled={!nuovo.trim()}
          onClick={() => {
            nuovoTestoReport(tipo, nuovo);
            setNuovo("");
          }}
          className="rounded-lg bg-slate-900 px-3 py-1.5 text-sm font-medium text-white disabled:opacity-40"
        >
          Aggiungi
        </button>
      </div>
      {testi.length === 0 && (
        <p className="rounded-lg border border-dashed border-slate-300 p-4 text-sm text-slate-500">
          Ancora nessun testo: arrivano col blocco 152, oppure aggiungili qui sopra.
        </p>
      )}
      {testi.map((t) => (
        <VoceTesto key={t.id} t={t} />
      ))}
    </div>
  );
}

function VoceTesto({ t }: { t: TestoReport }) {
  const [bozza, setBozza] = useState<Partial<TestoReport>>({});
  const [aperta, setAperta] = useState(false);
  const v = { ...t, ...bozza };
  const modificato = Object.keys(bozza).length > 0;
  const set = (p: Partial<TestoReport>) => setBozza((b) => ({ ...b, ...p }));
  return (
    <div className={cn("rounded-lg border bg-white", t.ritirato ? "border-dashed border-slate-300 opacity-60" : "border-slate-200")}>
      <button
        type="button"
        onClick={() => setAperta((a) => !a)}
        className="flex w-full items-center gap-2 px-3 py-2 text-left text-sm"
      >
        <span className="font-semibold">{v.titolo}</span>
        {v.prefissi && <span className="truncate text-xs text-slate-400">{v.prefissi}</span>}
        {t.ritirato && <span className="text-xs text-slate-500">· ritirato</span>}
        {modificato && <span className="ml-auto text-xs text-amber-700">da salvare</span>}
      </button>
      {aperta && (
        <div className="space-y-2 border-t border-slate-100 p-3">
          <div className="grid gap-2 sm:grid-cols-2">
            <label className="block">
              <span className="mb-1 block text-xs font-medium text-slate-500">Titolo</span>
              <input value={v.titolo} onChange={(e) => set({ titolo: e.target.value })} className="input text-sm" />
            </label>
            {t.tipo === "attivita" ? (
              <label className="block">
                <span className="mb-1 block text-xs font-medium text-slate-500">
                  Prefissi dei codici servizio (separati da virgola)
                </span>
                <input value={v.prefissi ?? ""} onChange={(e) => set({ prefissi: e.target.value })} placeholder="SWGBP, SWCREGBP" className="input text-sm" />
              </label>
            ) : (
              <label className="block">
                <span className="mb-1 block text-xs font-medium text-slate-500">Riga in evidenza (in rosso)</span>
                <input value={v.evidenza ?? ""} onChange={(e) => set({ evidenza: e.target.value })} className="input text-sm" />
              </label>
            )}
          </div>
          <label className="block">
            <span className="mb-1 block text-xs font-medium text-slate-500">Testo</span>
            <textarea value={v.testo ?? ""} onChange={(e) => set({ testo: e.target.value })} rows={7} className="input text-sm" />
          </label>
          {t.tipo === "consiglio" && (
            <label className="block">
              <span className="mb-1 block text-xs font-medium text-slate-500">Frase finale</span>
              <input value={v.chiusura ?? ""} onChange={(e) => set({ chiusura: e.target.value })} className="input text-sm" />
            </label>
          )}
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={!modificato}
              onClick={() => {
                salvaTestoReport({ ...t, ...bozza });
                setBozza({});
              }}
              className="rounded-lg bg-slate-900 px-3 py-1.5 text-sm font-medium text-white disabled:opacity-40"
            >
              Salva modifiche
            </button>
            {modificato && (
              <button type="button" onClick={() => setBozza({})} className="text-sm text-slate-500 hover:underline">
                Annulla
              </button>
            )}
            <button
              type="button"
              onClick={() => salvaTestoReport({ ...t, ritirato: !t.ritirato })}
              className="ml-auto text-sm text-slate-500 hover:underline"
            >
              {t.ritirato ? "Rimetti tra le proposte" : "Ritira (non si propone più)"}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
