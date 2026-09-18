"use client";

// TEAM — il capo registra i collaboratori (nome + ruolo + specializzazioni).
// Oggi serve per calendario, note e assegnazioni; col database diventeranno
// utenti veri con accessi propri.
import { useState } from "react";
import { UserPlus, Trash2, Users, UsersRound, Check } from "lucide-react";
import { cn } from "@/lib/utils";
import { useRole } from "@/components/role-context";
import {
  useTeam,
  addPersona,
  removePersona,
  updatePersona,
  setColorePersona,
  colorePersona,
  PALETTE_COLORI,
  type Persona,
} from "@/lib/team-store";
import {
  useGruppi,
  addGruppo,
  updateGruppo,
  removeGruppo,
} from "@/lib/gruppi-store";
import {
  ROLES,
  ROLE_LABELS,
  CAPABILITIES,
  CAPABILITY_LABELS,
  type Capability,
  type Role,
} from "@/lib/roles";

export default function TeamPage() {
  const { role } = useRole();
  const team = useTeam();
  const [nome, setNome] = useState("");
  const [email, setEmail] = useState("");
  const [ruolo, setRuolo] = useState<Role>("venditore");
  const [caps, setCaps] = useState<Capability[]>(["grafica"]);

  if (role !== "admin") {
    return (
      <div className="rounded-xl border border-dashed border-slate-200 px-4 py-12 text-center text-sm text-slate-400">
        La gestione del team è riservata al capo.
      </div>
    );
  }

  const toggleCap = (c: Capability) =>
    setCaps((prev) =>
      prev.includes(c) ? prev.filter((x) => x !== c) : [...prev, c],
    );

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!nome.trim()) return;
    addPersona({
      nome: nome.trim(),
      email: email.trim() || undefined,
      ruolo,
      capabilities: ruolo === "operativo" ? caps : undefined,
    });
    setNome("");
    setEmail("");
  };

  return (
    <div className="space-y-5">
      <div>
        <h1 className="flex items-center gap-2 text-2xl font-semibold text-slate-900">
          <Users className="h-6 w-6" /> Team
        </h1>
        <p className="text-sm text-slate-500">
          I tuoi collaboratori: servono per calendario, note e assegnazioni.
          Col database avranno accessi propri.
        </p>
      </div>

      {/* Nuovo collaboratore */}
      <form
        onSubmit={submit}
        className="space-y-3 rounded-xl border border-slate-200 bg-white p-4"
      >
        <span className="block text-sm font-semibold text-slate-800">
          Aggiungi collaboratore
        </span>
        <div className="grid gap-3 sm:grid-cols-3">
          <label className="block">
            <span className="mb-1 block text-xs font-medium text-slate-500">
              Nome *
            </span>
            <input
              value={nome}
              onChange={(e) => setNome(e.target.value)}
              placeholder="Es. Mario Rossi"
              className="input"
            />
          </label>
          {/* La mail con cui accede: compare in «Manda notifica a» */}
          <label className="block">
            <span className="mb-1 block text-xs font-medium text-slate-500">
              Email
            </span>
            <input
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="nome@scalaweb.it"
              className="input"
            />
          </label>
          <label className="block">
            <span className="mb-1 block text-xs font-medium text-slate-500">
              Ruolo
            </span>
            <select
              value={ruolo}
              onChange={(e) => setRuolo(e.target.value as Role)}
              className="input"
            >
              {ROLES.map((r) => (
                <option key={r} value={r}>
                  {ROLE_LABELS[r]}
                </option>
              ))}
            </select>
          </label>
        </div>
        {ruolo === "operativo" && (
          <div>
            <span className="mb-1 block text-xs font-medium text-slate-500">
              Specializzazioni (combinabili)
            </span>
            <div className="flex flex-wrap gap-2">
              {CAPABILITIES.map((c) => {
                const on = caps.includes(c);
                return (
                  <button
                    key={c}
                    type="button"
                    onClick={() => toggleCap(c)}
                    className={cn(
                      "rounded-full border px-3 py-1.5 text-xs font-medium",
                      on
                        ? "border-slate-900 bg-slate-900 text-white"
                        : "border-slate-200 bg-white text-slate-600",
                    )}
                  >
                    {CAPABILITY_LABELS[c]}
                  </button>
                );
              })}
            </div>
          </div>
        )}
        <div className="flex justify-end">
          <button
            type="submit"
            className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-4 py-2 text-sm font-medium text-white hover:bg-slate-800"
          >
            <UserPlus className="h-4 w-4" /> Aggiungi
          </button>
        </div>
      </form>

      {/* Elenco */}
      {team.length === 0 ? (
        <div className="rounded-xl border border-dashed border-slate-200 px-4 py-12 text-center text-sm text-slate-400">
          Nessun collaboratore ancora. Aggiungili qui sopra: poi ognuno potrà
          scegliere &quot;Chi sei&quot; dal menu laterale e vedere il proprio
          calendario.
        </div>
      ) : (
        <ul className="space-y-2">
          {team.map((p) => (
            <RigaPersona key={p.id} p={p} team={team} />
          ))}
        </ul>
      )}

      {/* Gruppi di lavoro */}
      <GruppiSezione team={team} />
    </div>
  );
}

// ── Riga persona: avatar col SUO colore + scelta colore (unico) ─────────
function RigaPersona({ p, team }: { p: Persona; team: Persona[] }) {
  const [erroreColore, setErroreColore] = useState(false);
  const coloriPresi = new Set(
    team.filter((x) => x.id !== p.id && x.colore).map((x) => x.colore),
  );

  const scegli = (c: string) => {
    const ok = setColorePersona(p.id, c);
    setErroreColore(!ok);
  };

  return (
    <li className="rounded-xl border border-slate-200 bg-white p-3">
      <div className="flex items-center gap-3">
        <span
          className="grid h-9 w-9 shrink-0 place-items-center rounded-full text-sm font-semibold text-white"
          style={{ backgroundColor: colorePersona(p) }}
        >
          {p.nome
            .split(" ")
            .map((x) => x[0])
            .slice(0, 2)
            .join("")
            .toUpperCase()}
        </span>
        <div className="min-w-0 flex-1">
          <div className="truncate text-sm font-medium text-slate-900">
            {p.nome}
          </div>
          <div className="text-xs text-slate-500">
            {ROLE_LABELS[p.ruolo]}
            {p.capabilities?.length
              ? ` · ${p.capabilities.map((c) => CAPABILITY_LABELS[c]).join(", ")}`
              : ""}
          </div>
          {/* Email d'accesso: compare nel campo «Manda notifica a» dei form */}
          <input
            value={p.email ?? ""}
            onChange={(e) =>
              updatePersona(p.id, { email: e.target.value || undefined })
            }
            placeholder="email di accesso"
            className="mt-1 w-full max-w-xs rounded-md border border-slate-200 px-2 py-1 text-xs text-slate-600"
          />
        </div>
        <button
          type="button"
          onClick={() => removePersona(p.id)}
          aria-label="Rimuovi"
          className="grid h-9 w-9 shrink-0 place-items-center rounded-lg text-slate-400 hover:bg-red-50 hover:text-red-600"
        >
          <Trash2 className="h-4 w-4" />
        </button>
      </div>

      {/* Scelta colore: i colori già presi da altri sono disabilitati */}
      <div className="mt-2 flex flex-wrap items-center gap-1.5 pl-12">
        <span className="mr-1 text-[10px] font-medium uppercase tracking-wide text-slate-400">
          Colore
        </span>
        {PALETTE_COLORI.map((c) => {
          const preso = coloriPresi.has(c);
          const attivo = p.colore === c;
          return (
            <button
              key={c}
              type="button"
              onClick={() => !preso && scegli(c)}
              disabled={preso}
              title={preso ? "Già usato da un altro utente" : "Scegli questo colore"}
              aria-label={`Colore ${c}`}
              className={cn(
                "grid h-5 w-5 place-items-center rounded-full transition-transform",
                attivo && "ring-2 ring-slate-900 ring-offset-1",
                preso ? "cursor-not-allowed opacity-25" : "hover:scale-110",
              )}
              style={{ backgroundColor: c }}
            >
              {attivo && <Check className="h-3 w-3 text-white" />}
            </button>
          );
        })}
        {erroreColore && (
          <span className="text-[10px] text-red-500">
            Colore già in uso: scegline un altro.
          </span>
        )}
      </div>
    </li>
  );
}

// ── Gruppi di lavoro: crea, membri, elimina ─────────────────────────────
function GruppiSezione({ team }: { team: Persona[] }) {
  const gruppi = useGruppi();
  const [nome, setNome] = useState("");
  const [membri, setMembri] = useState<string[]>([]);

  const toggleMembro = (id: string) =>
    setMembri((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id],
    );

  const crea = (e: React.FormEvent) => {
    e.preventDefault();
    if (!nome.trim() || membri.length === 0) return;
    addGruppo(nome, membri);
    setNome("");
    setMembri([]);
  };

  return (
    <section className="space-y-3">
      <h2 className="flex items-center gap-2 text-lg font-semibold text-slate-900">
        <UsersRound className="h-5 w-5" /> Gruppi di lavoro
      </h2>
      <p className="text-sm text-slate-500">
        Un&apos;informazione assegnata a un gruppo la vedono solo i suoi membri
        (il capo vede sempre tutto).
      </p>

      {/* Nuovo gruppo */}
      <form
        onSubmit={crea}
        className="space-y-3 rounded-xl border border-slate-200 bg-white p-4"
      >
        <div className="grid gap-3 sm:grid-cols-2">
          <label className="block">
            <span className="mb-1 block text-xs font-medium text-slate-500">
              Nome gruppo *
            </span>
            <input
              value={nome}
              onChange={(e) => setNome(e.target.value)}
              placeholder="Es. Team Sviluppo"
              className="input"
            />
          </label>
          <div>
            <span className="mb-1 block text-xs font-medium text-slate-500">
              Membri *
            </span>
            <div className="flex flex-wrap gap-1.5">
              {team.map((p) => {
                const on = membri.includes(p.id);
                return (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => toggleMembro(p.id)}
                    className={cn(
                      "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-medium",
                      on
                        ? "border-slate-900 bg-slate-900 text-white"
                        : "border-slate-200 bg-white text-slate-600",
                    )}
                  >
                    <span
                      className="h-2.5 w-2.5 rounded-full"
                      style={{ backgroundColor: colorePersona(p) }}
                    />
                    {p.nome}
                  </button>
                );
              })}
            </div>
          </div>
        </div>
        <div className="flex justify-end">
          <button
            type="submit"
            className="rounded-lg bg-slate-900 px-4 py-2 text-sm font-medium text-white hover:bg-slate-800"
          >
            Crea gruppo
          </button>
        </div>
      </form>

      {/* Elenco gruppi */}
      {gruppi.length === 0 ? (
        <div className="rounded-xl border border-dashed border-slate-200 px-4 py-8 text-center text-sm text-slate-400">
          Nessun gruppo ancora.
        </div>
      ) : (
        <ul className="space-y-2">
          {gruppi.map((g) => (
            <li
              key={g.id}
              className="rounded-xl border border-slate-200 bg-white p-3"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-sm font-semibold text-slate-800">
                  {g.nome}
                  <span className="ml-2 rounded-full bg-slate-100 px-2 text-xs font-medium text-slate-500">
                    {g.membri.length}
                  </span>
                </span>
                <button
                  type="button"
                  onClick={() => removeGruppo(g.id)}
                  aria-label="Elimina gruppo"
                  className="grid h-8 w-8 place-items-center rounded-lg text-slate-400 hover:bg-red-50 hover:text-red-600"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
              {/* Membri modificabili al volo */}
              <div className="mt-2 flex flex-wrap gap-1.5">
                {team.map((p) => {
                  const on = g.membri.includes(p.id);
                  return (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() =>
                        updateGruppo(g.id, {
                          membri: on
                            ? g.membri.filter((x) => x !== p.id)
                            : [...g.membri, p.id],
                        })
                      }
                      className={cn(
                        "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-medium",
                        on
                          ? "border-slate-900 bg-slate-900 text-white"
                          : "border-slate-200 bg-white text-slate-400",
                      )}
                    >
                      <span
                        className="h-2.5 w-2.5 rounded-full"
                        style={{ backgroundColor: colorePersona(p) }}
                      />
                      {p.nome}
                    </button>
                  );
                })}
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
