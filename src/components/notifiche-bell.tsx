"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Bell } from "lucide-react";
import { cn } from "@/lib/utils";
import { useRole } from "@/components/role-context";
import type { Capability, Role } from "@/lib/roles";
import { useContatti, type Contatto } from "@/lib/contatti-store";
import { DEST_LABELS, type Lavoro } from "@/lib/lavori-store";
import { useLavoriAttivi } from "@/lib/sospensioni";
import {
  useContratti,
  statoEffettivo,
  giorniAllaScadenza,
  type Contratto,
} from "@/lib/contratti-store";
import {
  useTickets,
  destinatariTicket,
  type Ticket,
} from "@/lib/tickets-store";
import { useNote, type Nota } from "@/lib/note-store";
import { useChiSei } from "@/lib/team-store";
import { useGruppi, type Gruppo } from "@/lib/gruppi-store";

type Alert = {
  id: string;
  title: string;
  subtitle?: string;
  href: string;
  urgent?: boolean;
};

function endOfToday() {
  const d = new Date();
  d.setHours(23, 59, 59, 999);
  return d;
}
const isDue = (q?: string) => !q || new Date(q) <= endOfToday();
const fmt = (q: string) =>
  new Date(q).toLocaleString("it-IT", {
    day: "2-digit",
    month: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  });

const TIPO_LABEL: Record<Contatto["tipo"], string> = {
  lead: "Lead",
  chiamare: "Chiamare",
  incontrare: "Incontrare",
  da_fare: "Da fare",
};

// Genera gli avvisi in base al ruolo, dai dati locali.
function buildAlerts(
  role: Role,
  caps: Capability[],
  contatti: Contatto[],
  lavori: Lavoro[],
  contratti: Contratto[],
  note: Nota[],
  tickets: Ticket[],
  chiSeiId: string | null,
  gruppi: Gruppo[],
): Alert[] {
  const items: Alert[] = [];
  const openLavori = (pred: (l: Lavoro) => boolean) =>
    lavori.filter((l) => !l.fatto && pred(l));

  // TICKET aperti assegnati a me, anche tramite un gruppo di lavoro
  // (per il capo anche quelli che non ha ancora preso in carico nessuno)
  tickets
    .filter((t) => {
      if (t.stato === "chiuso") return false;
      const suoi = destinatariTicket(t, gruppi);
      return (
        (!!chiSeiId && suoi.includes(chiSeiId)) ||
        (role === "admin" && suoi.length === 0)
      );
    })
    .forEach((t) =>
      items.push({
        id: "tk-" + t.id,
        title: `Ticket: ${t.titolo}`,
        subtitle: t.aziendaNome
          ? `${t.aziendaNome} · ${t.stato === "aperto" ? "da prendere in carico" : "in lavorazione"}`
          : "Comunicazioni",
        href: "/assistenza",
        urgent: t.priorita === "alta",
      }),
    );

  // NOTE non lette indirizzate a me (serve "chi sei" impostato)
  if (chiSeiId) {
    note
      .filter((n) => !n.letta && n.aId === chiSeiId)
      .forEach((n) =>
        items.push({
          id: "nota-" + n.id,
          title: `Nota da ${n.daNome}`,
          subtitle: n.testo,
          href: "/calendario",
          urgent: true,
        }),
      );
  }

  // CONTRATTI in scadenza / scaduti (venditore, direttore, capo)
  if (role === "venditore" || role === "responsabile" || role === "admin") {
    contratti.forEach((k) => {
      const stato = statoEffettivo(k);
      if (stato === "in_scadenza" || stato === "scaduto") {
        const g = giorniAllaScadenza(k);
        items.push({
          id: "contr-" + k.id,
          title:
            stato === "scaduto"
              ? `Contratto scaduto: ${k.clienteNome}`
              : `Contratto in scadenza: ${k.clienteNome}`,
          subtitle:
            g < 0
              ? `${k.oggetto} · scaduto da ${Math.abs(g)} gg`
              : `${k.oggetto} · scade tra ${g} gg`,
          href: `/vendita/${k.contattoId}`,
          urgent: stato === "scaduto",
        });
      }
    });
  }

  if (role === "venditore" || role === "admin") {
    contatti
      .filter((c) => c.tipo === "lead" && !c.fatto)
      .forEach((c) =>
        items.push({
          id: "lead-" + c.id,
          title: `Ricontatta ${c.azienda || c.nome}`,
          subtitle: "Lead da lavorare",
          href: `/vendita/${c.id}`,
        }),
      );
    contatti
      .filter((c) => c.tipo !== "lead" && !c.fatto && isDue(c.quando))
      .forEach((c) =>
        items.push({
          id: "az-" + c.id,
          title: `${TIPO_LABEL[c.tipo]}: ${c.azienda || c.nome}`,
          subtitle: c.quando ? fmt(c.quando) : "Da fare oggi",
          href: `/vendita/${c.id}`,
          urgent: true,
        }),
      );
    openLavori((l) => l.capability === "venditore").forEach((l) =>
      items.push({
        id: "lav-" + l.id,
        title: l.titolo,
        subtitle: "Task assegnato a te",
        href: "/",
      }),
    );
  }

  if (role === "operativo") {
    openLavori((l) => (caps as string[]).includes(l.capability)).forEach((l) =>
      items.push({
        id: "lav-" + l.id,
        title: l.titolo,
        subtitle: l.scadenza ? `Scadenza ${fmt(l.scadenza)}` : l.cliente || "Lavoro",
        href: "/",
        urgent: l.scadenza ? new Date(l.scadenza) <= endOfToday() : false,
      }),
    );
  }

  if (role === "responsabile") {
    openLavori((l) => l.capability === "direttore").forEach((l) =>
      items.push({
        id: "lav-" + l.id,
        title: l.titolo,
        subtitle: "Incarico dal capo",
        href: "/",
      }),
    );
  }

  if (role === "admin") {
    openLavori((l) => l.capability !== "venditore").forEach((l) =>
      items.push({
        id: "lavadm-" + l.id,
        title: l.titolo,
        subtitle: `Per: ${DEST_LABELS[l.capability]}`,
        href: "/",
      }),
    );
  }

  // Gli avvisi sull'avanzamento della PRODUZIONE sono stati tolti col modulo
  // (17/08/2026): rinasceranno dai Report, sui dati veri degli step.

  return items;
}

export function NotificheBell({
  icona: Icona = Bell,
  titolo = "Notifiche",
}: {
  icona?: typeof Bell;
  titolo?: string;
} = {}) {
  const { role, capabilities } = useRole();
  const contatti = useContatti();
  // senza i progetti sospesi (04/12/2026)
  const lavori = useLavoriAttivi();
  const contratti = useContratti();
  const note = useNote();
  const tickets = useTickets();
  const chiSei = useChiSei();
  const gruppi = useGruppi();
  const [open, setOpen] = useState(false);
  const pathname = usePathname();
  // Cambio pagina → pannello chiuso (niente veli invisibili che bloccano i tap)
  useEffect(() => {
    setOpen(false);
  }, [pathname]);

  const alerts = buildAlerts(
    role,
    capabilities,
    contatti,
    lavori,
    contratti,
    note,
    tickets,
    chiSei?.id ?? null,
    gruppi,
  );
  const count = alerts.length;

  return (
    <div className="relative">
      <button
        type="button"
        aria-label={titolo}
        onClick={() => setOpen((v) => !v)}
        className="relative grid h-9 w-9 place-items-center rounded-lg text-slate-500 hover:bg-slate-100"
      >
        <Icona className="h-5 w-5" />
        {count > 0 && (
          <span className="absolute -right-0.5 -top-0.5 grid h-4 min-w-4 place-items-center rounded-full bg-red-500 px-1 text-[10px] font-semibold text-white">
            {count > 9 ? "9+" : count}
          </span>
        )}
      </button>

      {open && (
        <>
          {/* backdrop per chiudere */}
          <div className="fixed inset-0 z-30" onClick={() => setOpen(false)} />
          <div className="absolute right-0 top-11 z-40 max-h-[70vh] w-[min(88vw,20rem)] overflow-y-auto rounded-xl border border-slate-200 bg-white shadow-lg">
            <div className="border-b border-slate-100 px-4 py-2 text-sm font-semibold text-slate-800">
              {titolo} {count > 0 && `(${count})`}
            </div>
            {count === 0 ? (
              <div className="px-4 py-8 text-center text-sm text-slate-400">
                Tutto in ordine, nessun avviso.
              </div>
            ) : (
              <ul className="divide-y divide-slate-100">
                {alerts.map((a) => (
                  <li key={a.id}>
                    <Link
                      href={a.href}
                      onClick={() => setOpen(false)}
                      className="flex items-start gap-2 px-4 py-3 hover:bg-slate-50"
                    >
                      <span
                        className={cn(
                          "mt-1.5 h-2 w-2 shrink-0 rounded-full",
                          a.urgent ? "bg-red-500" : "bg-blue-500",
                        )}
                      />
                      <span className="min-w-0">
                        <span className="block truncate text-sm font-medium text-slate-800">
                          {a.title}
                        </span>
                        {a.subtitle && (
                          <span className="block truncate text-xs text-slate-400">
                            {a.subtitle}
                          </span>
                        )}
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </>
      )}
    </div>
  );
}
