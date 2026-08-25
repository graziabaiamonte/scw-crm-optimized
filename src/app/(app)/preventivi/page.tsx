"use client";

// PREVENTIVI — come le altre anagrafiche: prima l'ELENCO di tutti i
// preventivi; si clicca per entrarci dentro e modificarlo, oppure "+ Crea"
// per farne uno nuovo. Gli sconti si gestiscono in Super Admin → Sconti.
import { Suspense, useEffect, useMemo, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { FileText, Plus, ArrowLeft } from "lucide-react";
import { cn } from "@/lib/utils";
import { useRole } from "@/components/role-context";
import { ListaTabella, type Colonna } from "@/components/lista-tabella";
import { PreventivoBuilder } from "@/components/preventivo-builder";
import { colonnaNumero } from "@/components/numero-progressivo";
import { useNumeri } from "@/lib/progressivi-store";
import { useContestoAttivo } from "@/lib/contesto-store";
import { AssegnatiTesto, testoAssegnati } from "@/components/assegnato-a";
import { useTeam } from "@/lib/team-store";
import { useGruppi } from "@/lib/gruppi-store";
import {
  useArchivioPreventivi,
  removeInviato,
  cambiaStatoPreventivo,
  statoPreventivo,
  STATI_PREVENTIVO,
  STATO_PREV_LABELS,
  STATO_PREV_BADGE,
  type PreventivoInviato,
  type StatoPreventivo,
} from "@/lib/archivio-preventivi-store";
import {
  usePreventivo,
  caricaPreventivo,
  resetPreventivo,
  totaliPreventivo,
  validitaOfferta,
} from "@/lib/preventivo-store";
import { archiviaClienteAccettato } from "@/lib/archivio-cliente";

const euro = (n: number) =>
  n.toLocaleString("it-IT", { style: "currency", currency: "EUR" });
const fmt = (q?: string) =>
  q ? new Date(q).toLocaleDateString("it-IT") : "—";

// Totale da pagare: righe al netto dei loro sconti, meno lo sconto finale,
// più l'IVA di ciascuna riga.
const totaleDi = (p: PreventivoInviato) =>
  totaliPreventivo(p.righe, p.scontoPct ?? 0).totale;


// I parametri dell'indirizzo (?apri=…) richiedono il contorno Suspense.
export default function PreventiviPage() {
  return (
    <Suspense fallback={null}>
      <PaginaPreventivi />
    </Suspense>
  );
}

function PaginaPreventivi() {
  const { role } = useRole();
  const vedePrezzi = role !== "operativo"; // il preventivista non vede i prezzi
  const preventivi = useArchivioPreventivi();
  const prev = usePreventivo();
  const team = useTeam();
  const gruppi = useGruppi();
  // Tornando dalla scheda dell'azienda (?apri=…) si riapre il preventivo che
  // si stava preparando, non l'elenco.
  const params = useSearchParams();
  const router = useRouter();
  const [editor, setEditor] = useState(() => !!params.get("apri"));
  // L'esito dell'archivio SharePoint quando dall'elenco si mette
  // «Accettato SÌ» (cartella del cliente creata / riusata).
  const [esitoArchivio, setEsitoArchivio] = useState("");

  // Arrivando dalle RELAZIONI (?apri=<id di un preventivo>) si apre QUEL
  // preventivo; tornando dalla scheda azienda (?apri=bozza) si riprende
  // quello che si stava preparando.
  const daAprire = params.get("apri");
  useEffect(() => {
    if (!daAprire || daAprire === "bozza") return;
    if (prev.idArchivio === daAprire) return; // è già quello aperto
    const p = preventivi.find((x) => x.id === daAprire);
    // l'editor è già aperto: `editor` parte da true quando c'è ?apri
    if (p) caricaPreventivo({ ...p, data: p.destinazione ? p.data : undefined });
  }, [daAprire, preventivi, prev.idArchivio]);

  // Le RELAZIONI di destra seguono il preventivo aperto.
  useContestoAttivo(
    editor && prev.idArchivio
      ? {
          tipo: "preventivo",
          id: prev.idArchivio,
          titolo: prev.cliente || "Preventivo",
          aziendaId: prev.clienteId,
        }
      : null,
  );

  // Chiudendo l'editor si toglie ?apri dall'indirizzo (senza perdere gli
  // altri parametri, es. ?role=…), così un refresh non lo riapre.
  const chiudiEditor = () => {
    setEditor(false);
    if (params.get("apri")) {
      const q = new URLSearchParams(params.toString());
      q.delete("apri");
      router.replace(q.size ? `/preventivi?${q}` : "/preventivi");
    }
  };

  const perNumeri = useMemo(
    () => preventivi.map((p) => ({ id: p.id, createdAt: p.data })),
    [preventivi],
  );
  const numeri = useNumeri("preventivi", perNumeri);
  const apertoInArchivio = preventivi.find((p) => p.id === prev.idArchivio);

  const vaiSopra = () => {
    if (typeof window !== "undefined")
      window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const apri = (p: PreventivoInviato) => {
    // "Inviato il…" si mostra solo se il preventivo è partito davvero: una
    // bozza salvata non ha destinazione.
    caricaPreventivo({
      ...p,
      data: p.destinazione ? p.data : undefined,
    });
    setEditor(true);
    vaiSopra();
  };

  const nuovo = () => {
    resetPreventivo();
    setEditor(true);
    vaiSopra();
  };

  const colonne: Colonna<PreventivoInviato>[] = [
    colonnaNumero<PreventivoInviato>("preventivi", numeri),
    {
      key: "cliente",
      label: "Cliente",
      filtro: (r) => r.cliente,
      render: (r) => (
        <button
          type="button"
          onClick={() => apri(r)}
          title="Apri il preventivo"
          className="text-left font-medium text-blue-700 hover:underline"
        >
          {r.cliente}
        </button>
      ),
    },
    // UNICO campo modificabile dall'elenco (tutto il resto si cambia
    // entrando nel preventivo): a che punto è e se il cliente l'ha accettato.
    {
      key: "stato",
      label: "Accettato",
      larghezza: "w-40",
      filtro: (r) => STATO_PREV_LABELS[statoPreventivo(r)],
      render: (r) => (
        <select
          value={statoPreventivo(r)}
          // "Accettato SÌ" fa partire i progetti per gli operativi: è lo
          // stesso interruttore che c'è dentro al preventivo. E fa nascere
          // la cartella del cliente su SharePoint (archivio Dati Clienti).
          onChange={(e) => {
            const nuovo = e.target.value as StatoPreventivo;
            cambiaStatoPreventivo(r.id, nuovo);
            if (nuovo === "accettato") {
              setEsitoArchivio("📂 Preparo la cartella del cliente su SharePoint…");
              archiviaClienteAccettato(r, numeri[r.id]).then(setEsitoArchivio);
            }
          }}
          aria-label={`Stato del preventivo di ${r.cliente}`}
          title="A che punto è questo preventivo"
          className={cn(
            "w-full rounded-full border-0 px-2 py-1 text-xs font-medium",
            STATO_PREV_BADGE[statoPreventivo(r)],
          )}
        >
          {STATI_PREVENTIVO.map((s) => (
            <option key={s} value={s}>
              {STATO_PREV_LABELS[s]}
            </option>
          ))}
        </select>
      ),
    },
    {
      key: "voci",
      label: "Voci",
      render: (r) => (
        <span className="text-xs text-slate-500">{r.righe.length}</span>
      ),
    },
    ...(vedePrezzi
      ? [
          {
            key: "totale",
            label: "Totale IVA incl.",
            render: (r: PreventivoInviato) => (
              <span className="font-medium text-slate-700">
                {euro(totaleDi(r))}
              </span>
            ),
          } as Colonna<PreventivoInviato>,
        ]
      : []),
    {
      key: "data",
      label: "Del",
      render: (r) => (
        <span className="text-xs text-slate-500">{fmt(r.data)}</span>
      ),
    },
    // VALIDITÀ (regola di casa, 24/08/2026): ogni offerta vale 15 giorni
    // dall'emissione; scaduta e non accettata = rosso, così si vede subito
    // a chi va rifatta o sollecitata l'offerta.
    {
      key: "validita",
      label: "Valida fino al",
      render: (r) => {
        const fine = validitaOfferta(r.data);
        const scaduta =
          fine.getTime() < Date.now() && statoPreventivo(r) !== "accettato";
        return (
          <span
            className={cn(
              "text-xs",
              scaduta ? "font-medium text-red-600" : "text-slate-500",
            )}
            title={scaduta ? "Offerta scaduta (15 giorni passati)" : undefined}
          >
            {fine.toLocaleDateString("it-IT")}
            {scaduta && " · scaduta"}
          </span>
        );
      },
    },
    {
      key: "scadenza",
      label: "Lavori entro",
      render: (r) => (
        <span className="text-xs text-slate-500">{fmt(r.scadenza)}</span>
      ),
    },
    {
      key: "assegnati",
      label: "Assegnato a",
      filtro: (r) => testoAssegnati(r.assegnatiA, team, gruppi),
      render: (r) => <AssegnatiTesto ids={r.assegnatiA} />,
    },
  ];

  // ── EDITOR: il singolo preventivo, con il catalogo per aggiungere voci ──
  if (editor) {
    return (
      <div className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h1 className="flex items-center gap-2 text-2xl font-semibold text-slate-900">
              <FileText className="h-6 w-6" />
              {prev.idArchivio ? "Preventivo" : "Nuovo preventivo"}
              {prev.idArchivio && numeri[prev.idArchivio] && (
                <span className="rounded-md bg-slate-100 px-1.5 py-0.5 font-mono text-xs font-medium text-slate-500">
                  PREV-{String(numeri[prev.idArchivio]).padStart(4, "0")}
                </span>
              )}
              {/* Lo stato si cambia nell'elenco: qui si legge soltanto */}
              {apertoInArchivio && (
                <span
                  className={cn(
                    "rounded-full px-2 py-0.5 text-xs font-medium",
                    STATO_PREV_BADGE[statoPreventivo(apertoInArchivio)],
                  )}
                >
                  {STATO_PREV_LABELS[statoPreventivo(apertoInArchivio)]}
                </span>
              )}
            </h1>
            <p className="text-sm text-slate-500">
              Aggiungi le voci dal catalogo, applica gli sconti e salva.
            </p>
          </div>
          <button
            type="button"
            onClick={chiudiEditor}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-2 text-sm font-medium text-slate-600 hover:bg-slate-50"
          >
            <ArrowLeft className="h-4 w-4" /> Torna all&apos;elenco
          </button>
        </div>

        <PreventivoBuilder />
      </div>
    );
  }

  // ── ELENCO ──────────────────────────────────────────────────────────────
  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-2">
        <div>
          <h1 className="flex items-center gap-2 text-2xl font-semibold text-slate-900">
            <FileText className="h-6 w-6" /> Preventivi
          </h1>
          <p className="text-sm text-slate-500">
            Tutti i preventivi: clicca il cliente per aprirlo e modificarlo. In
            elenco si cambia solo la colonna <strong>Accettato</strong>.
          </p>
        </div>
        <button
          type="button"
          onClick={nuovo}
          className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-2 text-sm font-medium text-white hover:bg-emerald-700"
        >
          <Plus className="h-4 w-4" /> Crea
        </button>
      </div>

      {esitoArchivio && (
        <div className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-700">
          {esitoArchivio}
        </div>
      )}

      <ListaTabella
        righe={preventivi}
        colonne={colonne}
        onApri={apri}
        onElimina={(r) => removeInviato(r.id)}
        vuoto="Nessun preventivo. Tocca Crea per farne uno."
      />
    </div>
  );
}
