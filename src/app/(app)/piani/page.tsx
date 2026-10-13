"use client";

// PIANI MENSILI — la tabella che gli operativi preparano ogni mese e mandano
// al cliente per l'ok. Ricalca il file Excel che usano oggi, ripulito dai
// doppioni (vedi piani-store). Ci si arriva dal giro mensile nella sveglia ⏰:
//   /piani?lavoro=<idDelGiro>   → apre il piano di quel giro (lo crea se manca)
//   /piani?apri=<idDelPiano>    → apre un piano già esistente
//   /piani                      → l'elenco di tutti i piani
import { Suspense, useEffect, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import {
  CalendarRange,
  Plus,
  Trash2,
  Send,
  Check,
  Undo2,
  ArrowLeft,
  ExternalLink,
  FileDown,
  FileSpreadsheet,
  Image as ImageIcon,
  Copy,
  Link2,
  X,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { useChiSei, useTeam } from "@/lib/team-store";
import {
  usePiani,
  trovaOCreaPiano,
  addRigaPiano,
  updateRigaPiano,
  removeRigaPiano,
  updatePiano,
  segnaInviato,
  segnaDaRivedere,
  righeDaApprovare,
  pianoOk,
  pianoBlog,
  pianoEmailMarketing,
  pianoCampagnaPubblicitaria,
  assicuraSezioniCampagna,
  TIPOLOGIE_POST,
  testoDelCanale,
  canaliInOrdine,
  CANALI,
  STATI_RIGA,
  STATO_RIGA_LABELS,
  STATO_RIGA_BADGE,
  STATO_PIANO_LABELS,
  STATO_PIANO_BADGE,
  type Piano,
  type RigaPiano,
} from "@/lib/piani-store";
import {
  useLavori,
  etichettaMese,
  chiaveMese,
  oreMinuti,
  PASSO_MINUTI,
  type Lavoro,
  type StepProgetto,
} from "@/lib/lavori-store";
import {
  useArgomentiPiano,
  argomentiPerCliente,
} from "@/lib/argomenti-piano-store";
import {
  ImpostazioniCampagnaBox,
  SezioniCampagnaGoogle,
} from "@/components/piano-campagna-ui";
import {
  OBIETTIVI_ANNUNCIO,
  STEP_PIANO_OK,
  pianoCampagnaGoogle,
} from "@/lib/piano-campagna";

// il tempo che ci è voluto per il piano, chiesto all'OK (01/10/2026):
// zero e poi mezz'ore fino a 12 ore, come per gli step
const TEMPI_PIANO = [0, ...Array.from({ length: 24 }, (_, i) => (i + 1) * PASSO_MINUTI)];
import {
  useContatti,
  getContatto,
  collegaCartellaSp,
} from "@/lib/contatti-store";
import { usePersone } from "@/lib/persone-store";
import { approvaEManda } from "@/lib/piano-calendario";
import { addNotifica } from "@/lib/notifiche-store";
import { COLORE_CANALE, COLORE_CANALE_ALTRO } from "@/lib/piano-canali";
import { EditorArticolo } from "@/components/editor-articolo";

const fmt = (iso?: string) =>
  iso ? new Date(iso).toLocaleDateString("it-IT") : "—";
const perInput = (iso?: string) => (iso ? iso.slice(0, 10) : "");

export default function PaginaPiani() {
  return (
    <Suspense fallback={null}>
      <Piani />
    </Suspense>
  );
}

function Piani() {
  const params = useSearchParams();
  const piani = usePiani();
  const lavori = useLavori();
  const chiSei = useChiSei();
  const daGiro = params.get("lavoro");
  const daAprire = params.get("apri");

  // Arrivando dal giro mensile: se il piano di quel mese non c'è ancora, si
  // crea qui.
  useEffect(() => {
    if (!daGiro) return;
    const l = lavori.find((x) => x.id === daGiro);
    if (!l) return;
    // le CAMPAGNE non hanno un mese di giro: il loro piano nasce nel mese
    // in cui lo si apre (24/08/2026: un piano per campagna, in catena)
    const mese = l.mese ?? chiaveMese(new Date());
    // `trovaOCrea` guarda il dato fresco: niente piani doppi se l'effetto
    // parte due volte
    trovaOCreaPiano({
      lavoroId: l.id,
      clienteId: l.clienteId,
      clienteNome: l.cliente ?? "(cliente non indicato)",
      servizioCodice: l.servizioCodice,
      servizioNome: l.titolo,
      mese,
      creatoDaId: chiSei?.id,
      creatoDaNome: chiSei?.nome,
    });
  }, [daGiro, piani, lavori, chiSei]);

  const aperto =
    piani.find((p) => p.id === daAprire) ??
    (daGiro ? piani.find((p) => p.lavoroId === daGiro) : undefined);

  if (aperto)
    return <TabellaPiano piano={aperto} />;

  // ── ELENCO ────────────────────────────────────────────────────────────
  return (
    <div className="space-y-4">
      <div>
        <h1 className="flex items-center gap-2 text-2xl font-semibold text-slate-900">
          <CalendarRange className="h-6 w-6" />
          Piani mensili
        </h1>
        <p className="text-sm text-slate-500">
          I piani di lavoro mese per mese, da far approvare al cliente.
        </p>
      </div>

      {piani.length === 0 ? (
        <p className="rounded-xl border border-dashed border-slate-300 bg-white px-6 py-12 text-center text-sm text-slate-400">
          Nessun piano ancora. I piani nascono dai giri mensili: aprili dalla
          sveglia ⏰ e premi «Piano del mese».
        </p>
      ) : (
        <ul className="divide-y divide-slate-100 overflow-hidden rounded-xl border border-slate-200 bg-white">
          {/* in ordine di tempo: prima il mese più vicino, non l'ultimo creato */}
          {[...piani]
            .sort(
              (a, b) =>
                a.mese.localeCompare(b.mese) ||
                a.clienteNome.localeCompare(b.clienteNome),
            )
            .map((p) => (
            <li key={p.id}>
              <Link
                href={`/piani?apri=${p.id}`}
                className="flex flex-wrap items-center gap-2 px-3 py-2 text-xs hover:bg-slate-50"
              >
                <span className="min-w-40 flex-1 font-medium text-slate-800">
                  {p.clienteNome}
                  <span className="ml-1.5 font-normal text-slate-400">
                    {p.servizioNome}
                  </span>
                  {pianoBlog(p) && (
                    <span className="ml-1.5 rounded-full bg-violet-100 px-1.5 py-0.5 text-[10px] font-medium text-violet-700">
                      Blog
                    </span>
                  )}
                </span>
                <span className="font-medium text-slate-600">
                  {etichettaMese(p.mese)}
                </span>
                <span className="tabular-nums text-slate-400">
                  {p.righe.length} righe
                </span>
                <span
                  className={cn(
                    "rounded-full px-2 py-0.5 font-medium",
                    STATO_PIANO_BADGE[p.stato],
                  )}
                >
                  {STATO_PIANO_LABELS[p.stato]}
                </span>
              </Link>
            </li>
            ))}
        </ul>
      )}
    </div>
  );
}

// ── LA TABELLA DEL PIANO ────────────────────────────────────────────────
function TabellaPiano({ piano: p }: { piano: Piano }) {
  // IL PIANO DEL BLOG (30/09/2026): stessa tabella e stesso giro
  // (cliente, ok online, Excel, PDF), ma al posto di Tipologia e Canali
  // c'è il link all'articolo, e il contenuto è l'articolo intero — la
  // prima riga è il titolo, come nel foglio degli operativi.
  const blog = pianoBlog(p);
  // dove la campagna vive su un portale esterno: lì serve il suo link
  const emailMarketing = pianoEmailMarketing(p);
  const campagnaPubblicitaria = pianoCampagnaPubblicitaria(p);
  // LE CAMPAGNE (01/10/2026): Google ha le sezioni fisse dell'annuncio;
  // Meta e LinkedIn la tabella degli annunci, con periodo e obiettivo
  const campagnaGoogle = campagnaPubblicitaria && pianoCampagnaGoogle(p);
  const campagnaSocial = campagnaPubblicitaria && !campagnaGoogle;
  // L'EMAIL MARKETING (01/10/2026): Mese, Argomento, Testo, Stato, Note —
  // niente giorno, materiale, tipologia o canali
  const email = emailMarketing;
  // IL PED SOCIAL (01/10/2026): Tipologia e Canali vengono PRIMA del
  // contenuto, perché ogni canale scelto ha il suo testo
  const social = !blog && !email && !campagnaPubblicitaria;
  // i canali che hanno senso: Meta = Facebook e Instagram, LinkedIn = LinkedIn
  const canaliPiano = campagnaSocial
    ? /linkedin/i.test(p.servizioNome)
      ? ["LinkedIn"]
      : ["Facebook", "Instagram"]
    : CANALI;
  // le sezioni fisse della campagna Google si preparano da sole
  useEffect(() => {
    if (campagnaGoogle) assicuraSezioniCampagna(p.id);
  }, [campagnaGoogle, p.id, p.righe.length]);
  const lavori = useLavori();
  const giro: Lavoro | undefined = lavori.find((l) => l.id === p.lavoroId);
  // LE MODIFICHE DOPO L'OK (01/10/2026): gli step duplicati in calendario
  // a partire da un contenuto di questo piano, riga per riga. Sono le
  // rilavorazioni chieste dopo l'approvazione: la riga resta «Pubblicato»,
  // ma la sua storia si vede qui.
  const modifichePerRiga = new Map<string, StepProgetto[]>();
  for (const sez of giro?.sezioni ?? [])
    for (const st of sez.step)
      if (st.rigaPianoOrigine)
        modifichePerRiga.set(st.rigaPianoOrigine, [
          ...(modifichePerRiga.get(st.rigaPianoOrigine) ?? []),
          st,
        ]);
  // dal 01/10/2026 le modifiche sono copie dell'impegno «Piano approvato»
  const modifichePiano =
    modifichePerRiga.get(`${STEP_PIANO_OK}:${p.id}`) ?? [];
  const [noteCliente, setNoteCliente] = useState(p.noteCliente ?? "");
  const chiSei = useChiSei();
  // cosa è successo all'OK: quante righe sono finite in calendario
  const [esitoOk, setEsitoOk] = useState<string | null>(null);
  // Le voci della tendina «Argomento» vengono dall'anagrafica di Super Admin
  // (29/09/2026). Dal 12/10/2026 sono PER CLIENTE: si vedono SOLO quelle
  // del cliente di questo piano («ogni cliente vedrà solo i suoi e basta»).
  const argomenti = argomentiPerCliente(useArgomentiPiano(), p.clienteId);
  // la tendina si allarga sulla voce più lunga (in anagrafica o già scritta
  // su una riga): aggiungendo in Super Admin un argomento lungo, si legge
  // per intero senza toccare il codice. Mai più stretta di prima (10.5rem).
  const voceLunga = Math.max(
    0,
    ...argomenti.map((a) => a.length),
    ...p.righe.map((r) => r.argomento?.length ?? 0),
  );
  // (una lettera media è circa 3/4 di uno zero, che è l'unità «ch»)
  const larghezzaArgomento = `max(10.5rem, calc(${Math.ceil(voceLunga * 0.75)}ch + 2.5rem))`;

  // CHI VA AVVISATO quando il piano si chiude (accettato o da rivedere):
  // gli AMMINISTRATORI, gli OPERATIVI del giro — sono loro che si ritrovano
  // i contenuti in calendario — e chi il piano l'aveva preparato. Chi preme
  // il pulsante no: il resoconto ce l'ha già davanti.
  const team = useTeam();
  const avvisa = (testo: string) => {
    const perIds = [
      ...new Set([
        ...team.filter((x) => x.ruolo === "admin").map((x) => x.id),
        ...(giro?.assegnatiA ?? []),
        ...(p.creatoDaId ? [p.creatoDaId] : []),
      ]),
    ].filter((id) => id && id !== chiSei?.id);
    if (perIds.length === 0) return;
    addNotifica({
      tipo: "task",
      testo,
      daNome: chiSei?.nome,
      perIds,
      href: `/piani?apri=${p.id}`,
    });
  };

  // L'OK DEL CLIENTE (01/10/2026): timbra il piano e mette in calendario
  // UN impegno «Piano approvato», già fatto, col tempo che ci è voluto —
  // per questo prima si chiede il tempo (vedi piano-calendario.ts).
  const [chiediTempoOk, setChiediTempoOk] = useState(false);
  const [tempoOk, setTempoOk] = useState(-1);
  const arrivatoOk = () => {
    if (tempoOk < 0) return;
    approvaEManda(p.id, p.lavoroId, {
      minuti: tempoOk,
      daId: chiSei?.id,
      daNome: chiSei?.nome,
    });
    // LA CAMPANA DOPO L'OK (28/08/2026, richiesta utente)
    avvisa(`${p.clienteNome}: il piano di ${p.servizioNome} è approvato`);
    setChiediTempoOk(false);
    setEsitoOk(
      `«Piano approvato» è in calendario come fatto${tempoOk > 0 ? `, ${oreMinuti(tempoOk)}` : ""}`,
    );
  };

  const set = (rigaId: string, patch: Partial<RigaPiano>) =>
    updateRigaPiano(p.id, rigaId, patch);

  // LA CELLA DEI CANALI: pillole accese/spente
  const cellaCanali = (r: RigaPiano) => (
    <div className="flex min-w-[9.5rem] flex-wrap gap-1">
      {canaliPiano.map((c) => {
        const on = (r.canali ?? []).includes(c);
        return (
          <button
            key={c}
            type="button"
            onClick={() =>
              set(r.id, {
                canali: on
                  ? (r.canali ?? []).filter((x) => x !== c)
                  : [...(r.canali ?? []), c],
              })
            }
            className={cn(
              "rounded-full border px-1 py-px text-[9px] font-medium",
              on
                ? "border-slate-900 bg-slate-900 text-white"
                : "border-slate-200 bg-white text-slate-500",
            )}
          >
            {c}
          </button>
        );
      })}
    </div>
  );

  // LE CELLE STATO E NOTE (01/10/2026): uguali nella tabella dei contenuti
  // e in quella delle sezioni della campagna Google.
  const cellaStato = (r: RigaPiano) => (
    <>
        <select
          value={r.stato}
          onChange={(e) =>
            set(r.id, {
              stato: e.target.value as RigaPiano["stato"],
              ...(e.target.value === "pubblicato"
                ? { pubblicatoAt: new Date().toISOString() }
                : {}),
              ...(e.target.value === "programmato"
                ? { programmatoAt: new Date().toISOString() }
                : {}),
            })
          }
          className={cn(
            "w-full min-w-[6.5rem] rounded-full border-0 px-1.5 py-0.5 text-[9px] font-medium",
            STATO_RIGA_BADGE[r.stato],
          )}
        >
          {STATI_RIGA.map((s) => (
            <option key={s} value={s}>
              {STATO_RIGA_LABELS[s]}
            </option>
          ))}
        </select>
        {/* la spunta arrivata dal modulo online del cliente */}
        {r.approvataDalCliente === true && (
          <span className="mt-0.5 block text-[9px] font-medium text-emerald-700">
            ✓ ok del cliente
          </span>
        )}
        {r.approvataDalCliente === false && (
          <span className="mt-0.5 block text-[9px] font-medium text-red-600">
            ✗ no del cliente
          </span>
        )}
        {(modifichePerRiga.get(r.id)?.length ?? 0) > 0 && (
          <span
            className="mt-0.5 block cursor-help text-[9px] font-medium text-violet-700"
            title={(modifichePerRiga.get(r.id) ?? [])
              .map(
                (st) =>
                  `${st.quando ? new Date(st.quando).toLocaleDateString("it-IT") : "senza data"} — ${[st.motivoTipo, st.motivo].filter(Boolean).join(" · ") || "senza motivo"}${st.fatto ? " (fatta)" : " (da fare)"}`,
              )
              .join("\n")}
          >
            ↻ {modifichePerRiga.get(r.id)!.length === 1
              ? "1 modifica dopo l'ok"
              : `${modifichePerRiga.get(r.id)!.length} modifiche dopo l'ok`}
          </span>
        )}
    </>
  );
  const cellaNote = (r: RigaPiano) => (
    <>
        {/* va a capo e cresce col testo: prima era una riga sola
            e le note lunghe non si leggevano */}
        <textarea
          value={r.note ?? ""}
          onChange={(e) =>
            set(r.id, { note: e.target.value || undefined })
          }
          rows={2}
          placeholder="note"
          className="input min-h-[3.2em] min-w-[13rem] resize-y px-1 py-0.5 text-[10px] leading-snug [field-sizing:content]"
        />
        {/* Le note le scriviamo noi oppure ce le rimanda il
            cliente: stessa colonna, il colore dice da chi arriva. */}
        {r.noteCliente && (
          <span className="mt-0.5 block rounded bg-amber-50 px-1 py-0.5 text-[9px] leading-snug text-amber-800">
            Cliente: {r.noteCliente}
          </span>
        )}
    </>
  );

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h1 className="flex flex-wrap items-center gap-2 text-xl font-semibold text-slate-900">
            <CalendarRange className="h-5 w-5" />
            {/* SOLO «Piano» (01/09/2026): da quando il mese lo decide chi
                lavora e non più il CRM, «Piano di settembre» dichiarava una
                cosa che nessuno aveva stabilito. Cliente e servizio stanno
                qui sotto e bastano a capire di quale piano si parla. */}
            {blog
              ? "Piano del blog"
              : campagnaPubblicitaria
                ? "Piano della campagna"
                : "Piano"}
            <span
              className={cn(
                "rounded-full px-2 py-0.5 text-xs font-medium",
                STATO_PIANO_BADGE[p.stato],
              )}
            >
              {STATO_PIANO_LABELS[p.stato]}
            </span>
          </h1>
          <p className="text-sm text-slate-500">
            {p.clienteNome} · {p.servizioNome}
          </p>
          {/* L'OBIETTIVO (dal PED aziendale): perché si pubblica quello che
              c'è nelle righe. Si scrive una volta e resta sul piano. */}
          <input
            defaultValue={p.obiettivo ?? ""}
            onBlur={(e) =>
              updatePiano(p.id, { obiettivo: e.target.value.trim() || undefined })
            }
            placeholder="Obiettivo: lead generation, visibilità…"
            className="mt-1 w-full max-w-md rounded-md border border-slate-200 bg-white px-2 py-1 text-xs text-slate-700"
          />
          {/* LA CAMPAGNA ESTERNA (27/08/2026): mail marketing/newsletter si
              fanno su Brevo o altri portali — qui si incolla il link della
              campagna, così anche riaprendo un piano salvato la si ritrova
              con un click. Va bene qualsiasi indirizzo del portale.
              Dal 01/10/2026 compare SOLO sui piani di Email Marketing e
              delle campagne pubblicitarie (Google Ads, Meta, LinkedIn):
              sugli altri non serve e confondeva. */}
          {(emailMarketing || campagnaPubblicitaria) && (
          <div className="mt-1 flex w-full max-w-md items-center gap-1.5">
            <Link2 className="h-3.5 w-3.5 shrink-0 text-slate-400" />
            <input
              defaultValue={p.linkCampagna ?? ""}
              onBlur={(e) => {
                const v = e.target.value.trim();
                // incollato senza protocollo? si aggiusta da sé
                const link =
                  v && !/^https?:\/\//i.test(v) ? `https://${v}` : v;
                if (link !== v) e.target.value = link;
                updatePiano(p.id, { linkCampagna: link || undefined });
              }}
              placeholder={
                emailMarketing
                  ? "Campagna email: incolla il link (Brevo, Mailchimp…)"
                  : "Campagna pubblicitaria: incolla il link (Google Ads, Meta, LinkedIn…)"
              }
              className="w-full rounded-md border border-slate-200 bg-white px-2 py-1 text-xs text-slate-700"
            />
            {p.linkCampagna && (
              <a
                href={p.linkCampagna}
                target="_blank"
                rel="noopener noreferrer"
                title="Apri la campagna sul portale esterno"
                className="inline-flex shrink-0 items-center gap-1 rounded-md border border-slate-200 bg-white px-2 py-1 text-xs font-medium text-blue-700 hover:bg-blue-50"
              >
                <ExternalLink className="h-3 w-3" /> Apri
              </a>
            )}
          </div>
          )}
        </div>
        <Link
          href="/piani"
          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-1.5 text-sm font-medium text-slate-600 hover:bg-slate-50"
        >
          <ArrowLeft className="h-4 w-4" /> Torna all&apos;elenco
        </Link>
      </div>

      {/* LE TAPPE, quelle vere del giro: si vedono quando ci sono (il mese
          di avvio e le campagne non le hanno: il loro piano è senza gabbie). */}
      {/* AZIONI del giro col cliente */}
      <div className="flex flex-wrap items-center gap-2">
        {!campagnaGoogle && (
        <button
          type="button"
          onClick={() => addRigaPiano(p.id)}
          className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-blue-700"
        >
          <Plus className="h-3.5 w-3.5" />{" "}
          {campagnaSocial ? "Aggiungi annuncio" : "Aggiungi riga"}
        </button>
        )}
        {/* Il PDF da mandare al cliente: stessa tabella, più le caselle da
            spuntare riga per riga e quella finale su tutto il piano. */}
        <a
          href={`/stampa-piano?id=${p.id}`}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
        >
          <FileDown className="h-3.5 w-3.5" /> Scarica PDF
        </a>
        {/* L'Excel per chi preferisce rispondere scrivendo nel file: uguale
            al PDF ma protetto, con libere solo le colonne del cliente. */}
        <ScaricaExcel piano={p} />
        {/* IL LINK UNIVOCO (24/08/2026): il cliente risponde online, senza
            Excel — le risposte arrivano da sole nel piano */}
        <LinkCliente piano={p} />
        {/* 01/10/2026: prepara la mail e la apre in Outlook */}
        <MandaAlCliente piano={p} blog={blog} />
        {p.stato !== "bozza" && !pianoOk(p) && (
          <>
            <button
              type="button"
              onClick={() => {
                setTempoOk(-1);
                setChiediTempoOk((v) => !v);
              }}
              className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-1.5 text-xs font-medium text-emerald-700 hover:bg-emerald-100"
            >
              <Check className="h-3.5 w-3.5" /> È arrivato l&apos;OK
            </button>
            <button
              type="button"
              onClick={() => {
                segnaDaRivedere(p.id, noteCliente || undefined);
                avvisa(
                  `${p.clienteNome}: il cliente ha chiesto modifiche al piano di ${p.servizioNome}`,
                );
              }}
              className="inline-flex items-center gap-1.5 rounded-lg border border-amber-200 bg-amber-50 px-3 py-1.5 text-xs font-medium text-amber-800 hover:bg-amber-100"
            >
              <Undo2 className="h-3.5 w-3.5" /> Chiede modifiche
            </button>
          </>
        )}
        {p.inviatoAt && (
          <span className="text-[11px] text-slate-400">
            mandato il {fmt(p.inviatoAt)}
            {p.giriDiModifiche > 0 && ` · ${p.giriDiModifiche} giri di modifiche`}
            {pianoOk(p) && p.approvatoAt && ` · approvato il ${fmt(p.approvatoAt)}`}
          </span>
        )}
      </div>
      {/* IL TEMPO DEL PIANO: si chiede prima di chiudere (01/10/2026) */}
      {chiediTempoOk && !pianoOk(p) && (
        <div className="flex flex-wrap items-center gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs text-emerald-900">
          <span className="font-semibold">
            Quanto tempo ci è voluto per questo piano?
          </span>
          <select
            autoFocus
            value={tempoOk}
            onChange={(e) => setTempoOk(Number(e.target.value))}
            aria-label="Tempo impiegato per il piano"
            className="rounded-md border border-slate-300 bg-white px-1.5 py-1 text-xs"
          >
            <option value={-1} disabled>
              — scegli —
            </option>
            {TEMPI_PIANO.map((m) => (
              <option key={m} value={m}>
                {m === 0 ? "nessun tempo" : oreMinuti(m)}
              </option>
            ))}
          </select>
          <button
            type="button"
            disabled={tempoOk < 0}
            onClick={arrivatoOk}
            title={tempoOk < 0 ? "Scegli prima il tempo" : "Il piano è approvato"}
            className="rounded-md bg-emerald-600 px-2.5 py-1 font-medium text-white hover:bg-emerald-700 disabled:cursor-not-allowed disabled:opacity-40"
          >
            Conferma l&apos;OK
          </button>
          <button
            type="button"
            onClick={() => setChiediTempoOk(false)}
            className="rounded-md px-2 py-1 font-medium text-slate-500 hover:bg-white"
          >
            Annulla
          </button>
        </div>
      )}
      {esitoOk && (
        <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs text-emerald-800">
          ✓ Piano approvato: {esitoOk}.
        </div>
      )}
      {/* LE MODIFICHE DOPO L'OK (01/10/2026): le copie dell'impegno «Piano
          approvato» fatte con «Duplica» in calendario, col loro motivo */}
      {modifichePiano.length > 0 && (
        <div
          className="cursor-help text-[11px] font-medium text-violet-700"
          title={modifichePiano
            .map(
              (st) =>
                `${st.quando ? new Date(st.quando).toLocaleDateString("it-IT") : "senza data"} — ${[st.motivoTipo, st.motivo].filter(Boolean).join(" · ") || "senza motivo"}${st.fatto ? " (fatta)" : " (da fare)"}`,
            )
            .join("\n")}
        >
          ↻{" "}
          {modifichePiano.length === 1
            ? "1 modifica dopo l'ok"
            : `${modifichePiano.length} modifiche dopo l'ok`}
          :{" "}
          {modifichePiano
            .map((st) => st.motivoTipo || st.motivo || "senza motivo")
            .join(" · ")}
        </div>
      )}

      {/* LA RISPOSTA ONLINE DEL CLIENTE: firma + conteggi delle spunte */}
      {p.rispostaAt && !pianoOk(p) && (
        <div className="rounded-lg border border-blue-200 bg-blue-50 px-3 py-2 text-xs text-blue-900">
          💬 <strong>Il cliente ha risposto online</strong> il{" "}
          {new Date(p.rispostaAt).toLocaleString("it-IT", {
            day: "2-digit",
            month: "2-digit",
            year: "numeric",
            hour: "2-digit",
            minute: "2-digit",
          })}{" "}
          {p.firmaCliente ? ` — firma «${p.firmaCliente}»` : ""} ·{" "}
          {p.righe.filter((r) => r.approvataDalCliente === true).length} OK ·{" "}
          {p.righe.filter((r) => r.approvataDalCliente === false).length} da
          rivedere. Controlla le righe e premi «È arrivato l&apos;OK» oppure
          «Chiede modifiche».
        </div>
      )}
      {/* gli indicatori che stavano in coda alla riga delle azioni */}
      <div className="flex flex-wrap items-center gap-2">
        {!pianoOk(p) && righeDaApprovare(p) > 0 && (
          <span className="text-[11px] font-medium text-amber-700">
            {righeDaApprovare(p) === 1
              ? `1 ${campagnaGoogle ? "sezione" : "riga"} in attesa di ok`
              : `${righeDaApprovare(p)} ${campagnaGoogle ? "sezioni" : "righe"} in attesa di ok`}
          </span>
        )}
      </div>

      {/* LE IMPOSTAZIONI DELLA CAMPAGNA (01/10/2026): Google, Meta, LinkedIn */}
      {campagnaPubblicitaria && <ImpostazioniCampagnaBox piano={p} />}

      {/* LA CAMPAGNA GOOGLE: una riga per sezione fissa dell'annuncio.
          Altrimenti LA TABELLA — colonne del file dell'utente, senza i
          doppioni; scorre in orizzontale, la pagina non si allarga. */}
      {campagnaGoogle ? (
        <SezioniCampagnaGoogle
          piano={p}
          cellaStato={cellaStato}
          cellaNote={cellaNote}
        />
      ) : (
      <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
        {/* 29/09/2026: Argomento e Note più larghi, e i campi di testo
            crescono col testo (field-sizing) invece di tagliarlo */}
        <table className="w-full min-w-[1100px] text-[10px]">
          <thead className="bg-slate-50 text-[9px] uppercase tracking-wide text-slate-400">
            <tr>
              <th className="w-[68px] px-1.5 py-1 text-left font-medium">
                {campagnaSocial ? "Periodo" : email ? "Mese" : "Giorno"}
              </th>
              <th className="w-36 px-1.5 py-1 text-left font-medium">
                {campagnaSocial ? "Obiettivo" : "Argomento"}
              </th>
              {social && (
                <>
                  <th className="w-24 px-1.5 py-1 text-left font-medium">Tipologia</th>
                  <th className="w-28 px-1.5 py-1 text-left font-medium">Canali</th>
                </>
              )}
              <th className="px-1.5 py-1 text-left font-medium">
                {blog ? "Articolo" : campagnaSocial || email ? "Testo" : "Contenuto"}
              </th>
              {!email && (
                <th className="w-32 px-1.5 py-1 text-left font-medium">Materiale</th>
              )}
              {blog ? (
                <th className="w-44 px-1.5 py-1 text-left font-medium">
                  Link articolo
                </th>
              ) : email || social ? null : (
                <th className="w-28 px-1.5 py-1 text-left font-medium">Canali</th>
              )}
              <th className="w-24 px-1.5 py-1 text-left font-medium">Stato</th>
              <th className="w-56 px-1.5 py-1 text-left font-medium">Note</th>
              <th className="w-6 px-1 py-1" />
            </tr>
          </thead>
          <tbody>
            {p.righe.length === 0 && (
              <tr>
                <td
                  colSpan={email ? 6 : blog || campagnaSocial ? 8 : 9}
                  className="px-3 py-8 text-center text-slate-400"
                >
                  Piano vuoto: aggiungi la prima riga.
                </td>
              </tr>
            )}
            {p.righe.map((r) => (
              <tr key={r.id} className="border-t border-slate-100 align-top">
                <td className="px-1.5 py-1">
                  {email ? (
                    /* l'Email Marketing va per MESE, non per giorno */
                    <input
                      type="month"
                      value={perInput(r.data).slice(0, 7)}
                      onChange={(e) =>
                        set(r.id, {
                          data: e.target.value
                            ? new Date(`${e.target.value}-01T12:00:00`).toISOString()
                            : undefined,
                        })
                      }
                      className="input min-w-[8.5rem] px-1 py-0.5 text-[10px]"
                    />
                  ) : (
                  <>
                  {/* il giorno della settimana non si scrive: si ricava */}
                  <input
                    type="date"
                    value={perInput(r.data)}
                    onChange={(e) =>
                      set(r.id, {
                        data: e.target.value
                          ? new Date(e.target.value).toISOString()
                          : undefined,
                      })
                    }
                    className="input px-1 py-0.5 text-[10px]"
                  />
                  {campagnaSocial ? (
                    /* il periodo dell'annuncio: dal … al … (blocco 64) */
                    <input
                      type="date"
                      value={perInput(r.dataFine)}
                      min={perInput(r.data)}
                      onChange={(e) =>
                        set(r.id, {
                          dataFine: e.target.value
                            ? new Date(e.target.value).toISOString()
                            : undefined,
                        })
                      }
                      aria-label="Fine del periodo"
                      title="Fine del periodo"
                      className="input mt-0.5 px-1 py-0.5 text-[10px]"
                    />
                  ) : (
                    r.data && (
                      <span className="mt-0.5 block text-[10px] uppercase text-slate-400">
                        {new Date(r.data).toLocaleDateString("it-IT", {
                          weekday: "short",
                        })}
                      </span>
                    )
                  )}
                  </>
                  )}
                </td>
                <td className="px-1.5 py-1">
                  {/* le voci vengono da Super Admin › Argomenti piano; una
                      voce scritta prima e poi tolta dall'anagrafica resta
                      visibile su questa riga */}
                  {campagnaSocial ? (
                    /* l'OBIETTIVO dell'annuncio: scrittura libera, con i
                       suggerimenti più comuni */
                    <input
                      list="obiettivi-annuncio"
                      value={r.argomento ?? ""}
                      onChange={(e) =>
                        set(r.id, { argomento: e.target.value || undefined })
                      }
                      placeholder="es. Follower"
                      className="input min-w-[9rem] px-1 py-0.5 text-[10px]"
                    />
                  ) : (
                  <select
                    value={r.argomento ?? ""}
                    onChange={(e) =>
                      set(r.id, { argomento: e.target.value || undefined })
                    }
                    title={r.argomento}
                    style={{ minWidth: larghezzaArgomento }}
                    className="input px-1 py-0.5 text-[10px]"
                  >
                    <option value="">
                      {argomenti.length > 0
                        ? "—"
                        : "— nessun argomento per questo cliente —"}
                    </option>
                    {r.argomento && !argomenti.includes(r.argomento) && (
                      <option value={r.argomento}>{r.argomento}</option>
                    )}
                    {argomenti.map((a) => (
                      <option key={a} value={a}>
                        {a}
                      </option>
                    ))}
                  </select>
                  )}
                </td>
                {social && (
                  <>
                    <td className="px-1.5 py-1">
                      <select
                        value={r.tipologia ?? ""}
                        onChange={(e) =>
                          set(r.id, { tipologia: e.target.value || undefined })
                        }
                        className="input min-w-[7.5rem] px-1 py-0.5 text-[10px]"
                      >
                        <option value="">—</option>
                        {/* una tipologia tolta (Blog, Video…) resta leggibile
                            sulla riga che l'aveva già */}
                        {r.tipologia && !TIPOLOGIE_POST.includes(r.tipologia) && (
                          <option value={r.tipologia}>{r.tipologia}</option>
                        )}
                        {TIPOLOGIE_POST.map((t) => (
                          <option key={t} value={t}>
                            {t}
                          </option>
                        ))}
                      </select>
                    </td>
                    <td className="px-1.5 py-1">{cellaCanali(r)}</td>
                  </>
                )}
                <td className="px-1.5 py-1">
                  {blog ? (
                    /* L'ARTICOLO FORMATTATO (01/10/2026): titolo,
                       sottotitoli e testo nella stessa casella */
                    <EditorArticolo
                      valore={r.contenuto}
                      onCambia={(html) => set(r.id, { contenuto: html })}
                    />
                  ) : social && (r.canali ?? []).length > 0 ? (
                    /* UN TESTO PER CANALE (01/10/2026): una casella per ogni
                       canale scelto, una sotto l'altra, tutte visibili */
                    <div className="flex min-w-[17rem] flex-col gap-1">
                      {/* nell'ordine fisso dei canali, non in quello dei clic */}
                      {canaliInOrdine(r).map((c) => (
                        <div key={c}>
                          <span
                            className={cn(
                              "mb-px inline-block rounded px-1 text-[9px] font-semibold",
                              COLORE_CANALE[c] ?? COLORE_CANALE_ALTRO,
                            )}
                          >
                            {c}
                          </span>
                          <textarea
                            value={testoDelCanale(r, c)}
                            onChange={(e) =>
                              set(r.id, {
                                varianti: { ...(r.varianti ?? {}), [c]: e.target.value },
                              })
                            }
                            placeholder={`Il testo per ${c}…`}
                            className="input block min-h-[3.2em] w-full resize-y px-1 py-0.5 text-[10px] leading-snug [field-sizing:content]"
                          />
                        </div>
                      ))}
                    </div>
                  ) : (
                  /* UN contenuto solo: le righe senza canali, e gli altri piani */
                  <textarea
                    value={r.contenuto ?? ""}
                    onChange={(e) =>
                      set(r.id, { contenuto: e.target.value || undefined })
                    }
                    rows={blog || campagnaSocial || email ? 6 : 2}
                    placeholder={
                      blog
                        ? "Il titolo sulla prima riga, poi il testo dell'articolo…"
                        : campagnaSocial
                          ? "Il testo dell'annuncio…"
                          : email
                            ? "Il testo della mail…"
                            : "Il testo del contenuto…"
                    }
                    className={cn(
                      "input resize-y px-1 py-0.5 text-[10px] leading-snug [field-sizing:content]",
                      blog || campagnaSocial || email
                        ? "max-h-[32rem] min-h-[9em] min-w-[26rem]"
                        : "min-h-[3.2em] min-w-[15rem]",
                    )}
                  />
                  )}
                </td>
                {!email && (
                <td className="px-1.5 py-1">
                  {/* SOLO LINK: il materiale sta su SharePoint, dentro al CRM
                      non entra nessun file. Dal 25/08/2026 le immagini possono
                      essere PIÙ D'UNA (caroselli) e si vedono IN ANTEPRIMA
                      QUI nella riga; «scegli» apre la cartella del cliente.
                      La prima resta specchiata in linkMedia/nomeMedia. */}
                  <CellaMateriale
                    riga={r}
                    cliente={p.clienteNome}
                    clienteId={p.clienteId}
                    onCambia={(patch) => set(r.id, patch)}
                  />
                </td>
                )}
                {blog ? (
                <td className="px-1.5 py-1">
                  {/* dove sta l'articolo una volta pubblicato */}
                  <input
                    type="url"
                    value={r.url ?? ""}
                    onChange={(e) =>
                      set(r.id, { url: e.target.value.trim() || undefined })
                    }
                    placeholder="https://…"
                    className="input min-w-[10rem] px-1 py-0.5 text-[10px]"
                  />
                  {r.url && (
                    <a
                      href={r.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="mt-0.5 inline-flex items-center gap-0.5 text-[10px] font-medium text-blue-700 hover:underline"
                    >
                      <ExternalLink className="h-3 w-3" /> apri
                    </a>
                  )}
                </td>
                ) : email || social ? null : (
                <td className="px-1.5 py-1">{cellaCanali(r)}</td>
                )}
                <td className="px-1.5 py-1">
                  {cellaStato(r)}
                </td>
                <td className="px-1.5 py-1">
                  {cellaNote(r)}
                </td>
                <td className="px-1 py-1.5">
                  <button
                    type="button"
                    onClick={() => removeRigaPiano(p.id, r.id)}
                    aria-label="Togli la riga"
                    title="Togli la riga"
                    className="rounded p-1 text-slate-300 hover:bg-red-50 hover:text-red-600"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        <datalist id="obiettivi-annuncio">
          {OBIETTIVI_ANNUNCIO.map((o) => (
            <option key={o} value={o} />
          ))}
        </datalist>
      </div>
      )}

      {/* Le anteprime dei contenuti stanno DENTRO le righe (25/08/2026, su
          richiesta dell'utente): la galleria della cartella SharePoint si
          apre come SELETTORE dal pulsante «scegli» di ogni riga. */}

      {/* Nota generale del cliente */}
      <label className="block">
        <span className="mb-1 block text-xs font-medium text-slate-500">
          Osservazioni del cliente su tutto il piano
        </span>
        <textarea
          value={noteCliente}
          onChange={(e) => setNoteCliente(e.target.value)}
          onBlur={() =>
            updatePiano(p.id, { noteCliente: noteCliente || undefined })
          }
          rows={2}
          placeholder="Quello che ci ha scritto rispondendo…"
          className="input resize-none text-xs"
        />
      </label>
    </div>
  );
}

// ── LA CELLA «MATERIALE»: le anteprime DENTRO la riga (25/08/2026) ──────
// Ogni riga mostra le miniature delle sue immagini (una o più: caroselli).
// «scegli» apre la cartella SharePoint del cliente come SELETTORE: un
// click sull'immagine e si aggancia alla riga. «link» aggiunge una voce
// a mano (per file fuori dalla cartella). La PRIMA immagine si specchia
// in linkMedia/nomeMedia, così PDF, Excel e report funzionano come prima.
function CellaMateriale({
  riga,
  cliente,
  clienteId,
  onCambia,
}: {
  riga: RigaPiano;
  cliente: string;
  /** l'azienda: la sua cartella SharePoint collegata (13/10/2026) */
  clienteId?: string;
  onCambia: (patch: Partial<RigaPiano>) => void;
}) {
  // qui NON si filtrano i link vuoti: la voce a mano è vuota finché non
  // ci si incolla il link
  const lista =
    riga.media ??
    (riga.linkMedia
      ? [{ link: riga.linkMedia, nome: riga.nomeMedia }]
      : []);
  const [scegli, setScegli] = useState(false);
  const scrivi = (nuova: { link: string; nome?: string }[]) => {
    const prima = nuova.find((m) => m.link);
    onCambia({
      media: nuova.length > 0 ? nuova : undefined,
      linkMedia: prima?.link || undefined,
      nomeMedia: prima?.nome || undefined,
    });
  };
  const aggiorna = (i: number, patch: { link?: string; nome?: string }) =>
    scrivi(lista.map((m, j) => (j === i ? { ...m, ...patch } : m)));

  return (
    <div className="space-y-1">
      {lista.length > 0 && (
        <div className="flex flex-wrap gap-1">
          {lista.map((m, i) => (
            <MiniMateriale
              key={i}
              m={m}
              onAggiorna={(patch) => aggiorna(i, patch)}
              onTogli={() => scrivi(lista.filter((_, j) => j !== i))}
            />
          ))}
        </div>
      )}
      <div className="flex flex-wrap items-center gap-1.5">
        <button
          type="button"
          onClick={() => setScegli(true)}
          title="Scegli le immagini dalla cartella SharePoint del cliente"
          className="inline-flex items-center gap-0.5 text-[10px] font-medium text-blue-700 hover:underline"
        >
          <ImageIcon className="h-3 w-3" /> scegli
        </button>
        <button
          type="button"
          onClick={() => scrivi([...lista, { link: "" }])}
          title="Aggiungi un link a mano (file fuori dalla cartella)"
          className="inline-flex items-center gap-0.5 text-[10px] font-medium text-slate-500 hover:underline"
        >
          <Plus className="h-3 w-3" /> link
        </button>
      </div>
      {scegli && (
        <ScegliMateriale
          cliente={cliente}
          clienteId={clienteId}
          scelte={lista.filter((m) => m.link).length}
          onAggiungi={(m) => scrivi([...lista, m])}
          onChiudi={() => setScegli(false)}
        />
      )}
    </div>
  );
}

/** Una singola immagine della riga: miniatura (o input a mano) + X. */
function MiniMateriale({
  m,
  onAggiorna,
  onTogli,
}: {
  m: { link: string; nome?: string };
  onAggiorna: (patch: { link?: string; nome?: string }) => void;
  onTogli: () => void;
}) {
  const [rotta, setRotta] = useState(false);
  // voce a mano ancora vuota: gli input di link e nome
  if (!m.link) {
    return (
      <div className="w-full rounded border border-slate-100 p-0.5">
        <div className="flex items-center gap-0.5">
          <input
            value={m.link}
            onChange={(e) => onAggiorna({ link: e.target.value })}
            placeholder="Incolla il link SharePoint"
            className="input min-w-0 flex-1 px-1 py-0.5 text-[10px]"
          />
          <button
            type="button"
            onClick={onTogli}
            aria-label="Togli"
            className="shrink-0 rounded p-0.5 text-slate-300 hover:bg-red-50 hover:text-red-600"
          >
            <X className="h-3 w-3" />
          </button>
        </div>
        <input
          value={m.nome ?? ""}
          onChange={(e) => onAggiorna({ nome: e.target.value || undefined })}
          placeholder="nome del file"
          className="input mt-0.5 min-w-0 w-full px-1 py-0.5 text-[10px]"
        />
      </div>
    );
  }
  return (
    <span className="relative inline-block pr-1 pt-1">
      {rotta ? (
        <a
          href={m.link}
          target="_blank"
          rel="noopener noreferrer"
          title={m.nome || m.link}
          className="inline-flex max-w-[7rem] items-center gap-0.5 truncate rounded border border-slate-200 px-1 py-0.5 text-[9px] font-medium text-blue-700 hover:underline"
        >
          <ExternalLink className="h-2.5 w-2.5 shrink-0" />
          {m.nome || "apri"}
        </a>
      ) : (
        <a
          href={m.link}
          target="_blank"
          rel="noopener noreferrer"
          title={m.nome || m.link}
        >
          {/* eslint-disable-next-line @next/next/no-img-element -- miniatura SharePoint a tempo */}
          <img
            src={`/api/archivio/miniatura?link=${encodeURIComponent(m.link)}`}
            alt={m.nome ?? "materiale"}
            loading="lazy"
            onError={() => setRotta(true)}
            className="h-11 w-11 rounded border border-slate-200 bg-slate-50 object-cover"
          />
        </a>
      )}
      <button
        type="button"
        onClick={onTogli}
        aria-label="Togli l'immagine"
        title="Togli l'immagine"
        className="absolute right-0 top-0 grid h-3.5 w-3.5 place-items-center rounded-full bg-red-600 text-white shadow"
      >
        <X className="h-2.5 w-2.5" />
      </button>
    </span>
  );
}

// ── IL SELETTORE DEI CONTENUTI GRAFICI (25/08/2026) ─────────────────────
// La cartella concordata: {cliente}/Condivisa/Piani Mensili/Contenuti
// grafici definitivi piani (c'è nel modello «A) Standard Cliente»). Si
// apre dal pulsante «scegli» della riga: un click su un'immagine e si
// aggancia alla riga (le miniature le fa Microsoft).
type Contenuto = {
  nome: string;
  gruppo?: string;
  miniatura?: string;
  link?: string;
};

function ScegliMateriale({
  cliente,
  clienteId,
  scelte,
  onAggiungi,
  onChiudi,
}: {
  cliente: string;
  clienteId?: string;
  /** quante immagini ha già la riga (per il contatore in fondo) */
  scelte: number;
  onAggiungi: (m: { link: string; nome?: string }) => void;
  onChiudi: () => void;
}) {
  const [stato, setStato] = useState<"carico" | "ok" | "manca">("carico");
  const [errore, setErrore] = useState("");
  const [cartellaUrl, setCartellaUrl] = useState<string | undefined>();
  const [contenuti, setContenuti] = useState<Contenuto[]>([]);
  const [aggiunte, setAggiunte] = useState(0);

  useEffect(() => {
    let vivo = true;
    setStato("carico");
    (async () => {
      try {
        const r = await fetch("/api/archivio/contenuti-piano", {
          method: "POST",
          headers: { "content-type": "application/json" },
          // la cartella collegata all'azienda: la trova anche se il
          // nome è cambiato (13/10/2026)
          body: JSON.stringify({
            cliente,
            cartellaId: getContatto(clienteId)?.cartellaSpId,
          }),
        });
        const j = await r.json();
        if (!vivo) return;
        if (!j.ok) {
          setErrore(j.errore ?? "L'archivio non risponde.");
          setStato("manca");
          return;
        }
        setCartellaUrl(j.cartellaUrl);
        // trovata (anche dal nome): da ora l'azienda se la ricorda
        if (j.cartella) collegaCartellaSp(clienteId, j.cartella);
        setContenuti(j.contenuti ?? []);
        setStato("ok");
      } catch {
        if (vivo) {
          setErrore("L'archivio SharePoint non risponde.");
          setStato("manca");
        }
      }
    })();
    return () => {
      vivo = false;
    };
  }, [cliente, clienteId]);

  const scegli = (c: Contenuto) => {
    if (!c.link) return;
    onAggiungi({ link: c.link, nome: c.nome });
    setAggiunte((n) => n + 1);
  };

  // raggruppati per sottocartella (radice per prima)
  const gruppi = new Map<string, Contenuto[]>();
  for (const c of contenuti) {
    const g = c.gruppo ?? "";
    gruppi.set(g, [...(gruppi.get(g) ?? []), c]);
  }

  return (
    <div
      className="fixed inset-0 z-50 grid place-items-center bg-slate-900/40 p-3"
      onClick={onChiudi}
    >
      <div
        className="max-h-[85vh] w-full max-w-3xl overflow-y-auto rounded-xl border border-slate-200 bg-white p-3 shadow-xl"
        onClick={(e) => e.stopPropagation()}
      >
      <div className="mb-1.5 flex flex-wrap items-center gap-2">
        <p className="flex items-center gap-1.5 text-xs font-semibold text-slate-700">
          <ImageIcon className="h-4 w-4 text-slate-400" /> Scegli il materiale
          <span className="font-normal text-slate-400">
            — dalla cartella SharePoint di {cliente}
          </span>
        </p>
        {cartellaUrl && (
          <a
            href={cartellaUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="ml-auto inline-flex items-center gap-1 text-[11px] font-medium text-blue-700 hover:underline"
          >
            <ExternalLink className="h-3 w-3" /> apri la cartella
          </a>
        )}
        <button
          type="button"
          onClick={onChiudi}
          aria-label="Chiudi"
          className="rounded p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
        >
          <X className="h-4 w-4" />
        </button>
      </div>
      <p className="mb-2 text-[11px] text-slate-400">
        Un click su un&apos;immagine e si aggancia alla riga: per un carosello
        cliccane più d&apos;una, poi «Fatto».
      </p>

      {stato === "carico" && (
        <p className="py-2 text-xs text-slate-400">Leggo l&apos;archivio…</p>
      )}
      {stato === "manca" && (
        <p className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-800">
          ⚠️ {errore} I contenuti si caricano lì: Condivisa → Piani Mensili →
          Contenuti grafici definitivi piani.
        </p>
      )}
      {stato === "ok" && contenuti.length === 0 && (
        <p className="py-2 text-xs text-slate-400">
          La cartella è ancora vuota: quando ci caricate le grafiche
          definitive, le anteprime compaiono qui.
        </p>
      )}
      {stato === "ok" &&
        [...gruppi.entries()].map(([gruppo, voci]) => (
          <div key={gruppo || "(radice)"} className="mt-1.5">
            {gruppo && (
              <p className="mb-1 text-[10px] font-semibold uppercase tracking-wide text-slate-400">
                📁 {gruppo}
              </p>
            )}
            <div className="grid grid-cols-3 gap-2 sm:grid-cols-4 lg:grid-cols-6 xl:grid-cols-8">
              {voci.map((c) => (
                <button
                  key={(c.gruppo ?? "") + c.nome}
                  type="button"
                  onClick={() => scegli(c)}
                  disabled={!c.link}
                  title={`Aggiungi «${c.nome}» alla riga`}
                  className="group overflow-hidden rounded-lg border border-slate-200 text-left hover:border-blue-400 hover:shadow disabled:opacity-50"
                >
                  {c.miniatura ? (
                    // eslint-disable-next-line @next/next/no-img-element -- miniatura Microsoft a tempo, niente ottimizzatore
                    <img
                      src={c.miniatura}
                      alt={c.nome}
                      className="aspect-square w-full bg-slate-50 object-cover"
                    />
                  ) : (
                    <span className="grid aspect-square w-full place-items-center bg-slate-50 px-1 text-center text-[9px] leading-tight text-slate-400">
                      {c.nome}
                    </span>
                  )}
                  <span className="block truncate px-1 py-0.5 text-[9px] text-slate-500">
                    {c.nome}
                  </span>
                </button>
              ))}
            </div>
          </div>
        ))}

      {/* piede: quante ne ha la riga, e chiusura */}
      <div className="mt-3 flex items-center justify-between gap-2 border-t border-slate-100 pt-2">
        <span className="text-[11px] text-slate-500">
          {aggiunte > 0
            ? `${aggiunte} aggiunte ora · la riga ha ${scelte + aggiunte} immagini`
            : scelte > 0
              ? `La riga ha già ${scelte} immagini`
              : "La riga non ha ancora immagini"}
        </span>
        <button
          type="button"
          onClick={onChiudi}
          className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-medium text-white hover:bg-slate-800"
        >
          <Check className="h-3.5 w-3.5" /> Fatto
        </button>
      </div>
      </div>
    </div>
  );
}

// ── IL LINK UNIVOCO PER IL CLIENTE ──────────────────────────────────────
// Al posto dell'Excel: si crea il gettone segreto (una volta per piano),
// si copia il link e si manda via mail. Il cliente risponde nel modulo
// online e le risposte arrivano da sole (avviso «novità» in alto).
function LinkCliente({ piano }: { piano: Piano }) {
  const [copiato, setCopiato] = useState(false);
  const url =
    piano.tokenCliente && typeof window !== "undefined"
      ? `${window.location.origin}/piano-cliente/${piano.tokenCliente}`
      : null;

  if (!piano.tokenCliente) {
    return (
      <button
        type="button"
        onClick={() =>
          updatePiano(piano.id, {
            tokenCliente: crypto.randomUUID().replace(/-/g, ""),
          })
        }
        title="Crea il link univoco: il cliente risponde online, senza Excel"
        className="inline-flex items-center gap-1.5 rounded-lg border border-blue-200 bg-blue-50 px-3 py-1.5 text-xs font-medium text-blue-700 hover:bg-blue-100"
      >
        <Link2 className="h-3.5 w-3.5" /> Crea link cliente
      </button>
    );
  }
  return (
    <button
      type="button"
      onClick={() => {
        if (!url) return;
        void navigator.clipboard?.writeText(url).then(() => {
          setCopiato(true);
          window.setTimeout(() => setCopiato(false), 2500);
        });
      }}
      title={url ?? undefined}
      className="inline-flex items-center gap-1.5 rounded-lg border border-blue-200 bg-blue-50 px-3 py-1.5 text-xs font-medium text-blue-700 hover:bg-blue-100"
    >
      {copiato ? (
        <>
          <Check className="h-3.5 w-3.5" /> Link copiato!
        </>
      ) : (
        <>
          <Copy className="h-3.5 w-3.5" /> Copia link cliente
        </>
      )}
    </button>
  );
}

// ── SALVA IN EXCEL ──────────────────────────────────────────────────────
// Il piano vive nel localStorage, quindi il file lo costruisce il server
// (exceljs, che sa proteggere le celle) partendo dal piano spedito qui.
// Del file scaricato è scrivibile SOLO quello che riguarda il cliente:
// le colonne OK e Note del cliente e il riquadro «Approvo tutto il piano».
function ScaricaExcel({ piano }: { piano: Piano }) {
  const [stato, setStato] = useState<"fermo" | "preparo" | "errore">("fermo");

  const scarica = async () => {
    setStato("preparo");
    try {
      const risposta = await fetch("/api/piani/excel", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(piano),
      });
      if (!risposta.ok) throw new Error(String(risposta.status));
      const blob = await risposta.blob();
      // il nome del file lo decide il server: si legge dall'intestazione
      const disp = risposta.headers.get("Content-Disposition") ?? "";
      const trovato = /filename\*=UTF-8''([^;]+)/.exec(disp);
      const nome = trovato
        ? decodeURIComponent(trovato[1])
        : `Piano ${piano.mese}.xlsx`;
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = nome;
      a.click();
      URL.revokeObjectURL(url);
      setStato("fermo");
    } catch {
      setStato("errore");
    }
  };

  return (
    <button
      type="button"
      onClick={scarica}
      disabled={stato === "preparo"}
      title="Foglio protetto: il cliente può scrivere solo OK e Note"
      className={cn(
        "inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium",
        stato === "errore"
          ? "border-red-200 bg-red-50 text-red-700"
          : "border-slate-300 text-slate-700 hover:bg-slate-50",
        stato === "preparo" && "opacity-60",
      )}
    >
      <FileSpreadsheet className="h-3.5 w-3.5" />
      {stato === "preparo"
        ? "Preparo…"
        : stato === "errore"
          ? "Non sono riuscito: riprova"
          : "Scarica Excel"}
    </button>
  );
}

// ── MANDA AL CLIENTE, DA OUTLOOK (01/10/2026) ───────────────────────────
// Prima il pulsante segnava soltanto «mandato» e la mail si scriveva a
// mano. Ora prepara la mail e la apre nel programma di posta (Outlook):
// destinatario proposto, oggetto, testo col link al modulo online. Chi la
// manda la rilegge e preme Invia — dall'indirizzo project@scalaweb.it,
// che però il CRM NON può imporre: si sceglie in Outlook alla voce «Da».
// Destinatario proposto: il REFERENTE del cliente se ha un'email, se no
// l'email dell'azienda; si può sempre cambiare, qui o in Outlook.
function MandaAlCliente({
  piano: p,
  blog,
}: {
  piano: Piano;
  blog: boolean;
}) {
  const aziende = useContatti();
  const persone = usePersone(p.clienteId);
  const azienda = aziende.find((a) => a.id === p.clienteId);
  const [aperto, setAperto] = useState(false);

  // gli indirizzi possibili, il referente per primo
  const stesso = (x?: string, y?: string) =>
    !!x && !!y && x.trim().toLowerCase() === y.trim().toLowerCase();
  const referente =
    persone.find((x) => x.email && stesso(x.nome, azienda?.nome)) ??
    persone.find((x) => x.email && /referente/i.test(x.ruolo ?? ""));
  const scelte: { email: string; chi: string }[] = [];
  const aggiungi = (email: string | undefined, chi: string) => {
    const e = email?.trim();
    if (e && !scelte.some((s) => stesso(s.email, e))) scelte.push({ email: e, chi });
  };
  if (referente) aggiungi(referente.email, `${referente.nome} (referente)`);
  aggiungi(azienda?.email, "Email dell'azienda");
  for (const x of persone)
    aggiungi(x.email, x.ruolo ? `${x.nome} · ${x.ruolo}` : x.nome);

  const [a, setA] = useState("");
  const apri = () => {
    setA(scelte[0]?.email ?? "");
    setAperto(true);
  };

  const mese = etichettaMese(p.mese);
  // le campagne pubblicitarie non vanno per mese: si parla della campagna
  const campagna = pianoCampagnaPubblicitaria(p);
  const oggetto = blog
    ? `Piano del blog di ${mese} da approvare`
    : campagna
      ? "Piano della campagna da approvare"
      : `Piano di ${mese} da approvare`;

  const manda = () => {
    // il link al modulo online: se non c'è ancora, si crea adesso
    let token = p.tokenCliente;
    if (!token) {
      token = crypto.randomUUID().replace(/-/g, "");
      updatePiano(p.id, { tokenCliente: token });
    }
    const link = `${window.location.origin}/piano-cliente/${token}`;
    const testo = [
      "Buongiorno,",
      "",
      campagna
        ? "le inviamo il piano della campagna da approvare. Può vederlo e rispondere direttamente da qui:"
        : `le inviamo il ${blog ? "piano del blog" : "piano"} di ${mese} da approvare. Può vederlo e rispondere direttamente da qui:`,
      link,
      "",
      "Per ogni riga può indicare SI o NO e lasciare una nota; se va bene tutto, basta «Approvo tutto il piano» in fondo.",
      "Le chiediamo cortesemente di farci avere una risposta entro 5 giorni lavorativi. Trascorso quel termine il piano si intende approvato e le lavorazioni partono come indicato.",
      "",
      "Grazie e buona giornata,",
      "il team Scalaweb",
    ].join("\n");
    window.location.href = `mailto:${encodeURIComponent(a.trim())}?subject=${encodeURIComponent(oggetto)}&body=${encodeURIComponent(testo)}`;
    segnaInviato(p.id);
    setAperto(false);
  };

  return (
    <div className="relative">
      <button
        type="button"
        onClick={() => (aperto ? setAperto(false) : apri())}
        disabled={p.righe.length === 0}
        className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-medium text-white hover:bg-slate-800 disabled:opacity-40"
      >
        <Send className="h-3.5 w-3.5" />
        {p.inviatoAt ? "Manda di nuovo" : "Manda al cliente"}
      </button>
      {aperto && (
        <div className="absolute left-0 top-full z-20 mt-1 w-[22rem] space-y-2 rounded-xl border border-slate-200 bg-white p-3 shadow-lg">
          <p className="text-xs font-semibold text-slate-800">
            Manda il piano da Outlook
          </p>
          <label className="block">
            <span className="mb-0.5 block text-[11px] text-slate-500">A</span>
            <input
              list={`indirizzi-${p.id}`}
              value={a}
              onChange={(e) => setA(e.target.value)}
              placeholder="email del cliente"
              className="input py-1 text-xs"
            />
            <datalist id={`indirizzi-${p.id}`}>
              {scelte.map((s) => (
                <option key={s.email} value={s.email}>
                  {s.chi}
                </option>
              ))}
            </datalist>
          </label>
          {scelte.length === 0 && (
            <p className="text-[11px] text-amber-700">
              Nella scheda del cliente non c&apos;è nessuna email: scrivila qui
              o aggiungila in Outlook.
            </p>
          )}
          <p className="text-[11px] text-slate-500">
            Oggetto: <span className="text-slate-700">{oggetto}</span>
            <br />
            Nel testo c&apos;è il link al modulo online, dove il cliente
            risponde.
          </p>
          <p className="rounded-md bg-amber-50 px-2 py-1.5 text-[11px] text-amber-800">
            In Outlook, alla voce <strong>Da</strong>, scegli{" "}
            <strong>project@scalaweb.it</strong> prima di inviare.
          </p>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={manda}
              className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-medium text-white hover:bg-slate-800"
            >
              <Send className="h-3.5 w-3.5" /> Apri la mail in Outlook
            </button>
            <button
              type="button"
              onClick={() => setAperto(false)}
              className="text-xs text-slate-500 hover:underline"
            >
              Annulla
            </button>
          </div>
          <p className="text-[10px] text-slate-400">
            Il piano risulta «mandato» appena si apre la mail.
          </p>
        </div>
      )}
    </div>
  );
}
