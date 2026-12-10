"use client";

// 🔎 RICERCA GLOBALE (Ctrl/⌘+K) — dal 20/08/2026 cerca IN TUTTO IL CRM:
// aziende, contatti, prodotti/servizi, preventivi, progetti, piani,
// comunicazioni, eventi, compiti, report (e costi, per chi vede i soldi).
// Ogni risultato porta DENTRO la sua scheda; i progetti aprono la sveglia ⏰
// già posizionata. Le zone riservate restano riservate anche qui
// (fornitori e costi solo per Proprietà/Amministrazione).
import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import Link from "next/link";
import {
  Search,
  Building2,
  Contact,
  Package,
  FileText,
  AlarmClock,
  CalendarRange,
  LifeBuoy,
  CalendarDays,
  ListTodo,
  BarChart3,
  Euro,
} from "lucide-react";
import { useRole } from "@/components/role-context";
import { useChiSei } from "@/lib/team-store";
import { useContatti, zoneVisibili, relazioneDi } from "@/lib/contatti-store";
import { usePersone } from "@/lib/persone-store";
import { useServizi } from "@/lib/servizi-store";
import { useArchivioPreventivi } from "@/lib/archivio-preventivi-store";
import { useLavori, etichettaMese } from "@/lib/lavori-store";
import { usePiani } from "@/lib/piani-store";
import { useTickets } from "@/lib/tickets-store";
import { useEventi } from "@/lib/eventi-store";
import { useCompiti } from "@/lib/compiti-store";
import { useCosti } from "@/lib/costi-store";
import { useReport, visibiliA } from "@/lib/report-store";
import { useApriProgetto } from "@/lib/apri-progetto";
import { vedeEconomia } from "@/lib/roles";

// Risultati per contenitore: la lista resta leggibile. (10/12/2026, piano
// «stile Jira», task G4) Da 5 a 8; se ce ne sono di più, in fondo al
// gruppo si dice quanti e, dove esiste una pagina che sa filtrare (la
// Bacheca per progetti, compiti e comunicazioni), «vedi tutti» la apre già
// filtrata con la stessa ricerca.
const PER_GRUPPO = 8;

export function GlobalSearch() {
  const apriProgetto = useApriProgetto();
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState("");
  const inputRef = useRef<HTMLInputElement>(null);
  const { role } = useRole();
  const chiSei = useChiSei();
  const aziende = useContatti();
  const persone = usePersone();
  const servizi = useServizi();
  const preventivi = useArchivioPreventivi();
  const lavori = useLavori();
  const piani = usePiani();
  const tickets = useTickets();
  const eventi = useEventi();
  const compiti = useCompiti();
  const costi = useCosti();
  const report = useReport();

  // Scorciatoia Ctrl/⌘+K per aprire, Esc per chiudere.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setOpen((v) => !v);
      } else if (e.key === "Escape") {
        setOpen(false);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  useEffect(() => {
    if (open) {
      setQ("");
      // focus dopo il render del modale
      setTimeout(() => inputRef.current?.focus(), 0);
    }
  }, [open]);

  const query = q.trim().toLowerCase();
  const match = (...parts: (string | undefined | null)[]) =>
    parts.filter(Boolean).join(" ").toLowerCase().includes(query);

  const vedeSoldi = vedeEconomia(role);
  const zone = zoneVisibili(role);

  // ── ogni contenitore, filtrato dalla stessa domanda ────────────────────
  const aziendeRes = query
    ? aziende
        .filter((c) => zone.includes(relazioneDi(c)))
        .filter((c) =>
          match(
            c.azienda,
            c.nome,
            c.settore,
            ...(c.settori ?? []),
            c.telefono,
            c.email,
            c.citta,
            c.partitaIva,
          ),
        )
    : [];
  const personeRes = query
    ? persone
        .filter((p) => match(p.nome, p.aziendaNome, p.ruolo, p.email, p.telefono))
    : [];
  const serviziRes = query
    ? servizi
        .filter((s) => match(s.codice, s.nome, s.categoria))
    : [];
  const preventiviRes = query
    ? preventivi
        .filter((p) =>
          match(p.cliente, ...p.righe.map((r) => r.nome), ...p.righe.map((r) => r.codice)),
        )
    : [];
  const progettiRes = query
    ? lavori
        .filter((l) => match(l.titolo, l.cliente, l.servizioCodice))
    : [];
  const pianiRes = query
    ? piani
        .filter((x) =>
          match(x.clienteNome, x.servizioNome, x.obiettivo, etichettaMese(x.mese)),
        )
    : [];
  const ticketRes = query
    ? tickets
        .filter((t) => match(t.titolo, t.aziendaNome, t.descrizione))
    : [];
  const eventiRes = query
    ? eventi
        .filter((e) => match(e.titolo, e.contattoNome, ...(e.personaNomi ?? [])))
    : [];
  const compitiRes = query
    ? compiti
        .filter((c) => match(c.titolo, c.cliente, c.assegnatoNome))
    : [];
  const reportRes = query
    ? visibiliA(report, chiSei?.id ?? null, role === "admin")
        .filter((r) => match(r.nome, r.tipologia))
    : [];
  const costiRes =
    query && vedeSoldi
      ? costi
          .filter((c) => match(c.descrizione, c.aziendaNome, c.tipo))
        : [];

  const nessuno =
    query &&
    [
      aziendeRes,
      personeRes,
      serviziRes,
      preventiviRes,
      progettiRes,
      pianiRes,
      ticketRes,
      eventiRes,
      compitiRes,
      reportRes,
      costiRes,
    ].every((r) => r.length === 0);

  const chiudi = () => setOpen(false);
  // «vedi tutti» nella Bacheca, filtrata per tipo e con la stessa ricerca
  const inBacheca = (tipo: string) =>
    `/bacheca?${new URLSearchParams({ tipi: tipo, q: q.trim() }).toString()}`;
  const euro = (v: number) =>
    v.toLocaleString("it-IT", { style: "currency", currency: "EUR" });

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="ml-auto flex items-center gap-2 rounded-lg border border-slate-200 px-3 py-1.5 text-sm text-slate-400 hover:bg-slate-50 md:ml-0 md:w-full md:max-w-sm"
      >
        <Search className="h-4 w-4" />
        <span className="hidden md:inline">Cerca in tutto il CRM…</span>
        <kbd className="ml-auto hidden rounded border border-slate-200 px-1.5 text-xs md:inline">
          Ctrl K
        </kbd>
      </button>

      {/* APPESA AL FONDO DELLA PAGINA, NON QUI DENTRO (01/09/2026). La
          testata ha lo sfondo sfocato (`backdrop-blur`), e in CSS un
          elemento sfocato diventa il riferimento per tutto quello che sta
          «fisso» dentro di lui: il velo scuro, invece dello schermo intero,
          copriva la sola striscia della testata (misurato: 1100x118 invece
          di 1280x860) e cliccando fuori la ricerca non si chiudeva. */}
      {open && createPortal(
        <div
          className="fixed inset-0 z-50 flex justify-center bg-black/30 p-4 pt-[12vh]"
          onClick={chiudi}
        >
          <div
            className="h-fit w-full max-w-lg overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center gap-2 border-b border-slate-100 px-4">
              <Search className="h-4 w-4 text-slate-400" />
              <input
                ref={inputRef}
                value={q}
                onChange={(e) => setQ(e.target.value)}
                placeholder="Cerca azienda, contatto, preventivo, progetto…"
                className="w-full py-3 text-sm outline-none"
              />
            </div>

            <div className="max-h-[60vh] overflow-y-auto">
              {!query && (
                <p className="px-4 py-8 text-center text-sm text-slate-400">
                  Scrivi per cercare in tutto il CRM: aziende, contatti,
                  prodotti, preventivi, progetti, piani, comunicazioni,
                  calendario e report.
                </p>
              )}
              {nessuno && (
                <p className="px-4 py-8 text-center text-sm text-slate-400">
                  Nessun risultato per “{q}”.
                </p>
              )}

              {aziendeRes.length > 0 && (
                <Group label="Aziende" totale={aziendeRes.length} onGo={chiudi}>
                  {aziendeRes.slice(0, PER_GRUPPO).map((c) => (
                    <Row
                      key={c.id}
                      href={`/vendita/${c.id}?scheda=panoramica`}
                      icon={Building2}
                      title={c.azienda || c.nome}
                      subtitle={[
                        c.nome !== (c.azienda || c.nome) ? c.nome : null,
                        (c.settori ?? []).join(", ") || c.settore,
                        c.citta,
                        c.telefono,
                      ]
                        .filter(Boolean)
                        .join(" · ")}
                      onGo={chiudi}
                    />
                  ))}
                </Group>
              )}

              {personeRes.length > 0 && (
                <Group label="Contatti" totale={personeRes.length} onGo={chiudi}>
                  {personeRes.slice(0, PER_GRUPPO).map((p) => (
                    <Row
                      key={p.id}
                      href={`/contatti?apri=${p.id}`}
                      icon={Contact}
                      title={p.nome}
                      subtitle={[p.aziendaNome, p.ruolo, p.telefono]
                        .filter(Boolean)
                        .join(" · ")}
                      onGo={chiudi}
                    />
                  ))}
                </Group>
              )}

              {serviziRes.length > 0 && (
                <Group label="Prodotti/Servizi" totale={serviziRes.length} onGo={chiudi}>
                  {serviziRes.slice(0, PER_GRUPPO).map((s) => (
                    <Row
                      key={s.id}
                      href={`/prodotti?apri=${s.id}`}
                      icon={Package}
                      title={s.nome}
                      subtitle={[s.codice, s.categoria].filter(Boolean).join(" · ")}
                      onGo={chiudi}
                    />
                  ))}
                </Group>
              )}

              {preventiviRes.length > 0 && (
                <Group label="Preventivi" totale={preventiviRes.length} onGo={chiudi}>
                  {preventiviRes.slice(0, PER_GRUPPO).map((p) => (
                    <Row
                      key={p.id}
                      href={`/preventivi?apri=${p.id}`}
                      icon={FileText}
                      title={p.cliente}
                      subtitle={`${p.righe.length} voci · ${new Date(p.data).toLocaleDateString("it-IT")}`}
                      onGo={chiudi}
                    />
                  ))}
                </Group>
              )}

              {progettiRes.length > 0 && (
                <Group label="Progetti" totale={progettiRes.length} tutti={inBacheca("progetto")} onGo={chiudi}>
                  {progettiRes.slice(0, PER_GRUPPO).map((l) => (
                    <Row
                      key={l.id}
                      icon={AlarmClock}
                      title={
                        l.titolo + (l.mese ? ` · ${etichettaMese(l.mese)}` : "")
                      }
                      subtitle={[l.cliente, l.assegnatiNomi?.join(", ")]
                        .filter(Boolean)
                        .join(" · ")}
                      onGo={() => {
                        chiudi();
                        // (10/12/2026) si apre nella scheda del cliente,
                        // linguetta Progetti, già aperto (prima: la sveglia)
                        if ((l.sezioni?.length ?? 0) > 0) apriProgetto(l.id);
                      }}
                      href={(l.sezioni?.length ?? 0) > 0 ? undefined : "/"}
                    />
                  ))}
                </Group>
              )}

              {pianiRes.length > 0 && (
                <Group label="Piani mensili" totale={pianiRes.length} onGo={chiudi}>
                  {pianiRes.slice(0, PER_GRUPPO).map((x) => (
                    <Row
                      key={x.id}
                      href={`/piani?apri=${x.id}`}
                      icon={CalendarRange}
                      title={`${etichettaMese(x.mese)} · ${x.clienteNome}`}
                      subtitle={[x.servizioNome, x.obiettivo]
                        .filter(Boolean)
                        .join(" · ")}
                      onGo={chiudi}
                    />
                  ))}
                </Group>
              )}

              {ticketRes.length > 0 && (
                <Group label="Comunicazioni" totale={ticketRes.length} tutti={inBacheca("comunicazione")} onGo={chiudi}>
                  {ticketRes.slice(0, PER_GRUPPO).map((t) => (
                    <Row
                      key={t.id}
                      href={`/assistenza?apri=${t.id}`}
                      icon={LifeBuoy}
                      title={t.titolo}
                      subtitle={t.aziendaNome}
                      onGo={chiudi}
                    />
                  ))}
                </Group>
              )}

              {eventiRes.length > 0 && (
                <Group label="Eventi" totale={eventiRes.length} onGo={chiudi}>
                  {eventiRes.slice(0, PER_GRUPPO).map((e) => (
                    <Row
                      key={e.id}
                      href="/calendario"
                      icon={CalendarDays}
                      title={e.titolo}
                      subtitle={[
                        new Date(e.quando).toLocaleString("it-IT", {
                          day: "2-digit",
                          month: "2-digit",
                          hour: "2-digit",
                          minute: "2-digit",
                        }),
                        e.contattoNome,
                      ]
                        .filter(Boolean)
                        .join(" · ")}
                      onGo={chiudi}
                    />
                  ))}
                </Group>
              )}

              {compitiRes.length > 0 && (
                <Group label="Compiti" totale={compitiRes.length} tutti={inBacheca("compito")} onGo={chiudi}>
                  {compitiRes.slice(0, PER_GRUPPO).map((c) => (
                    <Row
                      key={c.id}
                      // (10/12/2026, G4) dritto sul compito: il calendario
                      // lo apre se ha una data, altrimenti resta su oggi
                      href={`/calendario?apri=cp-${c.id}`}
                      icon={ListTodo}
                      title={c.titolo}
                      subtitle={[c.cliente, c.assegnatoNome]
                        .filter(Boolean)
                        .join(" · ")}
                      onGo={chiudi}
                    />
                  ))}
                </Group>
              )}

              {reportRes.length > 0 && (
                <Group label="Report" totale={reportRes.length} onGo={chiudi}>
                  {reportRes.slice(0, PER_GRUPPO).map((r) => (
                    <Row
                      key={r.id}
                      href={`/report?apri=${r.id}`}
                      icon={BarChart3}
                      title={r.nome}
                      subtitle={r.tipologia}
                      onGo={chiudi}
                    />
                  ))}
                </Group>
              )}

              {costiRes.length > 0 && (
                <Group label="Costi" totale={costiRes.length} onGo={chiudi}>
                  {costiRes.slice(0, PER_GRUPPO).map((c) => (
                    <Row
                      key={c.id}
                      href={`/vendita/${c.aziendaId}`}
                      icon={Euro}
                      title={`${euro(c.importo)}${c.descrizione ? ` — ${c.descrizione}` : ""}`}
                      subtitle={[
                        c.aziendaNome,
                        new Date(c.data).toLocaleDateString("it-IT"),
                      ]
                        .filter(Boolean)
                        .join(" · ")}
                      onGo={chiudi}
                    />
                  ))}
                </Group>
              )}
            </div>
          </div>
        </div>,
        document.body,
      )}
    </>
  );
}

function Group({
  label,
  totale,
  tutti,
  onGo,
  children,
}: {
  label: string;
  /** quanti risultati in tutto (se sono più di PER_GRUPPO lo si dice) */
  totale: number;
  /** la pagina che li mostra tutti, già filtrata (se esiste) */
  tutti?: string;
  onGo: () => void;
  children: React.ReactNode;
}) {
  const altri = totale - PER_GRUPPO;
  return (
    <div>
      <div className="flex items-baseline justify-between px-4 pt-3 text-[11px] font-semibold uppercase tracking-wide text-slate-400">
        <span>{label}</span>
        {altri > 0 && (
          tutti ? (
            <Link
              href={tutti}
              onClick={onGo}
              className="normal-case tracking-normal text-teal-700 hover:underline"
            >
              vedi tutti nella Bacheca ({totale})
            </Link>
          ) : (
            <span className="font-normal normal-case tracking-normal">
              altri {altri}: scrivi di più per restringere
            </span>
          )
        )}
      </div>
      <ul className="py-1">{children}</ul>
    </div>
  );
}

function Row({
  href,
  icon: Icon,
  title,
  subtitle,
  onGo,
}: {
  /** senza indirizzo la riga è un'azione (es. aprire la sveglia) */
  href?: string;
  icon: React.ComponentType<{ className?: string }>;
  title: string;
  subtitle?: string;
  onGo: () => void;
}) {
  const dentro = (
    <>
      <Icon className="h-4 w-4 shrink-0 text-slate-400" />
      <span className="min-w-0">
        <span className="block truncate text-sm font-medium text-slate-800">
          {title}
        </span>
        {subtitle && (
          <span className="block truncate text-xs text-slate-400">
            {subtitle}
          </span>
        )}
      </span>
    </>
  );
  const classe = "flex w-full items-center gap-3 px-4 py-2.5 text-left hover:bg-slate-50";
  return (
    <li>
      {href ? (
        <Link href={href} onClick={onGo} className={classe}>
          {dentro}
        </Link>
      ) : (
        <button type="button" onClick={onGo} className={classe}>
          {dentro}
        </button>
      )}
    </li>
  );
}
