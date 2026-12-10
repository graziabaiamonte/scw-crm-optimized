"use client";

// 🪝 COLLEGAMENTI PER NOME (10/12/2026, task L2 del piano «stile Jira»).
// Il riquadro della Control Room (solo Proprietà) che elenca, archivio per
// archivio, i record legati a un cliente solo per NOME e permette di
// scriverci il codice dell'azienda: «Aggancia» uno per uno, o «Aggancia
// tutti quelli sicuri» (nome di un'azienda sola). Quando più aziende hanno
// lo stesso nome si sceglie dalla tendina. Le regole stanno in
// lib/aggancia-clienti.ts; l'aspetto è quello della «Salute dei
// collegamenti» (salute-collegamenti.tsx).
import { useMemo, useState } from "react";
import Link from "next/link";
import { useArchivi } from "@/lib/collegati-cliente";
import {
  ARCHIVI_AGGANCIABILI,
  SCRITTURE,
  agganciaProposta,
  agganciaTutteSicure,
  proposteAggancio,
  type PropostaAggancio,
} from "@/lib/aggancia-clienti";

// per archivio se ne mostrano al massimo tante, poi «mostra tutte»: con
// migliaia di record vecchi l'elenco intero renderebbe pesante la pagina
const MAX_PER_ARCHIVIO = 20;

function Riga({ p, onFatto }: { p: PropostaAggancio; onFatto: (testo: string) => void }) {
  const [scelta, setScelta] = useState(p.sicura ? p.candidati[0].id : "");
  const aggancia = () => {
    if (agganciaProposta(p, scelta || undefined)) {
      const nome = p.candidati.find((c) => c.id === scelta)?.nome ?? "";
      onFatto(`«${p.titolo}» agganciato a ${nome}.`);
    }
  };
  return (
    <li className="flex flex-wrap items-center gap-x-2 gap-y-1">
      <span className="font-medium text-slate-800">{p.titolo}</span>
      <span className="text-slate-500">· scritto «{p.nome}»</span>
      {p.sicura ? (
        <Link
          href={`/vendita/${p.candidati[0].id}`}
          className="text-blue-700 hover:underline"
        >
          → {p.candidati[0].nome}
        </Link>
      ) : (
        <select
          value={scelta}
          onChange={(e) => setScelta(e.target.value)}
          className="rounded border border-slate-200 px-1.5 py-0.5 text-xs"
          aria-label={`Azienda per «${p.titolo}»`}
        >
          <option value="">Scegli l&apos;azienda ({p.candidati.length} con questo nome)…</option>
          {p.candidati.map((c) => (
            <option key={c.id} value={c.id}>
              {c.nome} · {c.id}
            </option>
          ))}
        </select>
      )}
      <button
        type="button"
        onClick={aggancia}
        disabled={!scelta}
        className="rounded border border-slate-200 px-2 py-0.5 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-40"
      >
        Aggancia
      </button>
    </li>
  );
}

export function CollegamentiPerNome() {
  const archivi = useArchivi();
  // un passaggio per archivio, rifatto solo quando cambia un archivio:
  // dopo un aggancio il record esce da solo dall'elenco
  const proposte = useMemo(() => proposteAggancio(archivi), [archivi]);
  const [msg, setMsg] = useState("");
  const [tutteDi, setTutteDi] = useState<Set<string>>(new Set());

  const sicure = proposte.filter((p) => p.sicura);
  const perArchivio = ARCHIVI_AGGANCIABILI.map((a) => ({
    archivio: a,
    elenco: proposte.filter((p) => p.archivio === a),
  })).filter((x) => x.elenco.length > 0);

  const tutteSicure = () => {
    if (
      !window.confirm(
        `Scrivere il codice dell'azienda in ${sicure.length} record il cui nome è di un'azienda sola?`,
      )
    )
      return;
    const n = agganciaTutteSicure(sicure);
    setMsg(`Agganciati ${n} record al codice della loro azienda.`);
  };

  return (
    <section className="space-y-2 rounded-xl border border-slate-200 bg-white p-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="flex items-center gap-2 text-sm font-semibold text-slate-800">
          <span
            className={
              "rounded-full px-2 py-0.5 text-xs " +
              (proposte.length === 0
                ? "bg-emerald-100 text-emerald-700"
                : "bg-amber-100 text-amber-800")
            }
          >
            {proposte.length === 0 ? "✓" : proposte.length}
          </span>
          Collegamenti per nome
        </h2>
        {sicure.length > 0 && (
          <button
            type="button"
            onClick={tutteSicure}
            className="rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-emerald-700"
          >
            Aggancia tutti quelli sicuri ({sicure.length})
          </button>
        )}
      </div>
      <p className="text-xs text-slate-500">
        Record legati a un cliente solo dal nome scritto dentro, senza il
        codice dell&apos;azienda: se l&apos;azienda cambia nome si perdono.
        «Sicuri» = il nome è di un&apos;azienda sola; dove più aziende hanno
        lo stesso nome si sceglie a mano. Le note non si possono agganciare
        (hanno solo il nome).
      </p>
      {msg && (
        <p className="rounded-lg bg-emerald-50 px-3 py-2 text-xs text-emerald-800">{msg}</p>
      )}
      {proposte.length === 0 ? (
        <p className="text-xs text-slate-400">
          Tutti i record con il nome di un&apos;azienda hanno anche il suo codice.
        </p>
      ) : (
        perArchivio.map(({ archivio, elenco }) => {
          const tutte = tutteDi.has(archivio);
          const visibili = tutte ? elenco : elenco.slice(0, MAX_PER_ARCHIVIO);
          const s = SCRITTURE[archivio];
          return (
            <div key={archivio} className="space-y-1">
              <h3 className="text-xs font-semibold text-slate-700">
                {elenco.length} {elenco.length === 1 ? s.uno : s.tanti}
              </h3>
              <ul className="space-y-1 text-xs">
                {visibili.map((p) => (
                  <Riga key={p.chiave} p={p} onFatto={setMsg} />
                ))}
              </ul>
              {elenco.length > visibili.length && (
                <button
                  type="button"
                  onClick={() => setTutteDi((x) => new Set(x).add(archivio))}
                  className="text-xs text-blue-700 hover:underline"
                >
                  Mostra tutti ({elenco.length - visibili.length} in più)
                </button>
              )}
            </div>
          );
        })
      )}
    </section>
  );
}
