"use client";

// 📈 LA SITUAZIONE DEL CLIENTE, disegnata (16/11/2026): in cima gli avvisi
// «Da verificare prima di sentire il cliente», poi l'analisi (in breve,
// canale per canale, cosa abbiamo ottenuto insieme, cosa ha funzionato e
// cosa proponiamo, cosa dire) e in fondo tutti i numeri. La stessa
// componente fa la pagina del CRM e la stampa (`stampa`: niente pulsanti,
// gli avvisi aperti restano in un riquadro).
import { useMemo } from "react";
import { cn } from "@/lib/utils";
import {
  FONTE_LABEL,
  TIPO_DUBBIO_LABEL,
  controlliSituazione,
  meseLungo,
  segnaVerifica,
  type Dubbio,
  type Situazione,
} from "@/lib/situazioni-store";

const MESI = ["gen", "feb", "mar", "apr", "mag", "giu", "lug", "ago", "set", "ott", "nov", "dic"];
const corto = (m: string) => `${MESI[+m.slice(5, 7) - 1]} ${m.slice(2, 4)}`;
const num = (v: number | null | undefined) => (v == null ? "—" : v.toLocaleString("it-IT"));

function ultimi(v: (number | null)[]) {
  let i = v.length - 1;
  while (i >= 0 && v[i] == null) i--;
  let j = i - 1;
  while (j >= 0 && v[j] == null) j--;
  return { ora: i >= 0 ? v[i] : null, prima: j >= 0 ? v[j] : null, i, j };
}

function Freccia({ ora, prima }: { ora: number | null; prima: number | null }) {
  if (ora == null || prima == null || !prima) return <span className="ml-1 text-xs font-bold text-slate-400">—</span>;
  const r = ((ora - prima) / prima) * 100;
  const su = r > 3, giu = r < -3;
  return (
    <span className={cn("ml-1 text-xs font-bold", su ? "text-emerald-600" : giu ? "text-red-600" : "text-slate-400")}>
      {su ? "▲" : giu ? "▼" : "="} {Math.abs(r).toLocaleString("it-IT", { maximumFractionDigits: 0 })}%
    </span>
  );
}

/** la linea dei mesi: l'ultimo punto evidenziato */
function Linea({ v }: { v: (number | null)[] }) {
  const w = 150, h = 38;
  const pts = v.map((x, i) => [i, x] as const).filter((p): p is readonly [number, number] => p[1] != null);
  if (pts.length < 2) return null;
  const vs = pts.map((p) => p[1]);
  const mn = Math.min(...vs), mx = Math.max(...vs);
  const X = (i: number) => 4 + (i / Math.max(1, v.length - 1)) * (w - 8);
  const Y = (x: number) => (mx === mn ? h / 2 : h - 5 - ((x - mn) / (mx - mn)) * (h - 10));
  const [li, lv] = pts[pts.length - 1];
  return (
    <svg viewBox={`0 0 ${w} ${h}`} width={w} height={h} aria-hidden className="shrink-0">
      <path d={pts.map(([i, x], k) => `${k ? "L" : "M"}${X(i).toFixed(1)},${Y(x).toFixed(1)}`).join(" ")} fill="none" stroke="#8aa3ad" strokeWidth={1.8} />
      <circle cx={X(li)} cy={Y(lv)} r={3.6} fill="#0f5160" />
    </svg>
  );
}

function Titolo({ children }: { children: React.ReactNode }) {
  return <h2 className="text-sm font-bold uppercase tracking-wide text-teal-800">{children}</h2>;
}

function Riquadro({ children, className }: { children: React.ReactNode; className?: string }) {
  return <section className={cn("space-y-2.5 rounded-xl border border-slate-200 bg-white p-3.5 break-inside-avoid", className)}>{children}</section>;
}

export function SituazioneCliente({ s, stampa }: { s: Situazione; stampa?: boolean }) {
  const d = s.dati, a = s.analisi;
  const dubbi = useMemo(() => controlliSituazione(d), [d]);
  const ultimo = d.mesi.length - 1;
  // in giallo i numeri con un avviso ancora da guardare
  const celleDubbie = new Set(dubbi.filter((x) => !s.verifiche?.[x.chiave]).map((x) => `${x.canale}|${x.metrica}|${x.i}`));
  const recenti = dubbi.filter((x) => x.i >= ultimo - 1);
  const vecchi = dubbi.filter((x) => x.i < ultimo - 1);
  const aperti = recenti.filter((x) => !s.verifiche?.[x.chiave]).length;

  const rigaDubbio = (x: Dubbio) => {
    const v = s.verifiche?.[x.chiave];
    return (
      <div key={x.chiave} className={cn("grid grid-cols-1 gap-2 border-t border-dashed border-slate-200 py-2 sm:grid-cols-[auto_1fr_auto]", v && "opacity-55")}>
        <span className={cn("h-fit w-fit whitespace-nowrap rounded-full px-2 py-0.5 text-[11px] font-bold uppercase tracking-wide", v ? "bg-emerald-100 text-emerald-700" : "bg-amber-100 text-amber-800")}>
          {v ? (v.esito === "giusto" ? "Giusto così" : "Corretto") : TIPO_DUBBIO_LABEL[x.tipo]}
        </span>
        <div className="text-[13.5px] leading-snug">
          {x.testo}
          <span className="block text-xs text-slate-500">
            {v ? `Guardato da ${v.daNome ?? "—"} il ${new Date(v.at).toLocaleDateString("it-IT")}` : x.perche}
          </span>
        </div>
        {!stampa && (
          <div className="flex flex-wrap justify-start gap-1 sm:justify-end">
            {v ? (
              <button type="button" onClick={() => segnaVerifica(s.id, x.chiave, null)} className="rounded-md border border-slate-200 bg-slate-50 px-2 py-1 text-xs hover:bg-white">
                Riapri
              </button>
            ) : (
              <>
                <button type="button" onClick={() => segnaVerifica(s.id, x.chiave, "giusto")} className="rounded-md border border-slate-200 bg-slate-50 px-2 py-1 text-xs hover:bg-white">
                  Giusto così
                </button>
                <button type="button" onClick={() => segnaVerifica(s.id, x.chiave, "corretto")} className="rounded-md border border-slate-200 bg-slate-50 px-2 py-1 text-xs hover:bg-white">
                  Corretto
                </button>
              </>
            )}
          </div>
        )}
      </div>
    );
  };

  return (
    <div className="space-y-3">
      {/* DA VERIFICARE */}
      {(!stampa || aperti > 0) && (
        <Riquadro className="border-l-4 border-l-amber-500">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <b className="text-[15px]">Da verificare prima di sentire il cliente</b>
            <span className="text-xs text-slate-500">
              {aperti ? `${aperti} da guardare negli ultimi due mesi` : "ultimi due mesi: tutto verificato ✓"}
              {d.prossimoReport ? ` · prossimo report atteso entro il ${new Date(d.prossimoReport).toLocaleDateString("it-IT")}` : ""}
            </span>
          </div>
          {(stampa ? recenti.filter((x) => !s.verifiche?.[x.chiave]) : recenti).map(rigaDubbio)}
          {!stampa && vecchi.length > 0 && (
            <details className="text-xs text-slate-500">
              <summary className="cursor-pointer py-1">Altri {vecchi.length} dubbi nei mesi passati</summary>
              {vecchi.map(rigaDubbio)}
            </details>
          )}
        </Riquadro>
      )}

      {/* IN BREVE */}
      {a.inBreve?.length ? (
        <Riquadro>
          <Titolo>In breve</Titolo>
          <div className="space-y-1.5">
            {a.inBreve.map((b, k) => (
              <div key={k} className={cn("rounded-md border-l-4 px-2.5 py-1.5 text-[13.5px]", b.tono === "bene" ? "border-emerald-500 bg-emerald-50" : b.tono === "male" ? "border-red-500 bg-red-50" : "border-amber-500 bg-amber-50")}>
                {b.testo}
              </div>
            ))}
          </div>
        </Riquadro>
      ) : null}

      {/* CANALE PER CANALE */}
      <Riquadro className={d.canali.length ? undefined : "hidden"}>
        <Titolo>Canale per canale</Titolo>
        <div className={cn("grid gap-2.5", stampa ? "grid-cols-2" : "grid-cols-[repeat(auto-fill,minmax(19rem,1fr))]")}>
          {Object.entries(a.canali ?? {}).map(([id, t]) => {
            const c = d.canali.find((x) => x.id === id);
            const m = c?.metriche.find((x) => x.id === t.chiave);
            if (!c || !m) return null;
            const u = ultimi(m.valori);
            return (
              <div key={id} className="flex flex-col gap-1 rounded-lg border border-slate-200 px-3 py-2 break-inside-avoid">
                <div className="flex items-baseline justify-between">
                  <span className="font-bold">{c.nome}</span>
                  <span className="rounded-full bg-slate-100 px-2 text-[10.5px] font-semibold text-slate-500">{FONTE_LABEL[c.fonte ?? "pdf"]}</span>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <div className="text-[11px] uppercase tracking-wide text-slate-500">{m.nome}</div>
                    <div>
                      <span className="text-2xl font-bold tabular-nums">{num(u.ora)}</span>
                      {celleDubbie.has(`${id}|${m.id}|${u.i}`) && <span className="font-bold text-amber-600" title="Da verificare"> *</span>}
                      <Freccia ora={u.ora} prima={u.prima} />
                    </div>
                    {u.j >= 0 && <div className="text-xs text-slate-500">{meseLungo(d.mesi[u.j])}: {num(u.prima)}</div>}
                  </div>
                  <Linea v={m.valori} />
                </div>
                <div className="flex flex-wrap gap-x-3 gap-y-0.5 text-[12.5px] text-slate-500">
                  {(t.secondi ?? []).map((sid) => {
                    const sm = c.metriche.find((x) => x.id === sid);
                    if (!sm) return null;
                    const us = ultimi(sm.valori);
                    return (
                      <span key={sid}>
                        {sm.nome} <b className="text-slate-800">{num(us.ora)}{celleDubbie.has(`${id}|${sid}|${us.i}`) ? "*" : ""}</b>
                        <Freccia ora={us.ora} prima={us.prima} />
                      </span>
                    );
                  })}
                </div>
                <p className="text-[13px] leading-snug text-slate-700">{t.commento}</p>
              </div>
            );
          })}
        </div>
        <p className="text-xs text-slate-500">
          Le frecce confrontano l&apos;ultimo mese con quello prima; la linea mostra tutti i mesi, il pallino scuro è l&apos;ultimo. L&apos;etichetta dice da dove arrivano i numeri.
        </p>
      </Riquadro>

      {/* COSA ABBIAMO OTTENUTO INSIEME */}
      {a.ottenutoInsieme?.length ? (
        <Riquadro>
          <Titolo>Cosa abbiamo ottenuto insieme</Titolo>
          <div className={cn("grid gap-2", stampa ? "grid-cols-4" : "grid-cols-[repeat(auto-fill,minmax(13rem,1fr))]")}>
            {a.ottenutoInsieme.map((o, k) => (
              <div key={k} className="flex flex-col gap-0.5 rounded-lg bg-emerald-50 px-3 py-2">
                <b className="text-xl text-emerald-700">{o.numero}</b>
                <span className="text-[13px] leading-snug">{o.testo}</span>
              </div>
            ))}
          </div>
        </Riquadro>
      ) : null}

      {/* COSA HA FUNZIONATO E COSA PROPONIAMO */}
      {a.proposte?.length ? (
        <Riquadro>
          <Titolo>Cosa ha funzionato e cosa proponiamo</Titolo>
          <div className={cn("grid gap-2.5", stampa ? "grid-cols-2" : "grid-cols-[repeat(auto-fill,minmax(20rem,1fr))]")}>
            {a.proposte.map((p, k) => (
              <div key={k} className="rounded-lg border border-l-[3px] border-slate-200 border-l-teal-800 px-3 py-2 break-inside-avoid">
                <div className="font-bold">{p.canale}</div>
                <p className="my-1 text-[13px] leading-snug text-slate-500"><b className="text-slate-700">Cosa abbiamo visto:</b> {p.visto}</p>
                <ul className="list-disc space-y-0.5 pl-4 text-[13px] leading-snug">
                  {p.fare.map((f, j) => <li key={j}>{f}</li>)}
                </ul>
              </div>
            ))}
          </div>
        </Riquadro>
      ) : null}

      {/* COSA DIRE AL CLIENTE */}
      {a.cosaDire?.length ? (
        <Riquadro>
          <Titolo>Cosa dire al cliente</Titolo>
          <ul className="list-disc space-y-1 pl-5 text-sm leading-snug">
            {a.cosaDire.map((x, k) => <li key={k}>{x}</li>)}
          </ul>
        </Riquadro>
      ) : null}

      {/* TUTTI I NUMERI */}
      <Riquadro className={!d.canali.length ? "hidden" : stampa ? "break-before-page" : undefined}>
        <Titolo>Tutti i numeri</Titolo>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[46rem] border-collapse text-[12.5px] tabular-nums">
            <thead>
              <tr className="text-xs text-slate-500">
                <th className="px-1.5 py-1 text-left">Canale</th>
                <th className="px-1.5 py-1 text-left">Dato</th>
                {d.mesi.map((m) => <th key={m} className="px-1.5 py-1 text-right capitalize">{corto(m)}</th>)}
              </tr>
            </thead>
            <tbody>
              {d.canali.map((c) =>
                c.metriche.map((m, k) => (
                  <tr key={`${c.id}|${m.id}`} className="border-t border-slate-100">
                    {k === 0 && (
                      <th rowSpan={c.metriche.length} className="px-1.5 py-1 text-left align-top font-semibold">
                        {c.nome}
                        <span className="block text-[10.5px] font-normal text-slate-400">{FONTE_LABEL[c.fonte ?? "pdf"]}</span>
                      </th>
                    )}
                    <td className="px-1.5 py-1 text-slate-500">{m.nome}</td>
                    {m.valori.map((x, i) => (
                      <td key={i} className={cn("px-1.5 py-1 text-right", celleDubbie.has(`${c.id}|${m.id}|${i}`) && "bg-amber-50 font-bold text-amber-700")}>
                        {num(x)}
                      </td>
                    ))}
                  </tr>
                )),
              )}
            </tbody>
          </table>
        </div>
        {(d.eventi?.length || d.nota) && (
          <div className="space-y-1 text-xs text-slate-500">
            {d.eventi?.length ? (
              <ul className="list-disc pl-4">
                {d.eventi.map((e, k) => <li key={k}><b className="capitalize">{meseLungo(e.mese)}</b>: {e.testo}</li>)}
                {d.canali.filter((c) => c.nota).map((c) => <li key={c.id}><b>{c.nome}</b>: {c.nota}</li>)}
                {d.canali.flatMap((c) => c.metriche.filter((m) => m.nota).map((m) => <li key={`${c.id}|${m.id}`}><b>{c.nome} · {m.nome}</b>: {m.nota}</li>))}
              </ul>
            ) : null}
            {d.nota && <p>{d.nota}{d.ultimoReport ? ` Ultimo report: ${d.ultimoReport}.` : ""} «—» = dato non presente.</p>}
          </div>
        )}
      </Riquadro>
    </div>
  );
}
