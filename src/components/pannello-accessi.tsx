"use client";

// PANNELLO ACCESSI (Super Admin) — è QUI che si accettano gli utenti.
// Legge e scrive su SUPABASE, non nel browser: è il primo pezzo del CRM
// che lavora sui dati veri del database.
//
// IL GRUPPO COMANDA (regola dell'utente, 18/08): niente doppia tendina
// ruolo+gruppo. Si sceglie il GRUPPO — che porta con sé i permessi e il
// tipo di accesso — e le SPECIALIZZAZIONI, che decidono quali lavori
// arrivano. Il "ruolo" lo scrive il gruppo, non l'admin.
import { useCallback, useEffect, useState } from "react";
import { ShieldCheck, UserCheck, UserX, RefreshCw } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { useProfiloVero } from "@/lib/accesso-store";
import { ROLE_LABELS, type Role } from "@/lib/roles";
import { cn } from "@/lib/utils";

type Account = {
  id: string;
  nome: string;
  email: string | null;
  ruolo: Role;
  stato: "in_attesa" | "attivo" | "sospeso";
  auth_id: string | null;
  creato_at: string;
};

type GruppoDb = { id: string; nome: string; livello: Role | null };
type SpecDb = { id: string; nome: string };

const BADGE: Record<Account["stato"], string> = {
  in_attesa: "bg-amber-100 text-amber-800",
  attivo: "bg-emerald-100 text-emerald-700",
  sospeso: "bg-red-100 text-red-700",
};
const STATO_LABEL: Record<Account["stato"], string> = {
  in_attesa: "In attesa",
  attivo: "Attivo",
  sospeso: "Sospeso",
};

export function PannelloAccessi() {
  const profilo = useProfiloVero();
  const [account, setAccount] = useState<Account[]>([]);
  const [gruppi, setGruppi] = useState<GruppoDb[]>([]);
  const [spec, setSpec] = useState<SpecDb[]>([]);
  const [membri, setMembri] = useState<Record<string, string>>({}); // utente → gruppo
  const [specDi, setSpecDi] = useState<Record<string, string[]>>({}); // utente → spec[]
  const [caricamento, setCaricamento] = useState(true);
  const [errore, setErrore] = useState<string | null>(null);
  // le scelte fatte prima di premere Approva: gruppo e specializzazioni
  const [scelte, setScelte] = useState<
    Record<string, { gruppo?: string; spec?: string[] }>
  >({});

  // legge e basta: gli stati "sto caricando" li mette chi la chiama
  // (all'avvio `caricamento` parte già a true)
  const carica = useCallback(async () => {
    const supabase = createClient();
    const [u, g, s, m, us] = await Promise.all([
      supabase
        .from("utenti")
        .select("id,nome,email,ruolo,stato,auth_id,creato_at")
        .order("creato_at"),
      supabase.from("gruppi").select("id,nome,livello").is("padre_id", null),
      supabase.from("specializzazioni").select("id,nome"),
      supabase.from("gruppo_membri").select("gruppo_id,utente_id"),
      supabase
        .from("utente_specializzazioni")
        .select("utente_id,specializzazione_id"),
    ]);
    const primoErrore =
      u.error ?? g.error ?? s.error ?? m.error ?? us.error ?? null;
    if (primoErrore) {
      setErrore(
        "Non riesco a leggere gli account dal database: " + primoErrore.message,
      );
      setCaricamento(false);
      return;
    }
    setAccount((u.data ?? []) as Account[]);
    setGruppi((g.data ?? []) as GruppoDb[]);
    setSpec((s.data ?? []) as SpecDb[]);
    const mappa: Record<string, string> = {};
    for (const r of m.data ?? []) mappa[r.utente_id] = r.gruppo_id;
    setMembri(mappa);
    const sd: Record<string, string[]> = {};
    for (const r of us.data ?? [])
      (sd[r.utente_id] ??= []).push(r.specializzazione_id);
    setSpecDi(sd);
    setCaricamento(false);
  }, []);

  useEffect(() => {
    // fuori dal giro sincrono del disegno: prima la pagina, poi i dati
    const t = setTimeout(carica, 0);
    return () => clearTimeout(t);
  }, [carica]);

  const approva = async (a: Account) => {
    const s = scelte[a.id] ?? {};
    const gruppo = s.gruppo ?? membri[a.id];
    if (!gruppo) {
      setErrore(`Scegli il gruppo per ${a.nome}: è il gruppo che dà i permessi.`);
      return;
    }
    const scelteSpec = s.spec ?? specDi[a.id] ?? [];
    // il tipo di accesso lo dice IL GRUPPO
    const ruolo = gruppi.find((g) => g.id === gruppo)?.livello ?? "operativo";
    const supabase = createClient();
    const agg = await supabase
      .from("utenti")
      .update({ ruolo, stato: "attivo" })
      .eq("id", a.id);
    if (agg.error) {
      setErrore("Approvazione non riuscita: " + agg.error.message);
      return;
    }
    // un gruppo principale solo: via l'eventuale vecchio, dentro il nuovo
    await supabase.from("gruppo_membri").delete().eq("utente_id", a.id);
    const insG = await supabase
      .from("gruppo_membri")
      .insert({ gruppo_id: gruppo, utente_id: a.id });
    if (insG.error) setErrore("Gruppo non assegnato: " + insG.error.message);
    // le specializzazioni scelte sostituiscono quelle vecchie
    await supabase
      .from("utente_specializzazioni")
      .delete()
      .eq("utente_id", a.id);
    if (scelteSpec.length > 0) {
      const insS = await supabase.from("utente_specializzazioni").insert(
        scelteSpec.map((x) => ({
          utente_id: a.id,
          specializzazione_id: x,
        })),
      );
      if (insS.error)
        setErrore("Specializzazioni non salvate: " + insS.error.message);
    }
    carica();
  };

  const cambiaStato = async (a: Account, stato: Account["stato"]) => {
    const supabase = createClient();
    const agg = await supabase.from("utenti").update({ stato }).eq("id", a.id);
    if (agg.error) setErrore("Non riuscito: " + agg.error.message);
    else carica();
  };

  // Senza login vero il pannello non può fare niente: lo dice in chiaro.
  if (!profilo)
    return (
      <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
        <p className="font-medium">Serve il login vero.</p>
        <p className="mt-1 text-xs">
          Questo pannello lavora sugli account del database: entra da{" "}
          <a href="/login" className="underline">
            /login
          </a>{" "}
          con un account amministratore e ricarica.
        </p>
      </div>
    );

  const inAttesa = account.filter((a) => a.stato === "in_attesa");
  const altri = account.filter((a) => a.stato !== "in_attesa");
  const nomeGruppo = (id?: string) =>
    gruppi.find((g) => g.id === id)?.nome ?? null;
  const nomeSpec = (id: string) => spec.find((x) => x.id === id)?.nome ?? id;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="flex items-center gap-2 text-sm text-slate-600">
          <ShieldCheck className="h-4 w-4" />
          Chi si registra compare qui. Il GRUPPO dà i permessi (cosa vede nel
          CRM); le SPECIALIZZAZIONI decidono quali lavori gli arrivano.
        </p>
        <button
          type="button"
          onClick={() => {
            setCaricamento(true);
            setErrore(null);
            carica();
          }}
          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-50"
        >
          <RefreshCw
            className={cn("h-3.5 w-3.5", caricamento && "animate-spin")}
          />
          Aggiorna
        </button>
      </div>

      {errore && (
        <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">
          {errore}
        </p>
      )}

      {/* ── IN ATTESA: la coda da approvare ── */}
      <div className="rounded-xl border border-amber-200 bg-white">
        <div className="border-b border-amber-100 bg-amber-50 px-4 py-2 text-sm font-semibold text-amber-900">
          In attesa di approvazione ({inAttesa.length})
        </div>
        {inAttesa.length === 0 && (
          <p className="px-4 py-4 text-sm text-slate-400">
            Nessuno in coda: quando qualcuno si registra, lo trovi qui.
          </p>
        )}
        {inAttesa.map((a) => {
          const gruppoScelto = scelte[a.id]?.gruppo ?? membri[a.id] ?? "";
          const specScelte = scelte[a.id]?.spec ?? specDi[a.id] ?? [];
          const livello = gruppi.find((g) => g.id === gruppoScelto)?.livello;
          return (
            <div
              key={a.id}
              className="space-y-2 border-b border-slate-100 px-4 py-3 last:border-0"
            >
              <div className="flex flex-wrap items-center gap-2">
                <div className="min-w-40 flex-1">
                  <span className="block text-sm font-medium text-slate-800">
                    {a.nome}
                  </span>
                  <span className="block text-xs text-slate-500">
                    {a.email}
                  </span>
                </div>
                {/* IL GRUPPO: l'unica scelta che dà l'accesso */}
                <select
                  value={gruppoScelto}
                  onChange={(e) =>
                    setScelte((s) => ({
                      ...s,
                      [a.id]: { ...s[a.id], gruppo: e.target.value },
                    }))
                  }
                  aria-label="Gruppo"
                  className="rounded-lg border border-slate-200 px-2 py-1.5 text-xs"
                >
                  <option value="">— scegli il gruppo —</option>
                  {gruppi.map((g) => (
                    <option key={g.id} value={g.id}>
                      {g.nome}
                    </option>
                  ))}
                </select>
                {livello && (
                  <span className="text-[10px] text-slate-400">
                    accesso: {ROLE_LABELS[livello]}
                  </span>
                )}
                <button
                  type="button"
                  onClick={() => approva(a)}
                  disabled={!gruppoScelto}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-emerald-700 disabled:opacity-40"
                >
                  <UserCheck className="h-3.5 w-3.5" /> Approva
                </button>
                <button
                  type="button"
                  onClick={() => cambiaStato(a, "sospeso")}
                  title="Non far entrare questo account"
                  className="inline-flex items-center gap-1.5 rounded-lg border border-red-200 px-3 py-1.5 text-xs font-medium text-red-600 hover:bg-red-50"
                >
                  <UserX className="h-3.5 w-3.5" /> Rifiuta
                </button>
              </div>
              {/* LE SPECIALIZZAZIONI: quali lavori gli arrivano */}
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1 pl-1">
                <span className="text-[10px] font-medium uppercase tracking-wide text-slate-400">
                  Specializzazioni
                </span>
                {spec.map((x) => (
                  <label
                    key={x.id}
                    className="inline-flex cursor-pointer items-center gap-1 text-xs text-slate-600"
                  >
                    <input
                      type="checkbox"
                      checked={specScelte.includes(x.id)}
                      onChange={(e) =>
                        setScelte((s) => {
                          const attuali =
                            s[a.id]?.spec ?? specDi[a.id] ?? [];
                          return {
                            ...s,
                            [a.id]: {
                              ...s[a.id],
                              spec: e.target.checked
                                ? [...attuali, x.id]
                                : attuali.filter((y) => y !== x.id),
                            },
                          };
                        })
                      }
                      className="h-3.5 w-3.5 rounded border-slate-300"
                    />
                    {x.nome}
                  </label>
                ))}
              </div>
            </div>
          );
        })}
      </div>

      {/* ── TUTTI GLI ACCOUNT ── */}
      <div className="rounded-xl border border-slate-200 bg-white">
        <div className="border-b border-slate-100 px-4 py-2 text-sm font-semibold text-slate-700">
          Tutti gli account ({altri.length})
        </div>
        {altri.map((a) => (
          <div
            key={a.id}
            className="flex flex-wrap items-center gap-2 border-b border-slate-100 px-4 py-2.5 last:border-0"
          >
            <div className="min-w-40 flex-1">
              <span className="block text-sm font-medium text-slate-800">
                {a.nome}
                {a.id === profilo.id && (
                  <span className="ml-1.5 text-[10px] text-slate-400">
                    (tu)
                  </span>
                )}
              </span>
              {/* LA MAIL SI SCRIVE QUI (va nel database): quando la persona
                  si registra con questa mail, l'aggancio avviene da solo.
                  La password NON si prepara: la sceglie lei registrandosi. */}
              {a.auth_id ? (
                <span className="block text-xs text-slate-500">{a.email}</span>
              ) : (
                <input
                  defaultValue={a.email ?? ""}
                  placeholder="mail per preparare l'accesso"
                  onBlur={async (e) => {
                    const mail = e.target.value.trim() || null;
                    if (mail === (a.email ?? null)) return;
                    const agg = await createClient()
                      .from("utenti")
                      .update({ email: mail })
                      .eq("id", a.id);
                    if (agg.error)
                      setErrore("Mail non salvata: " + agg.error.message);
                    else carica();
                  }}
                  className="mt-0.5 w-56 rounded border border-slate-200 px-1.5 py-0.5 text-xs text-slate-600"
                />
              )}
            </div>
            <span className="text-xs text-slate-500">
              {nomeGruppo(membri[a.id]) ?? "senza gruppo"}
              {(specDi[a.id]?.length ?? 0) > 0 &&
                ` · ${specDi[a.id].map(nomeSpec).join(", ")}`}
            </span>
            <span
              className={cn(
                "rounded-full px-2 py-0.5 text-[10px] font-medium",
                BADGE[a.stato],
              )}
            >
              {STATO_LABEL[a.stato]}
            </span>
            <span
              className={cn(
                "rounded-full px-2 py-0.5 text-[10px]",
                a.auth_id
                  ? "bg-blue-50 text-blue-700"
                  : "bg-slate-100 text-slate-400",
              )}
              title={
                a.auth_id
                  ? "Si è già registrato: può fare il login"
                  : "Non si è ancora registrato"
              }
            >
              {a.auth_id ? "login collegato" : "mai registrato"}
            </span>
            {/* la password non si scrive mai a mano: si manda la mail di
                reset e la persona se la sceglie (vale anche come "password
                dimenticata") */}
            {a.email && a.auth_id && (
              <button
                type="button"
                onClick={async () => {
                  const { error } = await createClient().auth.resetPasswordForEmail(
                    a.email!,
                    { redirectTo: `${window.location.origin}/reimposta-password` },
                  );
                  setErrore(
                    error
                      ? "Mail di reset non partita: " + error.message
                      : null,
                  );
                  if (!error)
                    window.alert(`Mail di reset mandata a ${a.email}.`);
                }}
                className="rounded-lg border border-slate-200 px-2.5 py-1 text-[11px] font-medium text-slate-600 hover:bg-slate-50"
              >
                Reset password
              </button>
            )}
            {a.stato === "attivo" && a.id !== profilo.id && (
              <button
                type="button"
                onClick={() => cambiaStato(a, "sospeso")}
                className="rounded-lg border border-red-200 px-2.5 py-1 text-[11px] font-medium text-red-600 hover:bg-red-50"
              >
                Sospendi
              </button>
            )}
            {a.stato === "sospeso" && (
              <button
                type="button"
                onClick={() => cambiaStato(a, "attivo")}
                className="rounded-lg border border-emerald-200 px-2.5 py-1 text-[11px] font-medium text-emerald-700 hover:bg-emerald-50"
              >
                Riattiva
              </button>
            )}
          </div>
        ))}
      </div>

      <p className="text-xs text-slate-400">
        Suggerimento: scrivendo la mail giusta sulla scheda di una persona
        PRIMA che si registri, l&apos;aggancio avviene da solo e non passa
        dalla coda.
      </p>
    </div>
  );
}
