"use client";

// PREVENTIVI — come le altre anagrafiche: prima l'ELENCO di tutti i
// preventivi; si clicca per entrarci dentro e modificarlo, oppure "+ Crea"
// per farne uno nuovo. Gli sconti si gestiscono in Super Admin → Sconti.
import { Suspense, useEffect, useMemo, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { FileText, Plus, ArrowLeft, Copy } from "lucide-react";
import { cn } from "@/lib/utils";
import { useRole } from "@/components/role-context";
import { ListaTabella, type Colonna } from "@/components/lista-tabella";
import { PreventivoBuilder } from "@/components/preventivo-builder";
import { colonnaNumero } from "@/components/numero-progressivo";
import { useNumeri } from "@/lib/progressivi-store";
import { useContestoAttivo } from "@/lib/contesto-store";
import { AssegnatiTesto, testoAssegnati } from "@/components/assegnato-a";
import { useTeam, useChiSei } from "@/lib/team-store";
import { useGruppi, livelloDiPersona } from "@/lib/gruppi-store";
import { useLavori } from "@/lib/lavori-store";
import { usePiani } from "@/lib/piani-store";
import { getServizioByCodice } from "@/lib/servizi-store";
import {
  useArchivioPreventivi,
  removeInviato,
  eliminaPreventivoConProgetti,
  cambiaStatoPreventivo,
  ostacoloALasciareAccettato,
  segnaMotivoPerdita,
  ostacoloAdAccettare,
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
  duplicaPreventivo,
  addRiga,
  totaliPreventivo,
  validitaOfferta,
  type Ricorrenza,
} from "@/lib/preventivo-store";
import {
  archiviaClienteAccettato,
  type EsitoArchivio as EsitoArchivioTipo,
} from "@/lib/archivio-cliente";
import { EsitoArchivio } from "@/components/esito-archivio";
import { MOTIVI_PERSO } from "@/lib/contatti-store";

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
  const [esitoArchivio, setEsitoArchivio] = useState<EsitoArchivioTipo | null>(null);
  // IL RIFIUTO SI VEDE NELLA RIGA (10/09/2026): «Accettato SÌ» senza la
  // scadenza esecuzione lavori viene respinto, ma l'avviso finiva in un
  // riquadro grigio in cima alla pagina, fuori vista — a Simone la tendina
  // «tornava indietro» e basta. Ora il perché sta sotto la tendina.
  const [rifiutoRiga, setRifiutoRiga] = useState<{ id: string; testo: string } | null>(null);
  // ── ELIMINAZIONE DI UN PREVENTIVO ACCETTATO (27/08/2026) ───────────────
  // Riservata all'amministrazione, con AVVISO in pagina che spiega le
  // conseguenze (mai window.confirm): cadono anche i progetti nati dal
  // preventivo, con le loro task calendarizzate e i piani mensili dei giri.
  // Amministrazione = ruolo admin sulla SCHEDA della persona, oppure
  // livello admin di uno dei suoi gruppi (vale per la Proprietà).
  const chiSei = useChiSei();
  const eAdmin =
    !!chiSei &&
    (chiSei.ruolo === "admin" ||
      livelloDiPersona(gruppi, chiSei.id) === "admin");
  const lavori = useLavori();
  const piani = usePiani();
  const [daEliminare, setDaEliminare] = useState<PreventivoInviato | null>(
    null,
  );
  const [avviso, setAvviso] = useState("");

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

  // RITORNO DA PRODOTTI (27/08/2026): ?aggiungi=<codice> è il prodotto
  // appena creato in anagrafica per QUESTO preventivo — entra da solo
  // nella bozza, già collegato al catalogo, e il parametro si toglie
  // dall'indirizzo (la guardia evita il doppio inserimento).
  const daAggiungere = params.get("aggiungi");
  const aggiunto = useRef<string | null>(null);
  useEffect(() => {
    if (!daAggiungere || aggiunto.current === daAggiungere) return;
    const s = getServizioByCodice(daAggiungere);
    if (!s) return; // catalogo non ancora caricato: si riprova al giro dopo
    aggiunto.current = daAggiungere;
    addRiga({
      codice: s.codice,
      nome: s.nome,
      ricorrenza: (s.ricorrenza as Ricorrenza) || "una_tantum",
      prezzoNetto: s.prezzoNetto ?? null,
      descrizione: s.descrizione,
    });
    const q = new URLSearchParams(params.toString());
    q.delete("aggiungi");
    router.replace(q.size ? `/preventivi?${q}` : "/preventivi");
  }, [daAggiungere, params, router]);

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

  // DUPLICA (27/08/2026): stesse voci, cliente nuovo — per fare prima
  // quando serve un preventivo simile. Nasce come "Nuovo preventivo";
  // l'originale non si tocca (gli sconti non viaggiano con la copia).
  const duplica = (p: PreventivoInviato) => {
    duplicaPreventivo(p);
    setEditor(true);
    vaiSopra();
  };

  const conta = (n: number, uno: string, tanti: string) =>
    `${n} ${n === 1 ? uno : tanti}`;

  // La X dell'elenco: un preventivo ACCETTATO lo elimina solo
  // l'amministrazione, e solo dopo l'avviso di conferma qui sotto.
  const chiediElimina = (r: PreventivoInviato) => {
    if (statoPreventivo(r) !== "accettato") {
      removeInviato(r.id);
      return;
    }
    if (!eAdmin) {
      setDaEliminare(null);
      setAvviso(
        `Il preventivo di ${r.cliente} è ACCETTATO: può eliminarlo solo l'amministrazione (con lui cadrebbero anche i progetti e le task in calendario).`,
      );
      return;
    }
    setAvviso("");
    setDaEliminare(r);
  };

  const confermaElimina = () => {
    if (!daEliminare) return;
    const esito = eliminaPreventivoConProgetti(daEliminare.id);
    setAvviso(
      `Eliminato il preventivo di ${daEliminare.cliente}, con ${conta(esito.progetti, "progetto", "progetti")} e le task calendarizzate` +
        (esito.piani > 0
          ? ` + ${conta(esito.piani, "piano mensile", "piani mensili")}`
          : "") +
        ". I file su SharePoint non sono stati toccati.",
    );
    setDaEliminare(null);
  };

  // Cosa cadrebbe con il preventivo in attesa di conferma (per l'avviso).
  const progettiDelDaEliminare = daEliminare
    ? lavori.filter((l) => l.preventivoId === daEliminare.id)
    : [];
  const idProgDaEliminare = new Set(progettiDelDaEliminare.map((l) => l.id));
  const pianiDelDaEliminare = daEliminare
    ? piani.filter((p) => idProgDaEliminare.has(p.lavoroId)).length
    : 0;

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
        <div>
        <select
          value={statoPreventivo(r)}
          // "Accettato SÌ" fa partire i progetti per gli operativi: è lo
          // stesso interruttore che c'è dentro al preventivo. E fa nascere
          // la cartella del cliente su SharePoint (archivio Dati Clienti).
          onChange={(e) => {
            const nuovo = e.target.value as StatoPreventivo;
            // stesso controllo della tendina dentro al preventivo: senza la
            // data di consegna non si accetta
            const ostacolo =
              nuovo === "accettato" ? ostacoloAdAccettare(r) : "";
            // già accettato e ci si lavora: non torna indietro (20/10/2026)
            const fermo = nuovo !== "accettato" ? ostacoloALasciareAccettato(r) : "";
            if (fermo) {
              setRifiutoRiga({ id: r.id, testo: fermo });
              return;
            }
            if (ostacolo) {
              setEsitoArchivio({ testo: `⚠️ ${ostacolo} Aprilo e scrivila.` });
              setRifiutoRiga({
                id: r.id,
                testo:
                  "Non si può accettare: manca la «Scadenza esecuzione lavori». Apri il preventivo e scrivila.",
              });
              return;
            }
            setRifiutoRiga(null);
            cambiaStatoPreventivo(r.id, nuovo);
            if (nuovo === "accettato") {
              setEsitoArchivio({ testo: "📂 Preparo la cartella del cliente su SharePoint…" });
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
        {rifiutoRiga?.id === r.id && (
          <p className="mt-1 whitespace-normal text-[11px] font-medium leading-tight text-red-700">
            {rifiutoRiga.testo}
          </p>
        )}
        </div>
      ),
    },
    // IL MOTIVO DELLA PERDITA (09/09/2026): compare solo se «Accettato NO».
    // Una tendina sola, dalle stesse voci dei lead persi; scrive anche
    // sull'azienda e chiude l'opportunità dei contatti a freddo.
    {
      key: "motivo",
      label: "Perché no",
      larghezza: "w-36",
      filtro: (r) => r.motivoPerdita ?? "",
      render: (r) =>
        statoPreventivo(r) === "non_accettato" ? (
          <select
            value={r.motivoPerdita ?? ""}
            onChange={(e) => segnaMotivoPerdita(r.id, e.target.value)}
            aria-label={`Perché il preventivo di ${r.cliente} non è stato accettato`}
            title="Perché non è stato accettato"
            className={cn(
              "w-full rounded-full border-0 px-2 py-1 text-xs font-medium",
              r.motivoPerdita
                ? "bg-slate-100 text-slate-700"
                : "bg-red-50 text-red-700 ring-1 ring-red-200",
            )}
          >
            <option value="">— perché? —</option>
            {MOTIVI_PERSO.map((m) => (
              <option key={m} value={m}>
                {m}
              </option>
            ))}
          </select>
        ) : (
          <span className="text-slate-300">—</span>
        ),
    },
    {
      key: "voci",
      label: "Voci",
      ordina: (r) => r.righe.length,
      render: (r) => (
        <span className="text-xs text-slate-500">{r.righe.length}</span>
      ),
    },
    ...(vedePrezzi
      ? [
          {
            key: "totale",
            label: "Totale IVA incl.",
            ordina: (r: PreventivoInviato) => totaleDi(r),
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
      ordina: (r) => (r.data ? new Date(r.data) : null),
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
      ordina: (r) => validitaOfferta(r.data),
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
      // i preventivi senza scadenza (la pastiglia «manca») finiscono in fondo
      ordina: (r) => (r.scadenza ? new Date(r.scadenza) : null),
      // SI CAPISCE DALLA LISTA (10/09/2026): senza questa data il preventivo
      // non si può accettare, quindi la mancanza si vede prima di provarci
      render: (r) =>
        r.scadenza ? (
          <span className="text-xs text-slate-500">{fmt(r.scadenza)}</span>
        ) : statoPreventivo(r) === "accettato" ||
          statoPreventivo(r) === "non_accettato" ? (
          <span className="text-xs text-slate-400">—</span>
        ) : (
          <span
            title="Senza la scadenza esecuzione lavori non si può mettere «Accettato SÌ»: aprilo e scrivila"
            className="inline-block rounded-full bg-amber-50 px-2 py-0.5 text-[11px] font-medium text-amber-700 ring-1 ring-amber-200"
          >
            manca
          </span>
        ),
    },
    {
      key: "assegnati",
      label: "Notifica a",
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
          <div className="flex items-center gap-2">
            {apertoInArchivio && (
              <button
                type="button"
                onClick={() => duplica(apertoInArchivio)}
                title="Stesse voci, cliente nuovo: nasce un preventivo nuovo, questo non si tocca"
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-2 text-sm font-medium text-slate-600 hover:bg-slate-50"
              >
                <Copy className="h-4 w-4" /> Duplica
              </button>
            )}
            <button
              type="button"
              onClick={chiudiEditor}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-2 text-sm font-medium text-slate-600 hover:bg-slate-50"
            >
              <ArrowLeft className="h-4 w-4" /> Torna all&apos;elenco
            </button>
          </div>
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
            elenco si cambia solo la colonna <strong>Accettato</strong>;
            l&apos;icona <Copy className="inline h-3 w-3" /> duplica il
            preventivo (stesse voci, cliente nuovo).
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
          <EsitoArchivio esito={esitoArchivio} onEsito={setEsitoArchivio} />
        </div>
      )}

      {/* Esiti e blocchi dell'eliminazione (per i non-admin sui preventivi
          accettati, e il resoconto dopo un'eliminazione confermata). */}
      {avviso && (
        <div className="flex items-start justify-between gap-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-800">
          <span>{avviso}</span>
          <button
            type="button"
            onClick={() => setAvviso("")}
            aria-label="Chiudi l'avviso"
            className="font-medium text-amber-600 hover:text-amber-800"
          >
            ✕
          </button>
        </div>
      )}

      {/* L'AVVISO DI CONFERMA (in pagina, mai window.confirm): l'admin vede
          PRIMA cosa comporta eliminare un preventivo accettato. */}
      {daEliminare && (
        <div className="space-y-2 rounded-lg border border-red-200 bg-red-50 px-3 py-3 text-sm text-red-800">
          <p className="font-semibold">
            ⚠️ Eliminare il preventivo ACCETTATO di {daEliminare.cliente}?
          </p>
          <p>
            Con lui il CRM elimina per sempre anche tutto ciò che ne è nato:{" "}
            <strong>
              {conta(progettiDelDaEliminare.length, "progetto", "progetti")}
            </strong>{" "}
            con tutte le task calendarizzate (spariscono da sveglia e
            calendario)
            {pianiDelDaEliminare > 0 && (
              <>
                {" "}
                e{" "}
                <strong>
                  {conta(pianiDelDaEliminare, "piano mensile", "piani mensili")}
                </strong>{" "}
                coi loro contenuti
              </>
            )}
            . I file su SharePoint (cartella del cliente, contratti) restano
            dove sono e il contatto resta cliente. Non si può annullare.
          </p>
          <div className="flex items-center gap-2 pt-1">
            <button
              type="button"
              onClick={confermaElimina}
              className="rounded-lg bg-red-600 px-3 py-1.5 text-sm font-medium text-white hover:bg-red-700"
            >
              Sì, elimina tutto
            </button>
            <button
              type="button"
              onClick={() => setDaEliminare(null)}
              className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-sm font-medium text-slate-600 hover:bg-slate-50"
            >
              Annulla
            </button>
          </div>
        </div>
      )}

      <ListaTabella
        righe={preventivi}
        colonne={colonne}
        onApri={apri}
        azioni={(r) => (
          <button
            type="button"
            onClick={() => duplica(r)}
            aria-label="Duplica"
            title="Duplica: stesse voci, cliente nuovo"
            className="grid h-6 w-6 place-items-center rounded text-slate-400 hover:bg-blue-50 hover:text-blue-600"
          >
            <Copy className="h-3.5 w-3.5" />
          </button>
        )}
        onElimina={chiediElimina}
        vuoto="Nessun preventivo. Tocca Crea per farne uno."
      />
    </div>
  );
}
