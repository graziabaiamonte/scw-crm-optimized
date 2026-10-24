"use client";

// 🩺 SALUTE DEI COLLEGAMENTI (13/10/2026, fase 3) — il pannello in Super
// Admin per SISTEMARE (scoprire lo fa da solo il controllo di ogni giorno,
// che manda l'avviso alla Proprietà). Ogni sezione ha il suo pulsante.
import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { ExternalLink, RefreshCw } from "lucide-react";
import { useRole } from "@/components/role-context";
import {
  controllaCollegamenti,
  riassunto,
  type RisultatoControllo,
} from "@/lib/controllo-collegamenti";
import { spostaResti, nomeDi } from "@/lib/unisci-aziende";
import { riallineaNomi } from "@/lib/rinomina-azienda";
import {
  leggiImpostazioni,
  righe,
  setImpostazione,
} from "@/lib/impostazioni-store";
import { useSincronizzazione } from "@/lib/sincronizzazione";
import { useChiSei } from "@/lib/team-store";
import { avvisaCollegamenti } from "@/lib/avvisi-collegamenti";

const aggiungiA = (k: "cartelleIgnorate" | "doppioniIgnorati", v: string) => {
  const ora = righe(leggiImpostazioni()[k]);
  if (!ora.includes(v)) setImpostazione(k, [...ora, v].join("\n"));
};

function Sezione({
  titolo,
  n,
  children,
  nota,
}: {
  titolo: string;
  n: number;
  children?: React.ReactNode;
  nota?: string;
}) {
  return (
    <section className="space-y-1.5 rounded-lg border border-slate-200 bg-white p-3">
      <h3 className="flex items-center gap-2 text-sm font-semibold text-slate-800">
        <span
          className={
            "rounded-full px-2 py-0.5 text-xs " +
            (n === 0 ? "bg-emerald-100 text-emerald-700" : "bg-amber-100 text-amber-800")
          }
        >
          {n === 0 ? "✓" : n}
        </span>
        {titolo}
      </h3>
      {nota && <p className="text-xs text-slate-500">{nota}</p>}
      {n > 0 && <div className="space-y-1 text-xs text-slate-700">{children}</div>}
    </section>
  );
}

export function PannelloCollegamenti() {
  const [r, setR] = useState<RisultatoControllo | null>(null);
  const [lavora, setLavora] = useState(true);
  const [msg, setMsg] = useState("");

  const controlla = useCallback(async () => {
    setLavora(true);
    setR(await controllaCollegamenti());
    setLavora(false);
  }, []);
  // il primo controllo all'apertura del pannello
  useEffect(() => {
    let vivo = true;
    controllaCollegamenti().then((x) => {
      if (!vivo) return;
      setR(x);
      setLavora(false);
    });
    return () => {
      vivo = false;
    };
  }, []);

  const dopo = (testo: string) => {
    setMsg(testo);
    void controlla();
  };

  if (!r)
    return <p className="text-sm text-slate-400">Controllo i collegamenti…</p>;

  const versoArchiviate = r.orfani.filter((o) => o.versoId);
  const inesistenti = r.orfani.filter((o) => !o.versoId);

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm text-slate-600">
          Doppioni, cartelle e nomi: quello che va sistemato. Ogni giorno il
          CRM fa questo controllo da solo e manda l&apos;avviso alla Proprietà
          se trova qualcosa.
        </p>
        <button
          type="button"
          onClick={controlla}
          disabled={lavora}
          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-1.5 text-sm font-medium text-slate-600 hover:bg-slate-50 disabled:opacity-50"
        >
          <RefreshCw className={"h-4 w-4 " + (lavora ? "animate-spin" : "")} />
          Ricontrolla
        </button>
      </div>
      {msg && (
        <p className="rounded-lg bg-emerald-50 px-3 py-2 text-sm text-emerald-800">{msg}</p>
      )}
      {r.sharepoint && (
        <p className="rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-800">
          ⚠️ SharePoint non si è potuto leggere ({r.sharepoint}): le sezioni
          sulle cartelle sono incomplete.
        </p>
      )}

      <Sezione titolo="Possibili aziende doppie" n={r.doppioni.length}>
        {r.doppioni.map((d) => (
          <div key={d.chiave} className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
            <Link href={`/vendita/${d.a.id}`} className="font-medium text-blue-700 hover:underline">
              {nomeDi(d.a)}
            </Link>
            ↔
            <Link href={`/vendita/${d.b.id}`} className="font-medium text-blue-700 hover:underline">
              {nomeDi(d.b)}
            </Link>
            <span className="text-slate-400">({d.perche})</span>
            <span className="text-slate-400">— per unirle: dalla scheda, «Unisci con un&apos;altra azienda»</span>
            <button
              type="button"
              onClick={() => {
                aggiungiA("doppioniIgnorati", d.chiave);
                dopo(`«${nomeDi(d.a)}» e «${nomeDi(d.b)}»: segnate come aziende diverse.`);
              }}
              className="text-slate-500 hover:underline"
            >
              non sono doppioni
            </button>
          </div>
        ))}
      </Sezione>

      <Sezione
        titolo="Cose legate ad aziende unite in un'altra"
        n={versoArchiviate.length}
        nota="Puntano ancora alla scheda archiviata: vanno spostate su quella in cui è stata unita."
      >
        <ul className="list-disc pl-4">
          {versoArchiviate.slice(0, 20).map((o, i) => (
            <li key={i}>
              {o.cosa}: {o.titolo}
            </li>
          ))}
        </ul>
        <button
          type="button"
          onClick={() => {
            const coppie = new Map(versoArchiviate.map((o) => [o.aziendaId, o.versoId!]));
            let n = 0;
            for (const [da, verso] of coppie) n += spostaResti(da, verso);
            dopo(`Spostate ${n} cose sull'azienda giusta.`);
          }}
          className="rounded bg-slate-900 px-2 py-1 font-medium text-white"
        >
          Sposta tutto sull&apos;azienda giusta
        </button>
      </Sezione>

      <Sezione
        titolo="Clienti senza cartella SharePoint"
        n={r.clientiSenzaCartella.length}
        nota="Hanno un preventivo accettato ma nessuna cartella collegata: dalla scheda, «scegli dall'elenco»."
      >
        {r.clientiSenzaCartella.map((a) => (
          <div key={a.id}>
            <Link href={`/vendita/${a.id}`} className="font-medium text-blue-700 hover:underline">
              {nomeDi(a)}
            </Link>
          </div>
        ))}
      </Sezione>

      <Sezione
        titolo="Cartelle collegate che su SharePoint non ci sono più"
        n={r.cartelleSparite.length}
        nota="Cancellate o spostate fuori da Progetti Attivi: dalla scheda si collega quella giusta."
      >
        {r.cartelleSparite.map((a) => (
          <div key={a.id}>
            <Link href={`/vendita/${a.id}`} className="font-medium text-blue-700 hover:underline">
              {nomeDi(a)}
            </Link>{" "}
            <span className="text-slate-400">(era «{a.cartellaSpNome}»)</span>
          </div>
        ))}
      </Sezione>

      {r.cartelleRinominate.length > 0 && (
        <p className="rounded-lg bg-emerald-50 px-3 py-2 text-xs text-emerald-800">
          ✓ Cartelle rinominate su SharePoint, già aggiornate nel CRM:{" "}
          {r.cartelleRinominate
            .map((c) => `${c.azienda}: «${c.da}» → «${c.a}»${c.link ? ` (${c.link} link)` : ""}`)
            .join(" · ")}
        </p>
      )}

      <Sezione
        titolo="Cartelle SharePoint senza azienda"
        n={r.cartelleNonCollegate.length}
        nota="Non sono collegate a nessuna azienda del CRM. Se è di un cliente, collegala dalla sua scheda; se è di servizio o un archivio, ignorala."
      >
        {r.cartelleNonCollegate.map((c) => (
          <div key={c.id} className="flex flex-wrap items-center gap-2">
            <span className="font-medium">{c.nome}</span>
            {c.url && (
              <a
                href={c.url}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-0.5 text-blue-700 hover:underline"
              >
                <ExternalLink className="h-3 w-3" /> apri
              </a>
            )}
            <button
              type="button"
              onClick={() => {
                aggiungiA("cartelleIgnorate", c.id);
                dopo(`«${c.nome}»: non verrà più segnalata.`);
              }}
              className="text-slate-500 hover:underline"
            >
              ignora (non è di un cliente)
            </button>
          </div>
        ))}
      </Sezione>

      <Sezione
        titolo="Aziende con nomi rimasti indietro"
        n={r.nomiIndietro.length}
        nota="Qualche copia del nome (in persone, appuntamenti…) è diversa dal nome di oggi."
      >
        {r.nomiIndietro.map((x) => (
          <div key={x.azienda.id}>
            {nomeDi(x.azienda)}: {x.n}
          </div>
        ))}
        <button
          type="button"
          onClick={() => {
            const n = r.nomiIndietro.reduce(
              (t, x) => t + riallineaNomi(x.azienda.id, nomeDi(x.azienda)),
              0,
            );
            dopo(`Riallineati ${n} nomi.`);
          }}
          className="rounded bg-slate-900 px-2 py-1 font-medium text-white"
        >
          Riallinea tutti
        </button>
      </Sezione>

      <Sezione
        titolo="Progetti nati due volte"
        n={r.progettiDoppi.length}
        nota="Stesso preventivo, servizio, pezzo e giro. Si apre il preventivo e si tiene quello su cui si è lavorato."
      >
        <ul className="list-disc pl-4">
          {r.progettiDoppi.map((d) => (
            <li key={d.chiave}>
              <Link href={`/preventivi?apri=${d.preventivoId}`} className="font-medium text-blue-700 hover:underline">
                {d.cliente || "Senza cliente"}
              </Link>
              : {d.titolo} — {d.n} copie
            </li>
          ))}
        </ul>
      </Sezione>

      <Sezione
        titolo="Cose legate ad aziende che non esistono più"
        n={inesistenti.length}
        nota="Restano com'erano (l'azienda è stata cancellata): solo da sapere."
      >
        <ul className="list-disc pl-4">
          {inesistenti.slice(0, 30).map((o, i) => (
            <li key={i}>
              {o.cosa}: {o.titolo}
            </li>
          ))}
        </ul>
        {inesistenti.length > 30 && <p>…e altre {inesistenti.length - 30}.</p>}
      </Sezione>

      <p className="text-[11px] text-slate-400">
        Riassunto: {riassunto(r).join(" · ") || "tutto a posto"}.
      </p>
    </div>
  );
}

const KEY_GIORNO = "crm-controllo-collegamenti-giorno";
const oggi = () => new Date().toISOString().slice(0, 10);

/**
 * IL CONTROLLO DI OGNI GIORNO (decisione dell'utente): alla prima apertura
 * del CRM da parte della Proprietà, dopo che i dati sono arrivati dal
 * database. Avviso SOLO se trova qualcosa; le cartelle rinominate su
 * SharePoint le sistema da sé (e lo dice).
 */
export function ControlloCollegamentiGiornaliero() {
  const { role } = useRole();
  const chiSei = useChiSei();
  const sync = useSincronizzazione();
  useEffect(() => {
    if (role !== "admin" || chiSei?.ruolo !== "admin" || sync.fase !== "attiva") return;
    let giaFatto = false;
    try {
      giaFatto = window.localStorage.getItem(KEY_GIORNO) === oggi();
    } catch {
      /* memoria bloccata: si fa lo stesso */
    }
    if (giaFatto) return;
    // un po' di respiro: che le ultime novità arrivino prima di contare
    const t = window.setTimeout(async () => {
      try {
        window.localStorage.setItem(KEY_GIORNO, oggi());
      } catch {
        /* niente */
      }
      const r = await controllaCollegamenti();
      const voci = riassunto(r);
      if (voci.length > 0)
        avvisaCollegamenti({
          chiave: `controllo:${oggi()}`,
          testo: `Controllo dei collegamenti: ${voci.join(", ")}. Si sistemano da Super Admin → Salute dei collegamenti.`,
          href: "/super-admin?tab=collegamenti",
        });
      if (r.cartelleRinominate.length > 0)
        avvisaCollegamenti({
          chiave: `controllo-rinominate:${oggi()}`,
          testo: `Cartelle rinominate direttamente su SharePoint, già aggiornate nel CRM: ${r.cartelleRinominate
            .map((c) => `«${c.da}» → «${c.a}»${c.link ? ` (${c.link} link)` : ""}`)
            .join(", ")}.`,
          href: "/super-admin?tab=collegamenti",
        });
    }, 30_000);
    return () => window.clearTimeout(t);
  }, [role, chiSei?.ruolo, sync.fase]);
  return null;
}
