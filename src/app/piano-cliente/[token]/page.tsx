"use client";

// 🔗 IL MODULO ONLINE DEL PIANO — la pagina PUBBLICA del cliente
// (24/08/2026). Arriva qui dal link univoco che gli mandiamo via mail:
// vede il piano del mese, spunta OK / Da rivedere riga per riga (le
// «celle gialle» del vecchio Excel), scrive le note, firma e invia.
// Le risposte arrivano in tempo reale nel CRM. Niente login: fa da
// chiave il gettone segreto nell'indirizzo.
import { useEffect, useMemo, useState } from "react";
import { useParams } from "next/navigation";
import { Check, ExternalLink, Send, X } from "lucide-react";
import { cn } from "@/lib/utils";

type RigaCliente = {
  id: string;
  data?: string;
  argomento?: string;
  contenuto?: string;
  linkMedia?: string;
  nomeMedia?: string;
  hashtag?: string;
  tipologia?: string;
  canali: string[];
  approvata?: boolean;
  nota?: string;
};
type PianoCliente = {
  cliente: string;
  servizio: string;
  mese: string;
  stato: string;
  obiettivo?: string;
  osservazioni?: string;
  firma?: string;
  scadenzaOk?: string;
  rispostaAt?: string;
  righe: RigaCliente[];
};

const meseTesto = (m: string) => {
  const [a, mm] = m.split("-").map(Number);
  const t = new Date(a, (mm ?? 1) - 1, 1).toLocaleDateString("it-IT", {
    month: "long",
    year: "numeric",
  });
  return t.charAt(0).toUpperCase() + t.slice(1);
};
const giornoTesto = (iso?: string) =>
  iso
    ? new Date(iso).toLocaleDateString("it-IT", {
        weekday: "long",
        day: "numeric",
        month: "long",
      })
    : null;

export default function PaginaPianoCliente() {
  const { token } = useParams<{ token: string }>();
  const [piano, setPiano] = useState<PianoCliente | null>(null);
  const [errore, setErrore] = useState("");
  // le risposte del cliente, riga per riga
  const [risposte, setRisposte] = useState<
    Record<string, { ok?: boolean; nota: string }>
  >({});
  const [approvoTutto, setApprovoTutto] = useState(false);
  const [osservazioni, setOsservazioni] = useState("");
  const [firma, setFirma] = useState("");
  const [invio, setInvio] = useState<"fermo" | "lavora" | "fatto">("fermo");
  const [erroreInvio, setErroreInvio] = useState("");

  useEffect(() => {
    if (!token) return;
    let vivo = true;
    (async () => {
      try {
        const r = await fetch(`/api/piano-cliente/${token}`);
        const j = await r.json();
        if (!vivo) return;
        if (!j.ok) {
          setErrore(j.errore ?? "Questo link non funziona.");
          return;
        }
        const p = j.piano as PianoCliente;
        setPiano(p);
        // si riparte dalle risposte già date (si può correggere e rimandare)
        const base: Record<string, { ok?: boolean; nota: string }> = {};
        for (const riga of p.righe)
          base[riga.id] = { ok: riga.approvata, nota: riga.nota ?? "" };
        setRisposte(base);
        setOsservazioni(p.osservazioni ?? "");
        setFirma(p.firma ?? "");
        setApprovoTutto(
          p.righe.length > 0 && p.righe.every((riga) => riga.approvata === true),
        );
      } catch {
        if (vivo) setErrore("Il server non risponde: riprovate tra un attimo.");
      }
    })();
    return () => {
      vivo = false;
    };
  }, [token]);

  const bloccato =
    piano?.stato === "approvato" || piano?.stato === "approvato_scaduto";

  const setOk = (id: string, ok: boolean) => {
    setRisposte((r) => ({
      ...r,
      [id]: { ...r[id], ok: r[id]?.ok === ok ? undefined : ok },
    }));
    if (!ok) setApprovoTutto(false);
    setInvio("fermo");
  };
  const setNota = (id: string, nota: string) => {
    setRisposte((r) => ({ ...r, [id]: { ...r[id], nota } }));
    setInvio("fermo");
  };
  const tuttoOk = (attivo: boolean) => {
    setApprovoTutto(attivo);
    if (attivo && piano) {
      setRisposte((r) => {
        const n = { ...r };
        for (const riga of piano.righe) n[riga.id] = { ...n[riga.id], ok: true, nota: n[riga.id]?.nota ?? "" };
        return n;
      });
    }
    setInvio("fermo");
  };

  const manda = async () => {
    if (!piano || !firma.trim()) {
      setErroreInvio("Scrivete il vostro nome nella firma, in fondo.");
      return;
    }
    setErroreInvio("");
    setInvio("lavora");
    try {
      const r = await fetch(`/api/piano-cliente/${token}`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          righe: piano.righe.map((riga) => ({
            id: riga.id,
            ok: risposte[riga.id]?.ok ?? null,
            nota: risposte[riga.id]?.nota ?? "",
          })),
          approvoTutto,
          osservazioni,
          firma,
        }),
      });
      const j = await r.json();
      if (!j.ok) {
        setErroreInvio(j.errore ?? "Le risposte non sono partite: riprovate.");
        setInvio("fermo");
        return;
      }
      setInvio("fatto");
    } catch {
      setErroreInvio("Il server non risponde: riprovate tra un attimo.");
      setInvio("fermo");
    }
  };

  const conteggi = useMemo(() => {
    if (!piano) return { si: 0, no: 0 };
    let si = 0,
      no = 0;
    for (const riga of piano.righe) {
      const ok = risposte[riga.id]?.ok;
      if (ok === true) si++;
      if (ok === false) no++;
    }
    return { si, no };
  }, [piano, risposte]);

  if (errore) {
    return (
      <main className="mx-auto max-w-2xl px-4 py-16 text-center">
        <p className="text-lg font-semibold text-slate-800">Ops.</p>
        <p className="mt-2 text-sm text-slate-500">{errore}</p>
      </main>
    );
  }
  if (!piano) {
    return (
      <main className="mx-auto max-w-2xl px-4 py-16 text-center text-sm text-slate-400">
        Carico il piano…
      </main>
    );
  }

  return (
    <main className="mx-auto max-w-3xl px-4 py-8">
      {/* ── testata ── */}
      <p className="text-xs font-semibold uppercase tracking-widest text-blue-700">
        Scalaweb · piano editoriale
      </p>
      <h1 className="mt-1 text-2xl font-semibold text-slate-900">
        {piano.servizio} — {meseTesto(piano.mese)}
      </h1>
      <p className="text-sm text-slate-500">
        per <span className="font-medium text-slate-700">{piano.cliente}</span>
        {piano.obiettivo && <> · obiettivo: {piano.obiettivo}</>}
      </p>
      {bloccato ? (
        <p className="mt-4 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">
          ✅ Questo piano è già stato approvato
          {piano.firma ? ` (firma: ${piano.firma})` : ""}. Per qualsiasi
          modifica scriveteci pure via mail.
        </p>
      ) : (
        <p className="mt-4 rounded-xl border border-blue-100 bg-blue-50 px-4 py-3 text-sm text-blue-900">
          Qui sotto ci sono i contenuti del mese: per ogni riga spuntate{" "}
          <strong>OK</strong> oppure <strong>Da rivedere</strong> (e in quel
          caso diteci cosa cambiare). In fondo potete approvare tutto in un
          colpo, lasciare un&apos;osservazione generale e firmare.
          {piano.scadenzaOk && (
            <>
              {" "}
              Vi chiediamo di rispondere entro il{" "}
              <strong>
                {new Date(piano.scadenzaOk).toLocaleDateString("it-IT")}
              </strong>
              : trascorso quel termine il piano si intende approvato.
            </>
          )}
        </p>
      )}

      {/* ── le righe ── */}
      <div className="mt-5 space-y-3">
        {piano.righe.map((riga, i) => {
          const r = risposte[riga.id] ?? { nota: "" };
          return (
            <div
              key={riga.id}
              className="overflow-hidden rounded-xl border border-slate-200 bg-white"
            >
              <div className="flex flex-wrap items-center gap-x-2 gap-y-1 border-b border-slate-100 bg-slate-50/70 px-3 py-1.5 text-[11px]">
                <span className="font-semibold text-slate-700">
                  {giornoTesto(riga.data) ?? `Contenuto ${i + 1} (tutto il mese)`}
                </span>
                {riga.tipologia && (
                  <span className="rounded-full bg-slate-200/70 px-2 py-0.5 font-medium text-slate-600">
                    {riga.tipologia}
                  </span>
                )}
                {riga.canali.map((c) => (
                  <span
                    key={c}
                    className="rounded-full border border-slate-200 bg-white px-2 py-0.5 text-slate-500"
                  >
                    {c}
                  </span>
                ))}
                {riga.argomento && (
                  <span className="text-slate-400">· {riga.argomento}</span>
                )}
              </div>
              <div className="px-3 py-2">
                {riga.contenuto ? (
                  <p className="whitespace-pre-wrap text-sm text-slate-800">
                    {riga.contenuto}
                  </p>
                ) : (
                  <p className="text-sm italic text-slate-400">
                    (testo in preparazione)
                  </p>
                )}
                {riga.hashtag && (
                  <p className="mt-1 text-xs text-blue-700">{riga.hashtag}</p>
                )}
                {riga.linkMedia && (
                  <a
                    href={riga.linkMedia}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="mt-1 inline-flex items-center gap-1 text-xs font-medium text-blue-700 hover:underline"
                  >
                    <ExternalLink className="h-3 w-3" />
                    {riga.nomeMedia || "guarda la grafica"}
                  </a>
                )}
              </div>
              {/* ── le «celle gialle»: la risposta del cliente ── */}
              {!bloccato && (
                <div className="flex flex-wrap items-center gap-2 border-t border-amber-100 bg-amber-50/60 px-3 py-2">
                  <button
                    type="button"
                    onClick={() => setOk(riga.id, true)}
                    className={cn(
                      "inline-flex items-center gap-1 rounded-lg border px-3 py-1.5 text-xs font-semibold",
                      r.ok === true
                        ? "border-emerald-600 bg-emerald-600 text-white"
                        : "border-slate-300 bg-white text-slate-600 hover:border-emerald-400",
                    )}
                  >
                    <Check className="h-3.5 w-3.5" /> OK
                  </button>
                  <button
                    type="button"
                    onClick={() => setOk(riga.id, false)}
                    className={cn(
                      "inline-flex items-center gap-1 rounded-lg border px-3 py-1.5 text-xs font-semibold",
                      r.ok === false
                        ? "border-red-600 bg-red-600 text-white"
                        : "border-slate-300 bg-white text-slate-600 hover:border-red-400",
                    )}
                  >
                    <X className="h-3.5 w-3.5" /> Da rivedere
                  </button>
                  <input
                    value={r.nota}
                    onChange={(e) => setNota(riga.id, e.target.value)}
                    placeholder="Una nota su questa riga? (facoltativa)"
                    className="min-w-[12rem] flex-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs"
                  />
                </div>
              )}
              {bloccato && (r.ok !== undefined || r.nota) && (
                <div className="border-t border-slate-100 bg-slate-50 px-3 py-1.5 text-xs text-slate-500">
                  {r.ok === true && "✅ approvata"}
                  {r.ok === false && "❌ da rivedere"}
                  {r.nota && ` · «${r.nota}»`}
                </div>
              )}
            </div>
          );
        })}
      </div>

      {/* ── la chiusura: approvo tutto, osservazioni, firma ── */}
      {!bloccato && (
        <div className="mt-5 space-y-3 rounded-xl border border-slate-200 bg-white p-4">
          <label className="flex cursor-pointer items-center gap-2">
            <input
              type="checkbox"
              checked={approvoTutto}
              onChange={(e) => tuttoOk(e.target.checked)}
              className="h-4 w-4 accent-emerald-600"
            />
            <span className="text-sm font-semibold text-slate-800">
              Approvo tutto il piano
            </span>
            <span className="text-xs text-slate-400">
              (mette OK su ogni riga)
            </span>
          </label>
          <label className="block">
            <span className="mb-1 block text-xs font-medium text-slate-500">
              Osservazioni generali (facoltative)
            </span>
            <textarea
              value={osservazioni}
              onChange={(e) => {
                setOsservazioni(e.target.value);
                setInvio("fermo");
              }}
              rows={3}
              placeholder="Quello che volete dirci su tutto il piano…"
              className="w-full resize-y rounded-lg border border-slate-200 px-2.5 py-1.5 text-sm"
            />
          </label>
          <label className="block">
            <span className="mb-1 block text-xs font-medium text-slate-500">
              Firma (nome e cognome) *
            </span>
            <input
              value={firma}
              onChange={(e) => {
                setFirma(e.target.value);
                setInvio("fermo");
              }}
              placeholder="Es. Mario Rossi"
              className="w-full max-w-xs rounded-lg border border-slate-200 px-2.5 py-1.5 text-sm"
            />
          </label>
          <div className="flex flex-wrap items-center gap-3 border-t border-slate-100 pt-3">
            <button
              type="button"
              onClick={manda}
              disabled={invio === "lavora"}
              className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-50"
            >
              <Send className="h-4 w-4" />
              {invio === "lavora" ? "Invio…" : "Invia le risposte"}
            </button>
            <span className="text-xs text-slate-400">
              {conteggi.si} OK · {conteggi.no} da rivedere ·{" "}
              {piano.righe.length - conteggi.si - conteggi.no} senza risposta
            </span>
          </div>
          {invio === "fatto" && (
            <p className="rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm font-medium text-emerald-800">
              ✅ Risposte inviate, grazie! Se volete correggere qualcosa,
              cambiate pure le spunte e premete di nuovo «Invia le risposte».
            </p>
          )}
          {erroreInvio && (
            <p className="text-sm font-medium text-red-600">{erroreInvio}</p>
          )}
        </div>
      )}

      <p className="mt-6 text-center text-[11px] text-slate-400">
        Scalaweb · questo modulo sostituisce il file Excel: le risposte
        arrivano direttamente a chi segue il vostro piano.
      </p>
    </main>
  );
}
