"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { Search, Users, Wrench } from "lucide-react";
import { useContatti } from "@/lib/contatti-store";
import { useLavori, DEST_LABELS } from "@/lib/lavori-store";

export function GlobalSearch() {
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState("");
  const inputRef = useRef<HTMLInputElement>(null);
  const contatti = useContatti();
  const lavori = useLavori();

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
  const match = (...parts: (string | undefined)[]) =>
    parts.filter(Boolean).join(" ").toLowerCase().includes(query);

  const contattiRes = query
    ? contatti
        .filter((c) => match(c.azienda, c.nome, c.settore, c.telefono, c.email))
        .slice(0, 6)
    : [];
  const lavoriRes = query
    ? lavori.filter((l) => match(l.titolo, l.cliente)).slice(0, 6)
    : [];
  const nessuno = query && contattiRes.length === 0 && lavoriRes.length === 0;

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="ml-auto flex items-center gap-2 rounded-lg border border-slate-200 px-3 py-1.5 text-sm text-slate-400 hover:bg-slate-50 md:ml-0 md:w-full md:max-w-sm"
      >
        <Search className="h-4 w-4" />
        <span className="hidden md:inline">Cerca cliente, lavoro…</span>
        <kbd className="ml-auto hidden rounded border border-slate-200 px-1.5 text-xs md:inline">
          Ctrl K
        </kbd>
      </button>

      {open && (
        <div
          className="fixed inset-0 z-50 flex justify-center bg-black/30 p-4 pt-[12vh]"
          onClick={() => setOpen(false)}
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
                placeholder="Cerca cliente, lead, lavoro…"
                className="w-full py-3 text-sm outline-none"
              />
            </div>

            <div className="max-h-[60vh] overflow-y-auto">
              {!query && (
                <p className="px-4 py-8 text-center text-sm text-slate-400">
                  Scrivi per cercare tra contatti e lavori.
                </p>
              )}
              {nessuno && (
                <p className="px-4 py-8 text-center text-sm text-slate-400">
                  Nessun risultato per “{q}”.
                </p>
              )}

              {contattiRes.length > 0 && (
                <Group label="Contatti">
                  {contattiRes.map((c) => (
                    <Row
                      key={c.id}
                      href={`/vendita/${c.id}`}
                      icon={Users}
                      title={c.azienda || c.nome}
                      subtitle={[c.nome !== (c.azienda || c.nome) ? c.nome : null, c.settore, c.telefono]
                        .filter(Boolean)
                        .join(" · ")}
                      onGo={() => setOpen(false)}
                    />
                  ))}
                </Group>
              )}

              {lavoriRes.length > 0 && (
                <Group label="Lavori">
                  {lavoriRes.map((l) => (
                    <Row
                      key={l.id}
                      href="/"
                      icon={Wrench}
                      title={l.titolo}
                      subtitle={[DEST_LABELS[l.capability], l.cliente]
                        .filter(Boolean)
                        .join(" · ")}
                      onGo={() => setOpen(false)}
                    />
                  ))}
                </Group>
              )}
            </div>
          </div>
        </div>
      )}
    </>
  );
}

function Group({
  label,
  children,
}: {
  label: string;
  children: React.ReactNode;
}) {
  return (
    <div>
      <div className="px-4 pt-3 text-[11px] font-semibold uppercase tracking-wide text-slate-400">
        {label}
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
  href: string;
  icon: React.ComponentType<{ className?: string }>;
  title: string;
  subtitle?: string;
  onGo: () => void;
}) {
  return (
    <li>
      <Link
        href={href}
        onClick={onGo}
        className="flex items-center gap-3 px-4 py-2.5 hover:bg-slate-50"
      >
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
      </Link>
    </li>
  );
}
