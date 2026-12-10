"use client";

// 📊 LA PANORAMICA DEL CLIENTE (09/12/2026, task B3 del piano «stile
// Jira», mock 4 della pagina grafica). La prima scheda che si apre per i
// clienti: quanti lavori sono aperti e a che punto, cosa è in ritardo, cosa
// aspettiamo dal cliente, le prossime consegne, chi ci lavora, le ultime
// comunicazioni, il piano del mese e i contratti attivi.
//
// Nessuna regola nuova: le colonne, le scadenze e il «chiuso da poco» sono
// quelli della Bacheca (cardProgetto, cardCompito, filtraCard, scaduta),
// così un progetto «in corso» qui è «in corso» anche lì.
// I SOLDI solo ad Amministrazione e Proprietà (`vedeEconomia`): agli altri
// il riquadro resta, chiuso, per dire che c'è ma non è per loro.
import { useMemo } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { Lock, AlertTriangle, Hourglass, FileText, FolderKanban } from "lucide-react";
import {
  cardCompito,
  cardProgetto,
  compitoInBacheca,
  filtraCard,
  FILTRI_VUOTI,
  orizzonteCompiti,
  progettoInBacheca,
  scaduta,
  type CardBacheca,
} from "@/lib/bacheca";
import { progettoChiuso, etichettaMese } from "@/lib/lavori-store";
import { useProgettoSospeso } from "@/lib/sospensioni";
import { STATO_TICKET_LABELS } from "@/lib/tickets-store";
import { STATO_PIANO_LABELS, STATO_PIANO_BADGE } from "@/lib/piani-store";
import {
  statoEffettivo,
  STATO_CONTRATTO_LABELS,
  STATO_CONTRATTO_BADGE,
} from "@/lib/contratti-store";
import { statoPreventivo } from "@/lib/archivio-preventivi-store";
import { totaliPreventivo } from "@/lib/preventivo-store";
import { numeroDi } from "@/lib/progressivi-store";
import type { Collegati } from "@/lib/collegati-cliente";
import { hrefCard } from "@/components/bacheca/bacheca";
import { dataBreve } from "@/components/bacheca/card-bacheca";
import { Riquadro, dataLunga } from "@/components/scheda-cliente/comune";
import type { ChiaveScheda } from "@/components/scheda-cliente/scheda-cliente";
import { cn } from "@/lib/utils";

const euro = (v: number) =>
  v.toLocaleString("it-IT", { style: "currency", currency: "EUR", maximumFractionDigits: 0 });

/** I preventivi ancora in ballo: non accettati e non persi. */
const PREVENTIVO_APERTO = new Set(["da_finire", "pronto", "inviato"]);

export function Panoramica({
  collegati,
  vedeSoldi,
  onScheda,
}: {
  collegati: Collegati;
  vedeSoldi: boolean;
  onScheda: (k: ChiaveScheda) => void;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const sospeso = useProgettoSospeso();

  const d = useMemo(() => {
    const adesso = new Date();
    const orizzonte = orizzonteCompiti(adesso);
    // le card come le farebbe la Bacheca (senza i sospesi, come lei)
    const cardP = collegati.progetti
      .filter((l) => progettoInBacheca(l, adesso) && !sospeso(l))
      .map(cardProgetto);
    const cardC = collegati.compiti
      .filter((c) => compitoInBacheca(c, orizzonte))
      .map(cardCompito);
    const aperti = cardP.filter((c) => c.colonna !== "fatto");
    const compitiAperti = cardC.filter((c) => c.colonna !== "fatto");
    const daFare = aperti.filter((c) => c.colonna === "da_fare").length;
    const inCorso = aperti.length - daFare;
    // «fatti» = chiusi nelle ultime due settimane, come la colonna Fatto
    const fatti = filtraCard(cardP, FILTRI_VUOTI, adesso).filter(
      (c) => c.colonna === "fatto",
    ).length;
    const inRitardo = [...aperti, ...compitiAperti].filter((c) => scaduta(c, adesso));
    const inAttesa = aperti.filter((c) => c.segnale === "attesa_cliente");
    const bloccati = aperti.filter((c) => c.segnale === "bloccato").length;
    const prossime = [...aperti, ...compitiAperti]
      .filter((c) => !!c.scadenza)
      .sort((a, b) => (a.scadenza ?? "").localeCompare(b.scadenza ?? ""))
      .slice(0, 8);
    const persone = [
      ...new Set([...aperti, ...compitiAperti].flatMap((c) => c.personeNomi)),
    ].sort((a, b) => a.localeCompare(b, "it"));
    const sospesi = collegati.progetti.filter(
      (l) => sospeso(l) && !progettoChiuso(l),
    ).length;

    const preventiviAperti = collegati.preventivi.filter((p) =>
      PREVENTIVO_APERTO.has(statoPreventivo(p)),
    );
    const comunicazioni = [...collegati.comunicazioni]
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      .slice(0, 4);
    const comunicazioniAperte = collegati.comunicazioni.filter(
      (t) => t.stato !== "chiuso",
    ).length;
    const ultimoPiano = [...collegati.piani].sort((a, b) =>
      b.mese.localeCompare(a.mese),
    )[0];
    const contrattiAttivi = collegati.contratti.filter((c) => {
      const s = statoEffettivo(c, adesso);
      return s === "attivo" || s === "in_scadenza";
    });

    // i soldi: si calcolano solo per chi li può vedere
    const economia = vedeSoldi
      ? {
          accettati: collegati.preventivi
            .filter((p) => statoPreventivo(p) === "accettato")
            .reduce((s, p) => s + totaliPreventivo(p.righe, p.scontoPct).imponibile, 0),
          inBallo: preventiviAperti.reduce(
            (s, p) => s + totaliPreventivo(p.righe, p.scontoPct).imponibile,
            0,
          ),
          costi: collegati.costi
            .filter((c) => (c.data ?? "").startsWith(String(adesso.getFullYear())))
            .reduce((s, c) => s + (c.importo || 0), 0),
        }
      : null;

    return {
      aperti: aperti.length,
      daFare,
      inCorso,
      fatti,
      inRitardo,
      inAttesa,
      bloccati,
      prossime,
      persone,
      sospesi,
      preventiviAperti,
      comunicazioni,
      comunicazioniAperte,
      ultimoPiano,
      contrattiAttivi,
      economia,
      adesso,
    };
  }, [collegati, sospeso, vedeSoldi]);

  const apri = (c: CardBacheca) => {
    const href = hrefCard(c);
    if (href) {
      router.push(href);
      return;
    }
    // (10/12/2026) un progetto si apre qui, nella linguetta Progetti, già
    // aperto a fisarmonica (prima apriva la sveglia, che non c'è più)
    const q = new URLSearchParams(params.toString());
    q.set("scheda", "progetti");
    q.set("progetto", c.id);
    router.replace(`${pathname}?${q.toString()}`, { scroll: false });
  };

  const totaleStato = d.daFare + d.inCorso + d.fatti;
  const pct = (n: number) => (totaleStato ? `${(n / totaleStato) * 100}%` : "0%");

  return (
    <div className="space-y-4">
      {/* i quattro numeri che contano */}
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Numero
          icona={FolderKanban}
          n={d.aperti}
          testo={`progetti aperti · ${d.inCorso} in corso, ${d.daFare} da fare${d.sospesi ? ` (+${d.sospesi} sospesi)` : ""}`}
          onClick={() => onScheda("progetti")}
        />
        <Numero
          icona={AlertTriangle}
          n={d.inRitardo.length}
          rosso={d.inRitardo.length > 0}
          testo={`in ritardo${d.inRitardo[0] ? ` · ${d.inRitardo[0].titolo}` : ""}`}
          onClick={() => onScheda("attivita")}
        />
        <Numero
          icona={FileText}
          n={d.preventiviAperti.length}
          testo={`preventivi aperti${
            d.preventiviAperti.length
              ? ` · ${d.preventiviAperti
                  .slice(0, 3)
                  .map((p) => {
                    const n = numeroDi("preventivi", p.id);
                    return n ? `n. ${n}` : dataLunga(p.data);
                  })
                  .join(", ")}`
              : ""
          }`}
          onClick={() => onScheda("preventivi")}
        />
        <Numero
          icona={Hourglass}
          n={d.inAttesa.length}
          testo={`in attesa del cliente${d.inAttesa[0] ? ` · ${d.inAttesa[0].titolo}` : ""}`}
          onClick={() => onScheda("attivita")}
        />
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <div className="space-y-4">
          <Riquadro titolo="Prossime scadenze">
            {d.prossime.length === 0 ? (
              <p className="text-sm text-slate-400">Nessuna consegna in programma.</p>
            ) : (
              <ul className="divide-y divide-slate-100">
                {d.prossime.map((c) => {
                  const tardi = scaduta(c, d.adesso);
                  return (
                    <li key={c.chiave}>
                      <button
                        type="button"
                        onClick={() => apri(c)}
                        className={cn(
                          "flex w-full items-center justify-between gap-3 py-1.5 text-left text-sm hover:bg-slate-50",
                          tardi ? "text-red-700" : "text-slate-700",
                        )}
                      >
                        <span className="min-w-0 truncate">
                          {c.titolo}
                          {c.avanzamento && (
                            <span className="text-slate-400">
                              {" "}
                              · {c.avanzamento.fatti}/{c.avanzamento.totali}
                            </span>
                          )}
                          {c.tipo === "compito" && (
                            <span className="ml-1 rounded bg-amber-50 px-1 text-[10px] text-amber-700">
                              compito
                            </span>
                          )}
                        </span>
                        <span className="shrink-0 text-xs tabular-nums">
                          {tardi ? `scaduto ${dataBreve(c.scadenza)}` : dataBreve(c.scadenza)}
                        </span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </Riquadro>

          <Riquadro
            titolo="Ultime comunicazioni"
            azione={
              <button
                type="button"
                onClick={() => onScheda("comunicazioni")}
                className="text-xs text-blue-700 hover:underline"
              >
                {d.comunicazioniAperte} aperte · tutte →
              </button>
            }
          >
            {d.comunicazioni.length === 0 ? (
              <p className="text-sm text-slate-400">Nessuna comunicazione.</p>
            ) : (
              <ul className="divide-y divide-slate-100">
                {d.comunicazioni.map((t) => (
                  <li key={t.id}>
                    <button
                      type="button"
                      onClick={() => router.push(`/assistenza?apri=${t.id}`)}
                      className="flex w-full items-center justify-between gap-3 py-1.5 text-left text-sm text-slate-700 hover:bg-slate-50"
                    >
                      <span className="min-w-0 truncate">{t.titolo}</span>
                      <span className="shrink-0 text-xs text-slate-400">
                        {STATO_TICKET_LABELS[t.stato]} · {dataBreve(t.createdAt)}
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </Riquadro>
        </div>

        <div className="space-y-4">
          <Riquadro titolo="Progetti per stato">
            <div className="flex h-2.5 overflow-hidden rounded-full bg-slate-100">
              <span className="bg-slate-400" style={{ width: pct(d.daFare) }} />
              <span className="bg-amber-400" style={{ width: pct(d.inCorso) }} />
              <span className="bg-emerald-500" style={{ width: pct(d.fatti) }} />
            </div>
            <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-slate-500">
              <span>
                <i className="mr-1 inline-block h-2 w-2 rounded-full bg-slate-400" />
                {d.daFare} da fare
              </span>
              <span>
                <i className="mr-1 inline-block h-2 w-2 rounded-full bg-amber-400" />
                {d.inCorso} in corso
                {d.bloccati ? ` (${d.bloccati} bloccati)` : ""}
              </span>
              <span>
                <i className="mr-1 inline-block h-2 w-2 rounded-full bg-emerald-500" />
                {d.fatti} fatti nelle ultime 2 settimane
              </span>
            </div>
          </Riquadro>

          <Riquadro titolo="Chi ci lavora">
            {d.persone.length === 0 ? (
              <p className="text-sm text-slate-400">Nessuno assegnato.</p>
            ) : (
              <div className="flex flex-wrap items-center gap-1.5">
                {d.persone.map((n) => (
                  <span
                    key={n}
                    className="rounded-full bg-slate-100 px-2 py-0.5 text-xs text-slate-700"
                  >
                    {n}
                  </span>
                ))}
              </div>
            )}
          </Riquadro>

          <div className="grid gap-4 sm:grid-cols-2">
            <Riquadro titolo="Ultimo piano mensile">
              {d.ultimoPiano ? (
                <button
                  type="button"
                  onClick={() => router.push(`/piani?apri=${d.ultimoPiano!.id}`)}
                  className="block w-full text-left text-sm hover:underline"
                >
                  <span className="block font-medium text-slate-800">
                    {etichettaMese(d.ultimoPiano.mese)}
                  </span>
                  <span className="block truncate text-xs text-slate-500">
                    {d.ultimoPiano.servizioNome}
                  </span>
                  <span
                    className={cn(
                      "mt-1 inline-block rounded-full px-2 py-0.5 text-[11px] font-medium",
                      STATO_PIANO_BADGE[d.ultimoPiano.stato],
                    )}
                  >
                    {STATO_PIANO_LABELS[d.ultimoPiano.stato]}
                  </span>
                </button>
              ) : (
                <p className="text-sm text-slate-400">Nessun piano.</p>
              )}
            </Riquadro>

            <Riquadro titolo="Contratti attivi">
              {d.contrattiAttivi.length === 0 ? (
                <p className="text-sm text-slate-400">Nessun contratto attivo.</p>
              ) : (
                <ul className="space-y-1 text-sm">
                  {d.contrattiAttivi.slice(0, 4).map((c) => {
                    const s = statoEffettivo(c, d.adesso);
                    return (
                      <li key={c.id} className="flex items-center justify-between gap-2">
                        <span className="min-w-0 truncate text-slate-700">{c.oggetto}</span>
                        <span
                          className={cn(
                            "shrink-0 rounded-full px-1.5 py-0.5 text-[10px] font-medium",
                            STATO_CONTRATTO_BADGE[s],
                          )}
                          title={`Scade il ${dataLunga(c.dataScadenza)}`}
                        >
                          {STATO_CONTRATTO_LABELS[s]}
                        </span>
                      </li>
                    );
                  })}
                </ul>
              )}
            </Riquadro>
          </div>

          <Riquadro titolo="Economia">
            {d.economia ? (
              <dl className="grid grid-cols-3 gap-2 text-sm">
                <div>
                  <dt className="text-xs text-slate-500">Preventivi accettati</dt>
                  <dd className="font-semibold tabular-nums text-slate-900">
                    {euro(d.economia.accettati)}
                  </dd>
                </div>
                <div>
                  <dt className="text-xs text-slate-500">In trattativa</dt>
                  <dd className="font-semibold tabular-nums text-slate-900">
                    {euro(d.economia.inBallo)}
                  </dd>
                </div>
                <div>
                  <dt className="text-xs text-slate-500">Costi {d.adesso.getFullYear()}</dt>
                  <dd className="font-semibold tabular-nums text-slate-900">
                    {euro(d.economia.costi)}
                  </dd>
                </div>
                <p className="col-span-3 text-[11px] text-slate-400">
                  Importi senza IVA, dai preventivi del CRM.
                </p>
              </dl>
            ) : (
              <p className="flex items-center gap-2 text-sm text-slate-500">
                <Lock className="h-4 w-4 shrink-0" /> Visibile solo ad
                Amministrazione e Proprietà
              </p>
            )}
          </Riquadro>
        </div>
      </div>
    </div>
  );
}

function Numero({
  icona: Icona,
  n,
  testo,
  rosso,
  onClick,
}: {
  icona: typeof Lock;
  n: number;
  testo: string;
  rosso?: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        "rounded-xl border bg-white p-4 text-left hover:shadow-sm",
        rosso ? "border-red-200" : "border-slate-200",
      )}
    >
      <span className="flex items-center gap-2">
        <Icona className={cn("h-4 w-4", rosso ? "text-red-500" : "text-slate-400")} />
        <b
          className={cn(
            "text-2xl font-semibold tabular-nums",
            rosso ? "text-red-700" : "text-slate-900",
          )}
        >
          {n}
        </b>
      </span>
      <span className="mt-1 block truncate text-xs text-slate-500" title={testo}>
        {testo}
      </span>
    </button>
  );
}
