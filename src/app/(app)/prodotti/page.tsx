"use client";

// PRODOTTI/SERVIZI — anagrafica gestibile: prezzi (gated), sotto-task
// template per gli operativi e Tempo di realizzo con la formula del capo.
import { Suspense, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Package, Plus, X, Clock, ArrowLeft, Check } from "lucide-react";
import { useRole } from "@/components/role-context";
import { ListaTabella, type Colonna } from "@/components/lista-tabella";
import {
  useServizi,
  updateServizio,
  addServizio,
  removeServizio,
  ritiraServizio,
  rimettiInCatalogo,
  oreStimate,
  tipoContrattoDi,
  TIPO_CONTRATTO_LABELS,
  ricorrenteMensileDi,
  sezioniDi,
  eCampagna,
  PIATTAFORME_CAMPAGNA,
  type SezioneServizio,
  COSTO_ORARIO,
  MARGINE,
  type Servizio,
} from "@/lib/servizi-store";
import { cn } from "@/lib/utils";
import {
  AssegnatoA,
  AssegnatiTesto,
  useNotificaModifiche,
  testoAssegnati,
  useAssegnatoIniziale,
  avvisaAssegnati,
  avvisaCambioAssegnati,
} from "@/components/assegnato-a";
import { colonnaNumero, BadgeNumero } from "@/components/numero-progressivo";
import { BottoneSalva } from "@/components/bottone-salva";
import { EditorSezioni } from "@/components/sezioni-servizio";
import {
  chiaveMese,
  piuMesi,
  etichettaMese,
  fineDelMese,
} from "@/lib/lavori-store";
import { useNumeri, numeroDi } from "@/lib/progressivi-store";
import { useArchivioPreventivi } from "@/lib/archivio-preventivi-store";
import { useLavori } from "@/lib/lavori-store";
import { useContestoAttivo } from "@/lib/contesto-store";
import { useChiSei, useTeam } from "@/lib/team-store";
import { useGruppi, gruppiPrincipali } from "@/lib/gruppi-store";
import { useSpecializzazioni } from "@/lib/specializzazioni-store";
import { RICORRENZE, RIC_LABELS, type Ricorrenza } from "@/lib/preventivo-store";

const euro = (n: number) =>
  n.toLocaleString("it-IT", { style: "currency", currency: "EUR" });

// Il Pagamento del servizio, ripulito: nel catalogo arriva come testo
// ("mensile", "una_tantum"), qui serve una delle voci della tendina.
const pagamentoDi = (s: Servizio): Ricorrenza => {
  const v = (s.ricorrenza ?? "").trim().toLowerCase().replace(/\s+/g, "_");
  return (RICORRENZE as string[]).includes(v)
    ? (v as Ricorrenza)
    : "una_tantum";
};

// I parametri dell'indirizzo (?apri=…) richiedono il contorno Suspense.
export default function ProdottiPage() {
  return (
    <Suspense fallback={null}>
      <PaginaProdotti />
    </Suspense>
  );
}

function PaginaProdotti() {
  const { role } = useRole();
  const servizi = useServizi();
  const team = useTeam();
  const gruppi = useGruppi();
  const params = useSearchParams();
  const vedePrezzi = role !== "operativo"; // regola prezzi nascosti
  const isAdmin = role === "admin";
  // Arrivando da una notifica (?apri=<codice>) la scheda si apre già aperta.
  const [apertoId, setApertoId] = useState<string | null>(
    () => params.get("apri"),
  );
  const aperto = servizi.find((s) => s.id === apertoId) ?? null;
  const setAperto = (s: Servizio | null) => setApertoId(s?.id ?? null);
  // ── IL GIRO DAL PREVENTIVO (27/08/2026) ────────────────────────────────
  // Dal preventivo si arriva qui con ?nuovo=1&ritorno=…: il modulo «Crea»
  // si apre da solo e, salvato il prodotto, si torna al preventivo con
  // ?aggiungi=<codice> — la voce entra nel preventivo già collegata.
  // Così la scheda nasce COMPLETA in anagrafica (ore, gruppo, sezioni:
  // servono ai progetti calendarizzati), niente voci-buco fuori listino.
  const router = useRouter();
  const ritornoParam = params.get("ritorno");
  // solo percorsi interni: un indirizzo esterno nel parametro non ci porta via
  const ritorno =
    ritornoParam && ritornoParam.startsWith("/") ? ritornoParam : null;
  const [creaAperto, setCreaAperto] = useState(() => !!params.get("nuovo"));
  // ⚠️ CREATO NON VUOL DIRE PRONTO (01/09/2026). Prima, creando dal
  // preventivo si tornava indietro SUBITO: la scheda con le sezioni non la
  // vedeva nessuno, e il prodotto arrivava ai progetti senza nemmeno uno
  // step — nella Sveglia compariva un lavoro vuoto, senza niente da fare.
  // Ora il modulo rapido apre la SCHEDA del prodotto appena nato, e al
  // preventivo si torna dopo il salvataggio (che pretende uno step).
  const dopoCrea = (creato?: Servizio) => {
    setCreaAperto(false);
    if (creato) setApertoId(creato.id);
  };
  const dopoSalvataggio = (salvato: Servizio) => {
    if (ritorno)
      router.push(`${ritorno}&aggiungi=${encodeURIComponent(salvato.codice)}`);
  };
  const numeri = useNumeri("servizi", servizi);
  // ── ELIMINARE O RITIRARE (10/09/2026, richiesta dell'utente) ──────────
  // Prima la «x» cancellava subito, senza guardare se il prodotto era in
  // uso. Ora si conta dove compare (preventivi in archivio e progetti) e si
  // apre un riquadro: se non è usato si elimina con conferma; se è usato si
  // può RITIRARE dal catalogo (sparisce dall'elenco e dalla ricerca del
  // preventivo, ma resta in vita per tutti i collegamenti) oppure andare
  // prima a toglierlo dai preventivi. I ritirati si rivedono con
  // l'interruttore qui sotto e si possono rimettere in catalogo.
  const preventiviArchivio = useArchivioPreventivi();
  const lavori = useLavori();
  const [mostraRitirati, setMostraRitirati] = useState(false);
  const [daEliminare, setDaEliminare] = useState<Servizio | null>(null);
  const [esitoElimina, setEsitoElimina] = useState("");
  const usoDi = (s: Servizio) => ({
    preventivi: preventiviArchivio.filter((p) =>
      p.righe.some((r) => r.codice === s.codice),
    ),
    progetti: lavori.filter((l) => l.servizioCodice === s.codice),
  });
  const righeElenco = mostraRitirati
    ? servizi
    : servizi.filter((s) => !s.ritirato);
  const quantiRitirati = servizi.filter((s) => s.ritirato).length;
  // Le RELAZIONI di destra seguono il servizio aperto (per ora: documenti).
  useContestoAttivo(
    aperto ? { tipo: "servizio", id: aperto.id, titolo: aperto.nome } : null,
  );

  const colonne: Colonna<Servizio>[] = [
    colonnaNumero<Servizio>("servizi", numeri, "Codice CRM"),
    {
      key: "codice",
      label: "Codice listino",
      filtro: (r) => r.codice,
      render: (r) => (
        <span className="font-mono text-xs text-slate-500">{r.codice}</span>
      ),
    },
    {
      key: "nome",
      label: "Nome Servizio",
      filtro: (r) => r.nome,
      render: (r) => (
        <button
          type="button"
          onClick={() => setAperto(r)}
          className={cn(
            "text-left font-medium hover:underline",
            r.ritirato ? "text-slate-400 line-through" : "text-blue-700",
          )}
        >
          {r.nome}
        </button>
      ),
    },
    {
      key: "categoria",
      label: "Categoria",
      filtro: (r) => r.categoria ?? "",
      render: (r) => r.categoria ?? <span className="text-slate-300">—</span>,
    },
    // Prima quanto costa a noi, poi a quanto lo vendiamo.
    ...(vedePrezzi
      ? [
          {
            key: "acquisto",
            label: "Prezzo Acquisto",
            filtro: (r: Servizio) =>
              r.prezzoAcquisto != null ? String(r.prezzoAcquisto) : "",
            render: (r: Servizio) =>
              r.prezzoAcquisto != null ? (
                <span className="text-slate-600">{euro(r.prezzoAcquisto)}</span>
              ) : (
                <span className="text-slate-300">—</span>
              ),
          } satisfies Colonna<Servizio>,
          {
            key: "prezzo",
            label: "Prezzo Vendita",
            filtro: (r: Servizio) =>
              r.prezzoNetto != null ? String(r.prezzoNetto) : "",
            render: (r: Servizio) =>
              r.prezzoNetto != null ? (
                euro(r.prezzoNetto)
              ) : (
                <span className="text-amber-600">da definire</span>
              ),
          } satisfies Colonna<Servizio>,
        ]
      : []),
    {
      key: "ore",
      label: "Tempo stimato",
      render: (r) => {
        const ore = oreStimate(r);
        return ore != null ? (
          <span className="inline-flex items-center gap-1 text-slate-700">
            <Clock className="h-3.5 w-3.5 text-slate-400" />
            {ore} h{r.tempoOverride != null && (
              <span className="text-[10px] text-blue-600">(manuale)</span>
            )}
          </span>
        ) : (
          <span className="text-slate-300">—</span>
        );
      },
    },
    {
      key: "assegnati",
      label: "Notifica a",
      filtro: (r) => testoAssegnati(r.assegnatiA, team, gruppi),
      render: (r) => <AssegnatiTesto ids={r.assegnatiA} />,
    },
    // "Compiti proposti" e "Check-list" tolte dall'elenco: restano dentro la
    // scheda del servizio, dove si gestiscono.
  ];

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-2">
        <div>
          <h1 className="flex items-center gap-2 text-2xl font-semibold text-slate-900">
            <Package className="h-6 w-6" /> Prodotti / Servizi
          </h1>
          <p className="text-sm text-slate-500">
            {aperto
              ? "Scheda del servizio."
              : `${servizi.length} servizi. Clicca un nome per gestire sotto-task e tempo di realizzo.`}
            {!vedePrezzi && " I prezzi non sono visibili al tuo profilo."}
          </p>
        </div>
        {isAdmin && !aperto && (
          <button
            type="button"
            onClick={() => setCreaAperto((v) => !v)}
            className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-2 text-sm font-medium text-white hover:bg-emerald-700"
          >
            {creaAperto ? <X className="h-4 w-4" /> : <Plus className="h-4 w-4" />}
            {creaAperto ? "Chiudi" : "Crea"}
          </button>
        )}
      </div>

      {/* La striscia del giro dal preventivo: dice dove si torna (e ai
          profili che non possono creare prodotti spiega come uscirne). */}
      {ritorno && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-blue-200 bg-blue-50 px-3 py-2 text-sm text-blue-800">
          <span>
            {isAdmin
              ? "Stai creando un prodotto per il preventivo in composizione: compila la scheda — servono anche le sezioni con almeno uno step — e al salvataggio torni al preventivo con la voce già inserita."
              : "Il tuo profilo non può creare prodotti: chiedi all'amministrazione di creare la scheda, poi riprendi il preventivo."}
          </span>
          <Link
            href={ritorno}
            className="font-medium text-blue-700 underline hover:text-blue-900"
          >
            Torna al preventivo senza creare
          </Link>
        </div>
      )}

      {creaAperto && isAdmin && <CreaServizio onDone={dopoCrea} />}

      {/* O l'elenco O la scheda: aperto un servizio, la lista generale sparisce
          (vedere di nuovo tutta l'anagrafica sotto confondeva). */}
      {aperto ? (
        <>
          <button
            type="button"
            onClick={() => setAperto(null)}
            className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-500 hover:text-slate-800"
          >
            <ArrowLeft className="h-4 w-4" /> Torna all&apos;elenco
          </button>
          <SchedaServizio
            servizio={servizi.find((s) => s.id === aperto.id) ?? aperto}
            vedePrezzi={vedePrezzi}
            isAdmin={isAdmin}
            onClose={() => setAperto(null)}
            onSalvato={ritorno ? dopoSalvataggio : undefined}
          />
        </>
      ) : (
        <>
          {/* i ritirati: nascosti di regola, si rivedono da qui */}
          {isAdmin && quantiRitirati > 0 && (
            <label className="inline-flex cursor-pointer items-center gap-2 text-xs text-slate-600">
              <input
                type="checkbox"
                checked={mostraRitirati}
                onChange={(e) => setMostraRitirati(e.target.checked)}
                className="h-3.5 w-3.5 rounded border-slate-300"
              />
              {quantiRitirati === 1
                ? "Mostra anche il prodotto ritirato dal catalogo"
                : `Mostra anche i ${quantiRitirati} prodotti ritirati dal catalogo`}
            </label>
          )}

          {esitoElimina && (
            <div className="flex items-start justify-between gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-700">
              <span>{esitoElimina}</span>
              <button
                type="button"
                onClick={() => setEsitoElimina("")}
                aria-label="Chiudi"
                className="text-slate-400 hover:text-slate-700"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          )}

          {/* IL RIQUADRO PRIMA DI ELIMINARE: dice se e dove il prodotto è in
              uso, e offre le due strade (mai window.confirm) */}
          {daEliminare &&
            (() => {
              const uso = usoDi(daEliminare);
              const inUso = uso.preventivi.length > 0 || uso.progetti.length > 0;
              return (
                <div className="space-y-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2.5 text-sm text-amber-900">
                  {inUso ? (
                    <>
                      <p>
                        <strong>{daEliminare.nome}</strong> è in uso: compare in{" "}
                        <strong>{uso.preventivi.length}</strong>{" "}
                        {uso.preventivi.length === 1 ? "preventivo" : "preventivi"}
                        {" e "}
                        <strong>{uso.progetti.length}</strong>{" "}
                        {uso.progetti.length === 1 ? "progetto" : "progetti"}.
                        Non si può eliminare finché è collegato.
                      </p>
                      {uso.preventivi.length > 0 && (
                        <p className="text-xs text-amber-800">
                          Preventivi:{" "}
                          {uso.preventivi
                            .slice(0, 8)
                            .map((p) => p.cliente)
                            .join(", ")}
                          {uso.preventivi.length > 8 &&
                            ` e altri ${uso.preventivi.length - 8}`}
                        </p>
                      )}
                      <p className="text-xs text-amber-800">
                        Due strade: <strong>ritiralo dal catalogo</strong>{" "}
                        (sparisce dall&apos;elenco e dalla ricerca del preventivo, ma tutto
                        quello che lo usa continua a funzionare), oppure chiudi e
                        toglilo prima da quei preventivi e progetti.
                      </p>
                      <div className="flex flex-wrap gap-2 pt-1">
                        {!daEliminare.ritirato && (
                          <button
                            type="button"
                            onClick={() => {
                              ritiraServizio(daEliminare.id);
                              setEsitoElimina(
                                `«${daEliminare.nome}» ritirato dal catalogo: non si vede più, ma i suoi collegamenti restano.`,
                              );
                              setDaEliminare(null);
                            }}
                            className="rounded-lg bg-amber-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-amber-700"
                          >
                            Ritira dal catalogo
                          </button>
                        )}
                        <button
                          type="button"
                          disabled
                          title="In uso: prima va tolto dai preventivi e dai progetti"
                          className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-300"
                        >
                          Elimina
                        </button>
                        <button
                          type="button"
                          onClick={() => setDaEliminare(null)}
                          className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-50"
                        >
                          Chiudi
                        </button>
                      </div>
                    </>
                  ) : (
                    <>
                      <p>
                        <strong>{daEliminare.nome}</strong> non è usato da nessun
                        preventivo né progetto: si può eliminare del tutto.
                      </p>
                      <div className="flex flex-wrap gap-2 pt-1">
                        <button
                          type="button"
                          onClick={() => {
                            removeServizio(daEliminare.id);
                            setEsitoElimina(`«${daEliminare.nome}» eliminato.`);
                            setDaEliminare(null);
                          }}
                          className="rounded-lg bg-red-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-red-700"
                        >
                          Elimina
                        </button>
                        <button
                          type="button"
                          onClick={() => setDaEliminare(null)}
                          className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-50"
                        >
                          Annulla
                        </button>
                      </div>
                    </>
                  )}
                </div>
              );
            })()}

          <ListaTabella
            righe={righeElenco}
            colonne={colonne}
            onApri={(r) => setAperto(r)}
            onElimina={isAdmin ? (r) => setDaEliminare(r) : undefined}
            azioni={
              isAdmin
                ? (r) =>
                    r.ritirato ? (
                      <button
                        type="button"
                        onClick={() => {
                          rimettiInCatalogo(r.id);
                          setEsitoElimina(`«${r.nome}» è di nuovo in catalogo.`);
                        }}
                        title="Torna visibile nell'elenco e nella ricerca del preventivo"
                        className="rounded-md border border-emerald-200 bg-emerald-50 px-1.5 py-0.5 text-[11px] font-medium text-emerald-700 hover:bg-emerald-100"
                      >
                        Rimetti in catalogo
                      </button>
                    ) : null
                : undefined
            }
          />
        </>
      )}
    </div>
  );
}

// ── Scheda servizio: dati, tempo di realizzo, sotto-task template ────────
function SchedaServizio({
  servizio: salvato,
  vedePrezzi,
  isAdmin,
  onClose,
  onSalvato,
}: {
  servizio: Servizio;
  vedePrezzi: boolean;
  isAdmin: boolean;
  onClose: () => void;
  /** Il giro dal preventivo: dove tornare DOPO un salvataggio valido. */
  onSalvato?: (s: Servizio) => void;
}) {
  const gruppi = useGruppi();
  const specializzazioni = useSpecializzazioni();
  const chiSei = useChiSei();
  const tuttiIServizi = useServizi();
  // SI SALVA COL PULSANTE, come nei Contatti: quello che si scrive resta in
  // una bozza e finisce nell'anagrafica solo con "Salva modifiche".
  const [bozza, setBozza] = useState<Partial<Servizio>>({});
  const [salvatoOra, setSalvatoOra] = useState(false);
  // `s` è la scheda come la si vede: il salvato più le modifiche in corso.
  const s: Servizio = { ...salvato, ...bozza };
  // gli step scritti ma non ancora «Aggiunti» (10/11/2026): al Salva entrano
  // da soli; `giro` rimonta l'editor per svuotare le caselle dopo
  const [inSospeso, setInSospeso] = useState<Record<string, string>>({});
  const [giro, setGiro] = useState(0);
  const sospesi = Object.entries(inSospeso).filter(([, t]) => t.trim());
  const daSalvare = Object.keys(bozza).length > 0 || sospesi.length > 0;
  // Le modifiche avvisano da sole gli assegnati (una notifica a fine modifica)
  const segnalaModifica = useNotificaModifiche({
    ids: s.assegnatiA,
    tipo: "servizio",
    cosa: s.nome,
    href: `/prodotti?apri=${s.id}`,
  });
  const aggiorna = (patch: Partial<Servizio>) => {
    setBozza((b) => ({ ...b, ...patch }));
    setSalvatoOra(false);
  };
  // ALMENO UNO STEP, SEMPRE (01/09/2026, richiesta dell'utente). Un
  // prodotto senza step genera un progetto vuoto: nella Sveglia compare un
  // lavoro che non dice cosa fare, e nessuno se ne accorge finché non è
  // tardi. Sul catalogo di oggi il blocco non dà fastidio: su 97 prodotti
  // solo 2 erano senza step, e uno era proprio quello appena creato.
  // ⚠️ SI CONTA QUELLO CHE SI VEDE (corretto il 02/09/2026). Prima si
  // guardavano solo le sezioni scritte nella scheda, mentre l'editor qui
  // sotto mostra anche gli step dei prodotti vecchi (che stanno in colonne
  // separate): si leggevano step a schermo e insieme l'avviso «manca almeno
  // uno step», col salvataggio spento e nessun modo di capire perché.
  // Gli step inventati di fabbrica non ci sono più, quindi contare quello
  // che l'editor mostra è sia onesto sia comprensibile.
  const sezioniViste = sezioniDi(s);
  const senzaStep =
    sezioniViste.reduce((n, x) => n + x.step.length, 0) === 0 &&
    sospesi.length === 0;
  const avvisoStep = senzaStep
    ? sezioniViste.length === 0
      ? "Manca il lavoro da fare: aggiungi una sezione qui sotto e dentro almeno uno step. Senza, il progetto nasce vuoto e nella scheda del cliente non si capisce cosa fare."
      : `La sezione «${sezioniViste[0].nome}» è ancora vuota: scrivi uno step e premi «Aggiungi» (o direttamente Salva: lo aggiunge lui).`
    : "";
  const salva = () => {
    if (!daSalvare || senzaStep) return;
    // scritto = aggiunto: gli step lasciati nelle caselle entrano ora
    const mappa = new Map(sospesi);
    const bozzaFinale: Partial<Servizio> =
      mappa.size > 0
        ? {
            ...bozza,
            sezioni: sezioniViste.map((x) =>
              mappa.has(x.id)
                ? { ...x, step: [...x.step, mappa.get(x.id)!.trim()] }
                : x,
            ),
          }
        : bozza;
    // chi entra in "Assegnato a" viene avvisato solo a salvataggio fatto
    if (bozzaFinale.assegnatiA) {
      avvisaCambioAssegnati({
        prima: salvato.assegnatiA ?? [],
        dopo: bozzaFinale.assegnatiA,
        gruppi,
        tipo: "servizio",
        cosa: s.nome,
        href: `/prodotti?apri=${salvato.id}`,
        daId: chiSei?.id,
        daNome: chiSei?.nome,
      });
    }
    updateServizio(salvato.id, bozzaFinale);
    segnalaModifica();
    setBozza({});
    if (mappa.size > 0) {
      setInSospeso({});
      setGiro((g) => g + 1);
    }
    setSalvatoOra(true);
    window.setTimeout(() => setSalvatoOra(false), 2500);
    onSalvato?.({ ...salvato, ...bozzaFinale });
  };
  const ore = oreStimate(s);
  const oreFormula =
    s.prezzoNetto != null
      ? Math.round(((s.prezzoNetto * (1 - MARGINE)) / COSTO_ORARIO) * 10) / 10
      : null;

  return (
    <div className="space-y-4 rounded-xl border border-blue-200 bg-blue-50/40 p-4">
      <div className="flex items-start justify-between gap-2">
        <div>
          <span className="flex items-center gap-2">
            <span className="font-mono text-xs text-slate-400">{s.codice}</span>
            <BadgeNumero registro="servizi" n={numeroDi("servizi", s.id)} />
          </span>
          <h2 className="text-lg font-semibold text-slate-900">{s.nome}</h2>
          <p className="text-xs text-slate-500">
            {s.categoria ?? "—"} · {RIC_LABELS[pagamentoDi(s)]}
            {vedePrezzi &&
              s.prezzoNetto != null &&
              ` · ${euro(s.prezzoNetto)} di vendita`}
          </p>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Chiudi scheda"
          className="grid h-8 w-8 place-items-center rounded-lg text-slate-400 hover:bg-white"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      {/* NOME E CATEGORIA SI MODIFICANO ANCHE DOPO (10/09/2026, segnalazione
          dell'utente): c'erano solo nella maschera di creazione, e tornando
          nella scheda non si potevano più toccare. Il codice resta fisso:
          è la chiave con cui preventivi e progetti riconoscono il prodotto. */}
      <div className="rounded-lg border border-slate-200 bg-white p-3">
        <span className="text-sm font-semibold text-slate-800">Anagrafica</span>
        <div className="mt-2 grid gap-3 sm:grid-cols-2">
          <label className="block">
            <span className="mb-1 block text-xs font-medium text-slate-500">
              Nome *
            </span>
            <input
              value={s.nome}
              onChange={(e) => aggiorna({ nome: e.target.value })}
              className="input"
            />
          </label>
          <label className="block">
            <span className="mb-1 block text-xs font-medium text-slate-500">
              Categoria
            </span>
            <input
              value={s.categoria ?? ""}
              list="categorie-servizi"
              onChange={(e) =>
                aggiorna({ categoria: e.target.value.trim() || undefined })
              }
              placeholder="Es. Marketing, Grafica, Sviluppo…"
              className="input"
            />
            {/* le categorie già in uso, come suggerimento */}
            <datalist id="categorie-servizi">
              {[...new Set(tuttiIServizi.map((x) => x.categoria).filter(Boolean))]
                .sort()
                .map((c) => (
                  <option key={c} value={c} />
                ))}
            </datalist>
          </label>
        </div>
      </div>

      {/* Descrizione commerciale: è il testo che il cliente legge sotto la voce
          del preventivo (arriva dal catalogo Excel, ora si modifica da qui). */}
      <label className="block rounded-lg border border-slate-200 bg-white p-3">
        <span className="text-sm font-semibold text-slate-800">Descrizione</span>
        <span className="mb-2 block text-xs text-slate-500">
          Viene copiata nella riga del preventivo e stampata sotto la voce: è
          quello che legge il cliente.
        </span>
        <textarea
          rows={4}
          value={s.descrizione ?? ""}
          onChange={(e) => aggiorna({ descrizione: e.target.value || undefined })}
          placeholder="Cosa comprende il servizio, come lo raccontiamo al cliente…"
          className="input"
        />
      </label>

      {/* PAGAMENTO — come si vende il servizio. Da qui si ricava da sé quale
          modello Word di contratto si allega: la vecchia tendina «Tipo di
          contratto» diceva la stessa cosa ed è stata eliminata (17/08/2026,
          decisione dell'utente: un lavoro una tantum non si fa mai pagare a
          rate). */}
      <label className="block rounded-lg border border-slate-200 bg-white p-3">
        <span className="text-sm font-semibold text-slate-800">
          Pagamento{" "}
          <span className="font-normal text-slate-400">
            — come si vende questo servizio
          </span>
        </span>
        <span className="mb-2 block text-xs text-slate-500">
          Va nella riga del preventivo (dove si può comunque cambiare caso per
          caso) e decide da sé il contratto da allegare.
        </span>
        <select
          value={pagamentoDi(s)}
          onChange={(e) => aggiorna({ ricorrenza: e.target.value })}
          className="input max-w-xs"
        >
          {RICORRENZE.map((r) => (
            <option key={r} value={r}>
              {RIC_LABELS[r]}
            </option>
          ))}
        </select>
        <span className="mt-2 block rounded-md bg-slate-50 px-2 py-1.5 text-[11px] text-slate-600">
          Contratto che si allega:{" "}
          <strong className="font-medium">
            {TIPO_CONTRATTO_LABELS[tipoContrattoDi(s)]}
          </strong>{" "}
          — il modello lo prende da SharePoint quando il preventivo viene
          accettato.
        </span>
      </label>

      {/* LAVORO CHE SI RIPETE OGNI MESE — l'interruttore che fa nascere i
          giri mensili dal preventivo accettato. Interruttore a sé: niente
          deduzioni da categoria o descrizione. */}
      <RicorrenteMensile s={s} aggiorna={aggiorna} />

      {/* CAMPAGNA PUBBLICITARIA — interruttore vero anche questo: se acceso,
          i progetti/giri nati da qui portano il riquadro «Dati campagna». */}
      <CampagnaPubblicitaria s={s} aggiorna={aggiorna} />

      {/* Prezzi: prima l'acquisto (quanto costa a noi), poi la vendita al cliente */}
      {vedePrezzi && (
        <div className="rounded-lg border border-slate-200 bg-white p-3">
          <span className="text-sm font-semibold text-slate-800">Prezzi</span>
          <div className="mt-2 grid gap-3 sm:grid-cols-3">
            <label className="block">
              <span className="mb-1 block text-xs font-medium text-slate-500">
                Prezzo Acquisto (€)
              </span>
              <input
                type="number"
                step="0.01"
                min="0"
                value={s.prezzoAcquisto ?? ""}
                onChange={(e) =>
                  aggiorna({
                    prezzoAcquisto: e.target.value
                      ? Number(e.target.value)
                      : undefined,
                  })
                }
                placeholder="quanto costa a noi"
                className="input"
              />
            </label>
            <label className="block">
              <span className="mb-1 block text-xs font-medium text-slate-500">
                Prezzo Vendita (€)
              </span>
              <input
                type="number"
                step="0.01"
                min="0"
                value={s.prezzoNetto ?? ""}
                onChange={(e) =>
                  aggiorna({
                    prezzoNetto: e.target.value
                      ? Number(e.target.value)
                      : undefined,
                  })
                }
                className="input"
              />
            </label>
            <div className="flex items-end">
              {/* Differenza tra quanto vendiamo e quanto paghiamo */}
              {s.prezzoNetto != null && s.prezzoAcquisto != null ? (
                <p className="text-sm">
                  <span className="text-xs text-slate-500">Margine: </span>
                  <strong
                    className={cn(
                      s.prezzoNetto - s.prezzoAcquisto >= 0
                        ? "text-emerald-600"
                        : "text-red-600",
                    )}
                  >
                    {euro(s.prezzoNetto - s.prezzoAcquisto)}
                  </strong>
                  {s.prezzoNetto > 0 && (
                    <span className="ml-1 text-xs text-slate-400">
                      (
                      {Math.round(
                        ((s.prezzoNetto - s.prezzoAcquisto) / s.prezzoNetto) *
                          100,
                      )}
                      %)
                    </span>
                  )}
                </p>
              ) : (
                <p className="text-xs text-slate-400">
                  Compila i due prezzi per vedere il margine.
                </p>
              )}
            </div>
          </div>
        </div>
      )}

      {/* CHI TENERE INFORMATO — non chi lavora (11/09/2026, richiesta
          dell'utente). Si chiamava «Assegnato a» come il campo dei
          progetti, che però vuol dire tutt'altro: là è la squadra che ci
          lavora. Qui sono solo avvisi, e chi lavora si decide nel riquadro
          «Chi lo lavora» qui sotto. L'avviso a chi entra parte col
          salvataggio, non mentre si sceglie. */}
      <AssegnatoA
        value={s.assegnatiA ?? []}
        onChange={(ids) => aggiorna({ assegnatiA: ids })}
        autoIo={false}
        label="Manda notifica a"
        hint="Solo avvisi: chi è qui riceve una notifica nella campana quando questa scheda cambia. Chi lavorerà i progetti si decide in «Chi lo lavora», qui sotto."
      />

      {/* 🔁 GLI STEP DEL RINNOVO (24/10/2026): il lavoro di ogni anno dopo il primo */}
      {isAdmin && (s.ricorrenza === "annuale" || s.scadenzaTecnica) && (
        <div className="rounded-lg border border-slate-200 bg-white p-3 text-sm">
          <span className="font-semibold text-slate-800">Step del rinnovo</span>
          <span className="block text-xs text-slate-500">
            Ogni anno, quando la voce si rinnova, nasce da solo il lavoro di rinnovo con
            questi step (uno per riga), nella Bacheca di chi lavora la voce. Se è vuoto,
            nasce con un solo step «Rinnovare «{s.nome}»».
          </span>
          <textarea
            defaultValue={(s.stepRinnovo ?? []).join("\n")}
            key={s.codice}
            onBlur={(e) =>
              aggiorna({
                stepRinnovo: e.target.value
                  .split("\n")
                  .map((x) => x.trim())
                  .filter(Boolean),
              })
            }
            rows={4}
            placeholder={"Rinnovo della licenza sul portale\nVerifica annuale col cliente"}
            className="mt-2 w-full rounded-md border border-slate-200 px-2 py-1.5 text-sm"
          />
        </div>
      )}

      {/* 🗓️ SCADENZA TECNICA (24/10/2026): i rinnovi li vedono anche gli operativi */}
      {isAdmin && (
        <label className="flex items-start gap-2 rounded-lg border border-slate-200 bg-white p-3 text-sm">
          <input
            type="checkbox"
            checked={!!s.scadenzaTecnica}
            onChange={(e) => aggiorna({ scadenzaTecnica: e.target.checked || undefined })}
            className="mt-0.5"
          />
          <span>
            <span className="font-semibold text-slate-800">Scadenza tecnica</span>
            <span className="block text-xs text-slate-500">
              I rinnovi e le consegne di questo prodotto (hosting, dominio, email,
              licenze…) li vedono nelle Scadenze anche gli operativi, così si
              ricordano di rinnovare. Senza la spunta li vede solo la Proprietà.
            </span>
          </span>
        </label>
      )}

      {/* Tempo di realizzo */}
      <div className="rounded-lg border border-slate-200 bg-white p-3">
        <span className="flex items-center gap-1.5 text-sm font-semibold text-slate-800">
          <Clock className="h-4 w-4" /> Tempo di realizzo:{" "}
          {ore != null ? `${ore} ore` : "non calcolabile (manca il prezzo)"}
        </span>
        <p className="mt-1 text-xs text-slate-500">
          Formula: (prezzo − 40%) ÷ {COSTO_ORARIO} €/h
          {vedePrezzi && oreFormula != null && s.prezzoNetto != null && (
            <>
              {" "}
              → ({euro(s.prezzoNetto)} − 40%) ÷ {COSTO_ORARIO} ={" "}
              <strong>{oreFormula} h</strong>
            </>
          )}
        </p>
        {isAdmin && (
          <div className="mt-2 flex items-center gap-2">
            <label className="text-xs text-slate-500">
              Override manuale (solo Admin):
            </label>
            <input
              type="number"
              step="0.5"
              min="0"
              value={s.tempoOverride ?? ""}
              onChange={(e) =>
                aggiorna({
                  tempoOverride: e.target.value
                    ? Number(e.target.value)
                    : undefined,
                })
              }
              placeholder={oreFormula != null ? String(oreFormula) : "ore"}
              className="w-24 rounded-md border border-slate-200 px-2 py-1 text-sm"
            />
            <span className="text-xs text-slate-400">ore</span>
            {s.tempoOverride != null && (
              <button
                type="button"
                onClick={() => aggiorna({ tempoOverride: undefined })}
                className="text-xs text-slate-400 underline hover:text-slate-600"
              >
                torna alla formula
              </button>
            )}
          </div>
        )}
      </div>

      {/* CHI LAVORA questo servizio: decide chi vedrà il progetto quando il
          preventivo viene accettato. */}
      <div className="rounded-lg border border-slate-200 bg-white p-3">
        <span className="text-sm font-semibold text-slate-800">
          Chi lo lavora
        </span>
        <p className="mt-0.5 text-xs text-slate-500">
          Il progetto che nasce da questo servizio comparirà in Bacheca{" "}
          <strong>ai membri del gruppo</strong> scelto. Aggiungendo una o più
          specializzazioni, solo a chi ce l&apos;ha.
        </p>
        <div className="mt-2 grid gap-2 sm:grid-cols-2">
          <label className="block">
            <span className="mb-1 block text-[11px] font-medium text-slate-400">
              Gruppo
            </span>
            <select
              value={s.gruppoId ?? ""}
              onChange={(e) =>
                aggiorna({ gruppoId: e.target.value || undefined })
              }
              className="input"
            >
              <option value="">— Nessuno (resta a chi è assegnato) —</option>
              {gruppiPrincipali(gruppi).map((g) => (
                <option key={g.id} value={g.id}>
                  {g.nome}
                </option>
              ))}
            </select>
          </label>
          <div className="block">
            <span className="mb-1 block text-[11px] font-medium text-slate-400">
              Specializzazioni richieste
            </span>
            <div className="flex flex-wrap gap-1.5">
              {specializzazioni.map((sp) => {
                const on = (s.specializzazioni ?? []).includes(sp.id);
                return (
                  <button
                    key={sp.id}
                    type="button"
                    onClick={() =>
                      aggiorna({
                        specializzazioni: on
                          ? (s.specializzazioni ?? []).filter(
                              (x) => x !== sp.id,
                            )
                          : [...(s.specializzazioni ?? []), sp.id],
                      })
                    }
                    className={cn(
                      "rounded-full border px-2.5 py-1 text-xs font-medium",
                      on
                        ? "border-slate-900 bg-slate-900 text-white"
                        : "border-slate-200 bg-white text-slate-500",
                    )}
                  >
                    {sp.nome}
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </div>

      {/* LA SCORCIATOIA QUANDO MANCA TUTTO (01/09/2026). Il prodotto non
          si inventa più una check-list da solo, quindi qui ci vuole una
          via d'uscita che non sia riscrivere tutto a mano: si prendono le
          sezioni di un prodotto simile e poi si correggono. */}
      {senzaStep && (
        <div className="space-y-2 rounded-xl border border-amber-200 bg-amber-50 p-3">
          <p className="text-sm font-medium text-amber-900">
            Questo prodotto non ha ancora nessuno step.
          </p>
          <p className="text-xs text-amber-800">
            Scrivili qui sotto, oppure parti da un prodotto che gli
            assomiglia: le sue sezioni arrivano qui e le correggi.
          </p>
          <select
            value=""
            onChange={(e) => {
              const src = tuttiIServizi.find((x) => x.id === e.target.value);
              if (!src) return;
              aggiorna({
                sezioni: (src.sezioni ?? []).map((sez) => ({
                  ...sez,
                  id: crypto.randomUUID(),
                  step: [...(sez.step ?? [])],
                })),
              });
            }}
            className="w-full rounded-lg border border-amber-300 bg-white px-3 py-2 text-sm sm:max-w-md"
          >
            <option value="">Copia le sezioni da un altro prodotto…</option>
            {[...tuttiIServizi]
              .filter(
                (x) =>
                  x.id !== salvato.id &&
                  (x.sezioni ?? []).some((sez) => (sez.step?.length ?? 0) > 0),
              )
              .sort((a, b) => a.nome.localeCompare(b.nome))
              .map((x) => (
                <option key={x.id} value={x.id}>
                  {x.nome}
                  {x.codice ? ` · ${x.codice}` : ""}
                </option>
              ))}
          </select>
        </div>
      )}

      {/* SEZIONI DI LAVORO: quante se ne vogliono, in ordine di priorità.
          La prima è la check-list di avvio ed è bloccante. */}
      <EditorSezioni
        key={giro}
        servizio={s}
        onChange={(sezioni: SezioneServizio[]) => aggiorna({ sezioni })}
        onInSospeso={(t) => setInSospeso(t)}
      />

      {/* Un pulsante solo per tutta la scheda, come nei Contatti */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-blue-200 pt-3">
        <p
          className={cn(
            "text-[11px]",
            senzaStep ? "font-medium text-red-600" : "text-slate-400",
          )}
        >
          {senzaStep
            ? avvisoStep
            : daSalvare
              ? "Ci sono modifiche da salvare."
              : "Nessuna modifica in sospeso."}
        </p>
        <div className="flex items-center gap-2">
          {salvatoOra && (
            <span className="text-xs font-medium text-emerald-700">
              Salvato.
            </span>
          )}
          <BottoneSalva onSalva={salva} disabled={!daSalvare || senzaStep}>
            <span className="inline-flex items-center gap-1.5">
              <Check className="h-4 w-4" /> Salva modifiche
            </span>
          </BottoneSalva>
        </div>
      </div>
    </div>
  );
}

// ── LAVORO RICORRENTE MENSILE ───────────────────────────────────────────
// Servizi come social, campagne ADS, mail marketing o Google Business
// Profile non si fanno una volta: si rifanno ogni mese per tutta la durata
// del contratto. Acceso questo interruttore, il preventivo accettato crea un
// GIRO per ogni mese venduto, e ogni giro parte dal piano da far approvare
// al cliente. L'esempio con le date vere si aggiorna mentre si scrive: è il
// modo più rapido per capire cosa comporta il numero di giorni.
function RicorrenteMensile({
  s,
  aggiorna,
}: {
  s: Servizio;
  aggiorna: (patch: Partial<Servizio>) => void;
}) {
  const acceso = ricorrenteMensileDi(s);

  return (
    <div
      className={cn(
        "rounded-lg border p-3",
        acceso ? "border-amber-200 bg-amber-50/60" : "border-slate-200 bg-white",
      )}
    >
      <label className="flex cursor-pointer items-start gap-2">
        <input
          type="checkbox"
          checked={acceso}
          onChange={(e) => aggiorna({ ricorrenteMensile: e.target.checked })}
          className="mt-0.5 h-4 w-4 shrink-0 rounded border-slate-300"
        />
        <span className="min-w-0">
          <span className="block text-sm font-semibold text-slate-800">
            Lavoro che si ripete ogni mese
          </span>
          <span className="block text-xs text-slate-500">
            Da rifare da capo ogni mese per tutta la durata del contratto
            (social, campagne, mail marketing, Google Business Profile…).
            Accendendolo, il preventivo accettato non crea un progetto solo:
            crea <strong className="font-medium">un giro per ogni mese</strong>{" "}
            venduto. Il primo si vede subito, gli altri compaiono da soli
            l&apos;ultimo giorno del mese precedente.
          </span>
        </span>
      </label>

    </div>
  );
}

// ── CAMPAGNA PUBBLICITARIA ──────────────────────────────────────────────
// Interruttore vero sulla scheda, mai dedotto da nome o descrizione (stessa
// regola delle figure, 19/08/2026). Acceso, ogni progetto/giro nato da
// questo servizio porta il riquadro «Dati campagna»: obiettivo, periodo,
// budget e risultati (spesa, impression, click, conversioni), coi KPI
// calcolati dal CRM e i semafori del report campagne.
function CampagnaPubblicitaria({
  s,
  aggiorna,
}: {
  s: Servizio;
  aggiorna: (patch: Partial<Servizio>) => void;
}) {
  const acceso = eCampagna(s);
  return (
    <div
      className={cn(
        "rounded-lg border p-3",
        acceso ? "border-sky-200 bg-sky-50/60" : "border-slate-200 bg-white",
      )}
    >
      <label className="flex cursor-pointer items-start gap-2">
        <input
          type="checkbox"
          checked={acceso}
          onChange={(e) => aggiorna({ campagna: e.target.checked })}
          className="mt-0.5 h-4 w-4 shrink-0 rounded border-slate-300"
        />
        <span className="min-w-0">
          <span className="block text-sm font-semibold text-slate-800">
            È una campagna pubblicitaria
          </span>
          <span className="block text-xs text-slate-500">
            I progetti e i giri nati da questo servizio chiederanno i dati
            della campagna (periodo, budget, spesa, impression, click,
            conversioni) e finiranno nel report KPI con i semafori.
          </span>
        </span>
      </label>
      {acceso && (
        <label className="mt-2 block border-t border-sky-200/70 pt-2">
          <span className="mb-1 block text-xs font-medium text-slate-500">
            Piattaforma
          </span>
          <select
            value={s.piattaforma ?? ""}
            onChange={(e) =>
              aggiorna({ piattaforma: e.target.value || undefined })
            }
            className="input max-w-xs"
          >
            <option value="">—</option>
            {PIATTAFORME_CAMPAGNA.map((p) => (
              <option key={p} value={p}>
                {p}
              </option>
            ))}
          </select>
        </label>
      )}
    </div>
  );
}

// ── Nuovo servizio a mano (solo Admin) ──────────────────────────────────
// `onDone` riceve il servizio appena creato: serve al giro dal preventivo
// per tornare indietro con la voce nuova (chiuso senza creare = undefined).
function CreaServizio({ onDone }: { onDone: (creato?: Servizio) => void }) {
  // COPIA DA UN PRODOTTO ESISTENTE (01/09/2026, richiesta dell'utente).
  // Va a braccetto con l'obbligo degli step: molti servizi si assomigliano
  // (stessa lavorazione, prezzo diverso), e riscrivere ogni volta sezioni e
  // step a mano è il modo più sicuro per non farlo. Si copia TUTTO tranne
  // il codice, che deve restare unico.
  const tuttiIServizi = useServizi();
  const [copiaDa, setCopiaDa] = useState("");
  const [codice, setCodice] = useState("");
  const [nome, setNome] = useState("");
  // GLI ERRORI DEL MODULO (06/11/2026, richiesta dell'utente): prima il
  // pulsante non faceva niente e sembrava rotto. Ora si dice cosa manca e
  // il campo si colora di rosso finché non lo si corregge.
  const [errori, setErrori] = useState<{ codice?: string; nome?: string }>({});
  const [categoria, setCategoria] = useState("");
  const [prezzo, setPrezzo] = useState("");
  const [acquisto, setAcquisto] = useState("");
  const [descrizione, setDescrizione] = useState("");
  // Come si vende: finisce nella riga del preventivo e da qui il CRM ricava
  // da sé quale modello di contratto allegare.
  const [pagamento, setPagamento] = useState<Ricorrenza>("una_tantum");
  // i giorni di anticipo si tarano poi nella scheda: qui basta dire SE si
  // ripete, per non allungare una maschera che deve restare rapida
  const [ricorrente, setRicorrente] = useState(false);
  const [campagna, setCampagna] = useState(false);
  const [piattaforma, setPiattaforma] = useState("");
  const chiSei = useChiSei();
  const [assegnati, setAssegnati] = useState<string[]>(useAssegnatoIniziale());
  const gruppi = useGruppi();

  const [sezioniCopiate, setSezioniCopiate] = useState<SezioneServizio[]>([]);
  const prendiDa = (id: string) => {
    setCopiaDa(id);
    const src = tuttiIServizi.find((x) => x.id === id);
    if (!src) {
      setSezioniCopiate([]);
      return;
    }
    setNome(`${src.nome} (copia)`);
    setCategoria(src.categoria ?? "");
    setDescrizione(src.descrizione ?? "");
    setPrezzo(src.prezzoNetto != null ? String(src.prezzoNetto) : "");
    setAcquisto(src.prezzoAcquisto != null ? String(src.prezzoAcquisto) : "");
    setPagamento(pagamentoDi(src));
    setRicorrente(!!src.ricorrenteMensile);
    setCampagna(!!src.campagna);
    setPiattaforma(src.piattaforma ?? "");
    setAssegnati(src.assegnatiA ?? []);
    // le sezioni con gli step: sono il pezzo che vale la pena copiare, e
    // vanno duplicate (non condivise) o due prodotti si porterebbero
    // dietro gli stessi identificativi
    setSezioniCopiate(
      (src.sezioni ?? []).map((sez) => ({
        ...sez,
        id: crypto.randomUUID(),
        step: [...(sez.step ?? [])],
      })),
    );
  };

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const c = codice.trim().toUpperCase();
    const nuovi: { codice?: string; nome?: string } = {};
    if (!c) nuovi.codice = "Manca il codice del prodotto.";
    // il codice è anche la chiave del prodotto: due uguali si sovrascrivono
    else if (tuttiIServizi.some((x) => x.codice.toUpperCase() === c || x.id.toUpperCase() === c))
      nuovi.codice = `Il codice «${c}» è già usato da un altro prodotto: scegline uno diverso.`;
    if (!nome.trim()) nuovi.nome = "Manca il nome del prodotto.";
    setErrori(nuovi);
    if (nuovi.codice || nuovi.nome) return;
    const creato = addServizio({
      codice: codice.trim().toUpperCase(),
      nome: nome.trim(),
      categoria: categoria.trim() || undefined,
      descrizione: descrizione.trim() || undefined,
      prezzoNetto: prezzo.trim() ? Number(prezzo.replace(",", ".")) : undefined,
      prezzoAcquisto: acquisto.trim()
        ? Number(acquisto.replace(",", "."))
        : undefined,
      ricorrenza: pagamento,
      ricorrenteMensile: ricorrente || undefined,
      campagna: campagna || undefined,
      piattaforma: campagna ? piattaforma || undefined : undefined,
      assegnatiA: assegnati,
      ...(sezioniCopiate.length > 0 ? { sezioni: sezioniCopiate } : {}),
    });
    avvisaAssegnati({
      ids: assegnati,
      gruppi,
      tipo: "servizio",
      cosa: nome.trim(),
      azione: "creato",
      href: `/prodotti?apri=${creato.id}`,
      daId: chiSei?.id,
      daNome: chiSei?.nome,
    });
    onDone(creato);
  };

  return (
    <form
      onSubmit={submit}
      className="grid gap-3 rounded-xl border border-slate-200 bg-white p-4 sm:grid-cols-2 lg:grid-cols-4"
    >
      {/* PARTIRE DA UNO GIÀ FATTO: si porta dietro anche le sezioni con gli
          step, che sono la parte lunga da scrivere. Il codice no: quello
          identifica il prodotto e deve restare unico. */}
      <label className="block sm:col-span-2 lg:col-span-4">
        <span className="mb-1 block text-xs font-medium text-slate-500">
          Copia da un prodotto esistente
        </span>
        <select
          value={copiaDa}
          onChange={(e) => prendiDa(e.target.value)}
          className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
        >
          <option value="">— Parto da zero —</option>
          {[...tuttiIServizi]
            .sort((a, b) => a.nome.localeCompare(b.nome))
            .map((x) => (
              <option key={x.id} value={x.id}>
                {x.nome}
                {x.codice ? ` · ${x.codice}` : ""}
              </option>
            ))}
        </select>
        <span className="mt-1 block text-[11px] text-slate-400">
          {sezioniCopiate.length > 0
            ? sezioniCopiate.length === 1
              ? "Copiata 1 sezione con i suoi step: controllala nella scheda e correggi quello che cambia."
              : `Copiate ${sezioniCopiate.length} sezioni con i loro step: controllale nella scheda e correggi quello che cambia.`
            : "Si copia tutto tranne il codice, che deve restare unico."}
        </span>
      </label>

      <label className="block">
        <span className="mb-1 block text-xs font-medium text-slate-500">
          Codice *
        </span>
        <input
          value={codice}
          onChange={(e) => {
            setCodice(e.target.value);
            if (errori.codice) setErrori((x) => ({ ...x, codice: undefined }));
          }}
          autoFocus
          placeholder="Es. SWNUOVO1"
          aria-invalid={!!errori.codice}
          className={cn(
            "input font-mono uppercase",
            errori.codice && "border-red-500! bg-red-50 ring-2 ring-red-200",
          )}
        />
        {errori.codice && (
          <span className="mt-1 block text-[11px] font-medium text-red-600">{errori.codice}</span>
        )}
      </label>
      <label className="block">
        <span className="mb-1 block text-xs font-medium text-slate-500">
          Nome *
        </span>
        <input
          value={nome}
          onChange={(e) => {
            setNome(e.target.value);
            if (errori.nome) setErrori((x) => ({ ...x, nome: undefined }));
          }}
          placeholder="Es. Nuovo servizio"
          aria-invalid={!!errori.nome}
          className={cn("input", errori.nome && "border-red-500! bg-red-50 ring-2 ring-red-200")}
        />
        {errori.nome && (
          <span className="mt-1 block text-[11px] font-medium text-red-600">{errori.nome}</span>
        )}
      </label>
      <label className="block">
        <span className="mb-1 block text-xs font-medium text-slate-500">
          Categoria
        </span>
        <input
          value={categoria}
          onChange={(e) => setCategoria(e.target.value)}
          className="input"
        />
      </label>
      <label className="block">
        <span className="mb-1 block text-xs font-medium text-slate-500">
          Prezzo Acquisto (€)
        </span>
        <input
          value={acquisto}
          onChange={(e) => setAcquisto(e.target.value)}
          inputMode="decimal"
          placeholder="quanto costa a noi"
          className="input"
        />
      </label>
      <label className="block">
        <span className="mb-1 block text-xs font-medium text-slate-500">
          Prezzo Vendita (€)
        </span>
        <input
          value={prezzo}
          onChange={(e) => setPrezzo(e.target.value)}
          inputMode="decimal"
          className="input"
        />
      </label>
      <label className="block">
        <span className="mb-1 block text-xs font-medium text-slate-500">
          Pagamento{" "}
          <span className="text-slate-400">(decide anche il contratto)</span>
        </span>
        <select
          value={pagamento}
          onChange={(e) => setPagamento(e.target.value as Ricorrenza)}
          className="input"
        >
          {RICORRENZE.map((r) => (
            <option key={r} value={r}>
              {RIC_LABELS[r]}
            </option>
          ))}
        </select>
      </label>
      <label className="flex cursor-pointer items-start gap-2 sm:col-span-2">
        <input
          type="checkbox"
          checked={ricorrente}
          onChange={(e) => setRicorrente(e.target.checked)}
          className="mt-0.5 h-4 w-4 shrink-0 rounded border-slate-300"
        />
        <span className="min-w-0">
          <span className="block text-xs font-medium text-slate-600">
            Si ripete ogni mese
          </span>
          <span className="block text-[11px] text-slate-400">
            Crea un giro per ogni mese di contratto. I giorni di anticipo per
            il piano si impostano poi nella scheda.
          </span>
        </span>
      </label>
      <div className="flex flex-wrap items-start gap-3 sm:col-span-2">
        <label className="flex cursor-pointer items-start gap-2">
          <input
            type="checkbox"
            checked={campagna}
            onChange={(e) => setCampagna(e.target.checked)}
            className="mt-0.5 h-4 w-4 shrink-0 rounded border-slate-300"
          />
          <span className="min-w-0">
            <span className="block text-xs font-medium text-slate-600">
              È una campagna pubblicitaria
            </span>
            <span className="block text-[11px] text-slate-400">
              I suoi progetti/giri chiederanno budget, periodo e risultati.
            </span>
          </span>
        </label>
        {campagna && (
          <select
            value={piattaforma}
            onChange={(e) => setPiattaforma(e.target.value)}
            className="input max-w-[10rem]"
            aria-label="Piattaforma della campagna"
          >
            <option value="">Piattaforma…</option>
            {PIATTAFORME_CAMPAGNA.map((p) => (
              <option key={p} value={p}>
                {p}
              </option>
            ))}
          </select>
        )}
      </div>
      <label className="block sm:col-span-2 lg:col-span-4">
        <span className="mb-1 block text-xs font-medium text-slate-500">
          Descrizione (la legge il cliente sotto la voce del preventivo)
        </span>
        <textarea
          rows={3}
          value={descrizione}
          onChange={(e) => setDescrizione(e.target.value)}
          className="input"
        />
      </label>
      <div className="sm:col-span-2 lg:col-span-4">
        <AssegnatoA value={assegnati} onChange={setAssegnati} />
      </div>
      <div className="flex items-end justify-end gap-2 lg:col-span-4">
        <button
          type="button"
          onClick={() => onDone()}
          className="rounded-lg border border-slate-200 px-4 py-2 text-sm font-medium text-slate-600 hover:bg-slate-50"
        >
          Annulla
        </button>
        {(errori.codice || errori.nome) && (
          <span className="text-xs font-medium text-red-600">
            Non salvato: correggi i campi in rosso.
          </span>
        )}
        <button
          type="submit"
          className="rounded-lg bg-slate-900 px-4 py-2 text-sm font-medium text-white hover:bg-slate-800"
        >
          Salva servizio
        </button>
      </div>
    </form>
  );
}
