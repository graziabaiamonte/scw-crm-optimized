"use client";

// 🗂️ IL LAVORO SU UN PROGETTO (10/12/2026, richiesta dell'utente: «togliere
// del tutto la sveglia»). Fino a ieri tutto questo stava nella sveglia ⏰ in
// alto a destra, una tendina con i progetti di tutti i clienti. Ora i
// progetti di tutti i clienti si guardano dalla Bacheca, e il lavoro su un
// progetto si fa nella scheda del cliente (linguetta Progetti, a
// fisarmonica) o nel popup del progetto della Bacheca. Il codice è lo
// stesso di prima, diviso in due pezzi riusabili:
//  · `AzioniProgetto` — la nota del progetto, le comunicazioni, «Prepara il
//    report», lo stato (Da fare · In corso · Bloccato · In attesa ·
//    Completato) e la data di consegna;
//  · `DettaglioProgetto` — ore, canone, piano, dati della campagna e le
//    sezioni con gli step: la check-list di avvio è la prima sezione e,
//    finché non è tutta fatta, le altre restano chiuse. Su ogni step si
//    mettono DATA e TEMPO DI REALIZZO (quel tempo è anche la fascia che lo
//    step occupa in calendario), timer, note, e si dice se è fatto o no.
// Colori: 🔴 da programmare · 🟠 programmato · 🟢 fatto.
// Colori: 🔴 da programmare · 🟠 programmato · 🟢 fatto.
import { useRef, useState } from "react";
import Link from "next/link";
import { Lock, CalendarPlus, Check, Trash2, CalendarRange, StickyNote } from "lucide-react";
import { cn } from "@/lib/utils";
import {
  aggiornaStepChiedendo,
  confermaSpostamento,
  quandoLeggibile,
} from "@/components/domanda-ore";
import { PulsanteTimer, PannelloTimer } from "@/components/timer-step";
import { BadgeStepInCorso } from "@/components/badge-step-in-corso";
import { PillolaStatoProgetto } from "@/components/pillola-stato-progetto";
import {
  useTempiStep,
  haTempi,
  timerDi,
  secondiTimer,
} from "@/lib/tempi-step-store";
import { NoteStep } from "@/components/note-step";
import { useRole } from "@/components/role-context";
import {
  DatiCampagnaBox,
  progettoECampagna,
} from "@/components/dati-campagna";
import { eServizioBlog, usePiani, pianoOk } from "@/lib/piani-store";
import { eStepPianoOk } from "@/lib/piano-campagna";
import { getServizioByCodice } from "@/lib/servizi-store";
import { useChiSei } from "@/lib/team-store";
import { IconaNotaPreventivo, IconaNotaProgetto } from "@/components/nota-preventivo-step";
import { IconaComunicazioni } from "@/components/comunicazioni-legate";
import {
  progettoSenzaPiano,
  aggiornaStep,
  togliDalCalendario,
  decidiScadenza,
  stepDi,
  avvioFatto,
  avvioDaChiedere,
  saltaAvvioAltriMesi,
  tieniAvvioOgniMese,
  riapriAvvioDelMese,
  giroDi,
  getLavoro,
  progettoConcluso,
  statoStep,
  minutiProgetto,
  oreMinuti,
  durataStep,
  fuoriScadenza,
  PASSO_MINUTI,
  PALLINO_STEP,
  COLORE_STEP,
  type Lavoro,
  type StepProgetto,
  chiaveStep,
} from "@/lib/lavori-store";

const fmtScadenza = (iso?: string) =>
  iso ? new Date(iso).toLocaleDateString("it-IT") : "—";
// CON L'ANNO (01/09/2026, richiesta dell'utente): un canone di dodici mesi
// arriva all'anno dopo, e «31/07» da solo non dice se è questo o il
// prossimo. Anno a due cifre per non allargare la pastiglia; per esteso
// resta nel suggerimento del mouse.
const fmtScadenzaBreve = (iso?: string) =>
  iso
    ? new Date(iso).toLocaleDateString("it-IT", {
        day: "2-digit",
        month: "2-digit",
        year: "2-digit",
      })
    : "—";

const fmtQuandoBreve = (iso: string) =>
  new Date(iso).toLocaleString("it-IT", {
    day: "2-digit",
    month: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  });

const giorniAlla = (iso?: string) => {
  if (!iso) return null;
  const oggi = new Date();
  oggi.setHours(0, 0, 0, 0);
  const s = new Date(iso);
  s.setHours(0, 0, 0, 0);
  return Math.round((s.getTime() - oggi.getTime()) / 86400000);
};

// Adesso, arrotondato alla mezz'ora successiva: è la data proposta quando
// si programma o si spunta uno step senza averlo mai messo a calendario.
function adessoTondo(): Date {
  const d = new Date();
  d.setSeconds(0, 0);
  d.setMinutes(d.getMinutes() > 30 ? 60 : 30);
  return d;
}
// Data → valore per <input type="datetime-local">, in ora locale.
function perInput(d: Date): string {
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`;
}

// Il pulsante del piano: giallo finché si lavora, verde quando il cliente
// l'ha approvato (01/10/2026)
const COLORE_PIANO_APERTO =
  "border-amber-300 bg-amber-100 text-amber-900 hover:bg-amber-200";
const COLORE_PIANO_INVIATO =
  "border-sky-300 bg-sky-100 text-sky-800 hover:bg-sky-200";
const COLORE_PIANO_OK =
  "border-emerald-300 bg-emerald-100 text-emerald-800 hover:bg-emerald-200";

// Le durate selezionabili: ZERO (un promemoria, non lavoro) e poi mezz'ore
// fino a 12 ore. Lo zero c'è dall'08/09/2026: non tutto quello che si
// spunta è lavoro, e contarlo un'ora falsava le ore per operatore.
const DURATE = [0, ...Array.from({ length: 24 }, (_, i) => (i + 1) * PASSO_MINUTI)];

// Il titolo senza il cliente (nell'elenco il cliente è già l'intestazione).
function titoloSenzaCliente(l: Lavoro): string {
  const pezzo =
    l.pezziTotali && l.pezziTotali > 1
      ? ` (${l.numeroPezzo} di ${l.pezziTotali})`
      : "";
  // IL CONTATORE, NON IL MESE (01/09/2026). I giri di un canone non nascono
  // più assegnati a settembre, ottobre…: nascono numerati, e quando farli lo
  // decide chi lavora. Quindi qui si legge «1 di 12», che è quello che serve
  // per sapere a che punto si è del contratto.
  const giro =
    l.giriTotali && l.giriTotali > 1
      ? ` · ${l.numeroGiro} di ${l.giriTotali}`
      : "";
  return `${l.titolo}${pezzo}${giro}`;
}

/** Quello che serve a testata e dettaglio di un progetto, calcolato una volta. */
function useStatoProgetto(l: Lavoro) {
  const { role } = useRole();
  const isAdmin = role === "admin";
  const step = stepDi(l).filter((s) => !eStepPianoOk(s));
  const fatti = step.filter((s) => s.fatto).length;
  // il piano del giro, per mostrare se il cliente l'ha approvato
  const piani = usePiani();
  const pianoDelGiro = piani.find((p) => p.lavoroId === l.id);
  const approvato = !!pianoDelGiro && pianoOk(pianoDelGiro);
  // PED INVIATO (10/11/2026): il PED segna da solo l'invio al cliente, al
  // posto di uno step «Invio PED»
  const inviatoIl =
    !approvato && pianoDelGiro?.stato === "inviato" && pianoDelGiro.inviatoAt
      ? new Date(pianoDelGiro.inviatoAt).toLocaleDateString("it-IT", { day: "2-digit", month: "2-digit" })
      : "";
  // quanto lavoro risulta fatto senza che nessuno abbia detto quanto è
  // costato: con tre o più step così vale la pena farlo notare
  const fattiSenzaTempo = step.filter(
    (s) => s.fatto && !(typeof s.minuti === "number" && s.minuti > 0),
  ).length;
  const senzaOre = fattiSenzaTempo >= 3 && minutiProgetto(l) === 0;
  const avvio = avvioFatto(l);
  // il progetto concluso si tocca solo da Admin (vale anche per l'avvio)
  const soloLettura = progettoConcluso(l) && !isAdmin;
  // Dal 28/08/2026 la data mostrata è sempre e solo la CONSEGNA dei
  // lavori: le tappe del piano («da mandare entro», «ok entro») non
  // esistono più.
  const gg = giorniAlla(l.scadenza);
  const inRitardo = gg != null && gg < 0;
  const oggiDomani = gg != null && gg >= 0 && gg <= 1;
  return {
    isAdmin,
    step,
    fatti,
    approvato,
    inviatoIl,
    fattiSenzaTempo,
    senzaOre,
    avvio,
    soloLettura,
    gg,
    inRitardo,
    oggiDomani,
  };
}

/** Le azioni sul progetto intero: stanno sulla riga del progetto. */
export function AzioniProgetto({ l }: { l: Lavoro }) {
  const { soloLettura, inRitardo, oggiDomani } = useStatoProgetto(l);
  return (
    <div className="flex flex-wrap items-center gap-1">
      {/* LA NOTA SUL PROGETTO (27/11/2026): scritta dalla Proprietà nel
          preventivo; viola, col clic si legge (fuori dal pulsante che apre
          gli step: un pulsante non può stare dentro un altro) */}
      <IconaNotaProgetto
        preventivoId={l.preventivoId}
        codice={l.servizioCodice}
        lavoroId={l.id}
        progetto={titoloSenzaCliente(l)}
        // la scrivono tutti da qui (Proprietà 27/11, operative 07/12/2026)
        puoScrivere
      />
      {/* LE COMUNICAZIONI DI PRODUZIONE sul progetto intero (07/12/2026) */}
      <IconaComunicazioni preventivoId={l.preventivoId} rigaId={l.rigaId} titolo={titoloSenzaCliente(l)} />

      {/* IL REPORT MENSILE (28/11/2026): dal promemoria si apre il report
          di quel cliente e di quel mese, già pronto da preparare */}
      {l.servizioCodice === "REPORT" && l.clienteId && l.mese && (
        <Link
          href={`/report/mensile?azienda=${l.clienteId}&mese=${l.mese}`}
          className="shrink-0 rounded-full bg-red-600 px-2 py-0.5 text-[11px] font-medium text-white hover:bg-red-700"
          title="Apre il report mensile di questo cliente"
        >
          Prepara il report
        </Link>
      )}

      {/* LO STATO DEL PROGETTO (10/12/2026, task F3): la stessa scelta
          della Bacheca (Da fare · In corso · Bloccato · In attesa ·
          Completato), con le stesse conferme e gli stessi rifiuti */}
      <PillolaStatoProgetto l={l} soloLettura={soloLettura} />

      {/* QUANDO LO FACCIAMO — lo decide chi lavora (01/09/2026). Alla firma
          il progetto nasce senza data: qui si sceglie, e in quel momento va
          a calendario come fine di questo lavoro. Poi si sposta anche
          trascinandolo, secondo l'interruttore in Super Admin.
          È un campo data vero: un click apre il calendarietto del sistema,
          senza finestre nostre da imparare. */}
      <label
        className="relative shrink-0"
        title={
          l.scadenza
            ? `Da consegnare entro il ${fmtScadenza(l.scadenza)} — clicca per cambiare`
            : "Decidi quando va consegnato: va subito a calendario"
        }
      >
        <span
          className={cn(
            "pointer-events-none block rounded-full px-1.5 py-0.5 text-[11px] font-medium tabular-nums",
            !l.scadenza
              ? "bg-white text-blue-700 ring-1 ring-inset ring-blue-200"
              : inRitardo
                ? "bg-red-100 text-red-700"
                : oggiDomani
                  ? "bg-amber-100 text-amber-800"
                  : "bg-slate-100 text-slate-500",
          )}
        >
          {l.scadenza ? fmtScadenzaBreve(l.scadenza) : "quando?"}
        </span>
        <input
          type="date"
          aria-label="Quando va consegnato"
          // ⚠️ IL CALENDARIETTO VA APERTO A MANO (01/09/2026). In Chrome un
          // campo data si apre SOLO cliccando la sua iconcina; cliccando il
          // resto del campo prende il fuoco e basta. Qui l'iconcina è
          // invisibile (il campo è trasparente sopra la pastiglia), quindi
          // il click sembrava non fare niente. `showPicker()` lo apre; dove
          // non c'è, resta il campo da scrivere a tastiera.
          onClick={(e) => {
            const campo = e.currentTarget as HTMLInputElement & {
              showPicker?: () => void;
            };
            try {
              campo.showPicker?.();
            } catch {
              /* certi browser lo permettono solo su gesto diretto: pazienza */
            }
          }}
          value={l.scadenza ? l.scadenza.slice(0, 10) : ""}
          onChange={(e) => {
            const v = e.target.value;
            // mezzogiorno: una data a mezzanotte, cambiando fuso, scivola
            // al giorno prima
            decidiScadenza(l.id, v ? new Date(`${v}T12:00:00`) : undefined);
          }}
          className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
        />
      </label>
    </div>
  );
}

/** Il progetto aperto: ore, canone, piano, campagna e gli step da lavorare. */
export function DettaglioProgetto({ l }: { l: Lavoro }) {
  const {
    isAdmin,
    approvato,
    inviatoIl,
    fattiSenzaTempo,
    senzaOre,
    avvio,
    soloLettura,
    gg,
    inRitardo,
  } = useStatoProgetto(l);
  return (
    <div className="space-y-1.5">
          <p className="text-[11px] text-slate-500">
            {l.scadenza
              ? `Da consegnare entro il ${fmtScadenza(l.scadenza)}`
              : "Quando farlo lo decidi tu: metti la data qui sopra."}
            {inRitardo ? ` · in ritardo di ${Math.abs(gg!)} gg` : ""}
            {minutiProgetto(l) > 0 && (
              <>
                {" · "}
                {oreMinuti(minutiProgetto(l))}
                {l.oreBudget
                  ? ` su ${l.oreBudget.toLocaleString("it-IT")} h previste`
                  : ""}
              </>
            )}
          </p>

          {/* ⏱ NESSUNA ORA DICHIARATA (08/09/2026, chiesto dall'utente
              quando abbiamo messo lo zero di fabbrica: «per non lasciarci
              sfuggire nulla»). Non blocca e non accusa: fa notare che su
              parecchio lavoro fatto non risulta un minuto, e i report delle
              ore leggono esattamente quello. Se erano promemoria va bene
              così: si ignora e sparisce da sé quando qualcosa avrà un tempo. */}
          {senzaOre && (
            <p className="text-[11px] text-amber-700">
              ⏱ {fattiSenzaTempo} step fatti e nessuna ora dichiarata. Se ci
              avete lavorato, il tempo si mette dal riquadro dello step: i
              report delle ore leggono quello.
            </p>
          )}

          {/* A CHE PUNTO È IL CANONE: i mesi esistono già tutti, ma se ne
              vede uno per volta; qui si legge quanti ne restano. */}
          {l.giriTotali && l.giriTotali > 1 && (
            <p className="text-[11px] text-slate-500">
              Canone di{" "}
              <span className="font-medium">{l.giriTotali} mesi</span>: questo è
              il {l.numeroGiro}°
              {l.giriTotali - (l.numeroGiro ?? 0) > 0
                ? ` · ne restano ${l.giriTotali - (l.numeroGiro ?? 0)} dopo questo`
                : " · è l'ultimo"}
            </p>
          )}
          {/* IL PIANO EDITORIALE: la tabella sta in una pagina sua, qui c'è
              la porta. Dal 28/08/2026 il piano non blocca più niente: è uno
              strumento, non un cancello. */}
          {/* IL PIANO DEL BLOG (29/09/2026): gli «Sviluppo Blog» sono una
              tantum, ma hanno un piano tutto loro — stessa porta, pagina
              diversa. Il nome si legge dal catalogo, poi dal titolo. */}
          {/* PIANO APPROVATO (01/10/2026): all'OK del cliente il pulsante
              diventa verde e lo dice; si apre lo stesso, per rileggerlo */}
          {progettoBlog(l) ? (
            <Link
              href={`/piani?lavoro=${l.id}`}
              className={cn(
                "inline-flex items-center gap-1.5 rounded-lg border px-2 py-1 text-[11px] font-semibold",
                approvato ? COLORE_PIANO_OK : inviatoIl ? COLORE_PIANO_INVIATO : COLORE_PIANO_APERTO,
              )}
            >
              {approvato ? <Check className="h-3.5 w-3.5" /> : <CalendarRange className="h-3.5 w-3.5" />}
              {approvato ? "Piano del blog approvato" : "Apri il piano del blog"}
            </Link>
          ) : // IL PIANO SOLO DOVE SERVE (30/10/2026): giri dei canoni e campagne.
            // Prima bastava che il progetto avesse un MESE, ma il mese lo scrive
            // la data messa dalle operative (serve ai report): così il piano
            // compariva anche su PrivacyLab di Mil. Soc. o su un video.
            (l.giriTotali != null || l.numeroGiro != null || progettoECampagna(l)) &&
            !progettoSenzaPiano(l) && (
            <Link
              href={`/piani?lavoro=${l.id}`}
              className={cn(
                "inline-flex items-center gap-1.5 rounded-lg border px-2 py-1 text-[11px] font-semibold",
                approvato ? COLORE_PIANO_OK : inviatoIl ? COLORE_PIANO_INVIATO : COLORE_PIANO_APERTO,
              )}
            >
              {approvato ? <Check className="h-3.5 w-3.5" /> : <CalendarRange className="h-3.5 w-3.5" />}
              {/* SOLO «Piano» (01/09/2026): il mese non lo decide più il
                  CRM, quindi chiamarlo «piano di settembre» direbbe una
                  cosa che nessuno ha stabilito. */}
              {approvato
                ? progettoECampagna(l)
                  ? "Piano della campagna approvato"
                  : "Piano approvato"
                : inviatoIl
                  ? `PED inviato il ${inviatoIl}`
                  : progettoECampagna(l)
                  ? "Apri il piano della campagna"
                  : "Apri il piano"}
            </Link>
          )}
          {/* DATI CAMPAGNA: solo se il servizio è marcato campagna a catalogo.
              I numeri del mese si scrivono qui (poi arriveranno dall'API). */}
          {progettoECampagna(l) && <DatiCampagnaBox l={l} />}
          {(l.sezioni ?? []).map((sez) => {
            const chiusa = !sez.bloccante && !avvio;
            // l'impegno «Piano approvato» sta in calendario, non qui; la sua
            // sezione si vede solo se ci sono copie (le modifiche dopo l'ok)
            // NON PREVISTI PER QUESTO CLIENTE (10/11/2026): nella sveglia non
            // si vedono proprio — si decidono e si riattivano dal preventivo
            const visibili = sez.step.filter((s) => !eStepPianoOk(s) && !s.nonPrevisto);
            if (visibili.length === 0 && sez.step.some((s) => eStepPianoOk(s) || s.nonPrevisto))
              return null;
            return (
              <div key={sez.id}>
                <div className="flex items-center gap-1.5">
                  <span
                    className={cn(
                      "text-[11px] font-semibold uppercase tracking-wide",
                      sez.bloccante ? "text-amber-700" : "text-slate-500",
                    )}
                  >
                    {sez.nome}
                  </span>
                  {sez.bloccante && (
                    <span className="rounded-full bg-amber-200 px-1.5 text-[10px] font-semibold text-amber-900">
                      obbligatoria
                    </span>
                  )}
                  {chiusa && <Lock className="h-3 w-3 text-slate-400" />}
                  {/* L'AVVIO FATTO IL PRIMO MESE (09/09/2026): qui le voci
                      sono saltate; se per questo mese serve rifarle, un click */}
                  {sez.bloccante && sez.step.some((s) => s.saltato && !s.nonPrevisto) && (
                    <>
                      <span className="rounded-full bg-slate-200 px-1.5 text-[10px] font-medium text-slate-600">
                        fatta il primo mese
                      </span>
                      {!soloLettura && (
                        <button
                          type="button"
                          onClick={() => riapriAvvioDelMese(l.id)}
                          title="Per questo mese la check-list va rifatta: le voci tornano da fare"
                          className="text-[10px] font-medium text-blue-700 hover:underline"
                        >
                          rifalla questo mese
                        </button>
                      )}
                    </>
                  )}
                </div>
                <ul className="mt-0.5 space-y-0.5">
                  {visibili.map((s) => (
                    <RigaStep
                      key={s.id}
                      lavoro={l}
                      s={s}
                      sezione={sez.nome}
                      bloccato={chiusa}
                      isAdmin={isAdmin}
                    />
                  ))}
                  {visibili.length === 0 && (
                    <li className="px-2 py-1 text-[11px] text-slate-400">
                      Nessuno step in questa sezione.
                    </li>
                  )}
                </ul>
              </div>
            );
          })}
    </div>
  );
}

function RigaStep({
  lavoro,
  s,
  sezione,
  bloccato,
  isAdmin,
}: {
  lavoro: Lavoro;
  s: StepProgetto;
  /** il nome della sezione: serve a trovare la nota del preventivo */
  sezione: string;
  bloccato: boolean;
  isAdmin: boolean;
}) {
  const chiSei = useChiSei();
  const stato = statoStep(s);
  const [apri, setApri] = useState(false);
  const [quando, setQuando] = useState("");
  // di fabbrica ZERO: si aggiunge il tempo quando c'è davvero del lavoro,
  // invece di doverlo togliere ogni volta che non c'è
  const [durata, setDurata] = useState(0);
  const [errore, setErrore] = useState("");
  // IL TEMPO SI CHIEDE SEMPRE (01/10/2026, decisione dell'utente): la spunta
  // ✓ non chiude più al volo, apre la domanda «Quanto tempo?». -1 = non
  // ancora scelto; lo zero resta una risposta possibile (promemoria).
  const [chiediTempo, setChiediTempo] = useState(false);
  const [tempo, setTempo] = useState(-1);
  // LA DOMANDA SULL'AVVIO (09/09/2026): compare una volta sola, appena
  // questa spunta chiude la check-list di avvio del primo mese lavorato
  const [chiedi, setChiedi] = useState(false);
  // LE NOTE DELLO STEP (09/10/2026): un diario di poche righe, a richiesta
  const [noteAperte, setNoteAperte] = useState(false);
  const quanteNote = s.note?.length ?? 0;
  // IL TIMER DELLO STEP (12/10/2026): con dei tempi salvati e non ancora
  // fatto, lo step è IN CORSO
  const [timerAperto, setTimerAperto] = useState(false);
  const tempiStep = useTempiStep();
  const inCorso = !s.fatto && tempiStep.some((t) => t.stepId === s.id);
  const controllaAvvio = () => {
    if (avvioDaChiedere(getLavoro(lavoro.id))) setChiedi(true);
  };

  // Il progetto concluso si tocca solo da Admin.
  const soloLettura = progettoConcluso(lavoro) && !isAdmin;
  const lavorabile = !bloccato && !soloLettura;

  // ── TRASCINAMENTO SUL CALENDARIO ─────────────────────────────────────
  // Si prende lo step da qui e lo si lascia cadere su un orario del
  // calendario sotto: le colonne dei giorni si riconoscono dal loro
  // `data-giorno`, e l'altezza di un'ora dal `data-ora-h`.
  const [ghost, setGhost] = useState<{ x: number; y: number } | null>(null);
  const trascino = useRef<{
    x: number;
    y: number;
    mosso: boolean;
    /** col dito: lo spostamento chiede conferma (12/10/2026) */
    tocco: boolean;
  } | null>(null);

  const giuIlDito = (ev: React.PointerEvent) => {
    if (!lavorabile) return;
    // (10/12/2026) senza un calendario a video (scheda cliente, Bacheca)
    // non c'è dove lasciarlo: il trascinamento non parte proprio
    if (!document.querySelector("[data-giorno]")) return;
    // sui pulsanti della riga il trascinamento non parte
    if ((ev.target as HTMLElement).closest("button,select,input,textarea")) return;
    trascino.current = {
      x: ev.clientX,
      y: ev.clientY,
      mosso: false,
      tocco: ev.pointerType !== "mouse",
    };
    try {
      (ev.currentTarget as HTMLElement).setPointerCapture?.(ev.pointerId);
    } catch {
      // niente: si trascina lo stesso
    }
  };

  const muovoIlDito = (ev: React.PointerEvent) => {
    const t = trascino.current;
    if (!t) return;
    if (!t.mosso && (Math.abs(ev.clientX - t.x) > 5 || Math.abs(ev.clientY - t.y) > 5))
      t.mosso = true;
    if (t.mosso) setGhost({ x: ev.clientX, y: ev.clientY });
  };

  const alzoIlDito = (ev: React.PointerEvent) => {
    const t = trascino.current;
    trascino.current = null;
    setGhost(null);
    if (!t?.mosso) return;
    // sotto al dito: cerco la colonna di un giorno del calendario
    const sotto = document.elementsFromPoint(ev.clientX, ev.clientY);
    const colonna = sotto.find(
      (el) => (el as HTMLElement).dataset?.giorno,
    ) as HTMLElement | undefined;
    if (!colonna) {
      setErrore("Lascialo su un orario del calendario.");
      return;
    }
    const rect = colonna.getBoundingClientRect();
    const oraH = Number(colonna.dataset.oraH) || 48;
    // mezz'ore, dentro la giornata
    const minuti = Math.max(
      0,
      Math.min(23 * 60 + 30, Math.round(((ev.clientY - rect.top) / oraH) * 2) * 30),
    );
    const giorno = new Date(colonna.dataset.giorno!);
    giorno.setHours(0, 0, 0, 0);
    const nuova = new Date(giorno.getTime() + minuti * 60000);
    const messaggio = fuoriScadenza(lavoro, nuova);
    if (messaggio) {
      setErrore(messaggio);
      return;
    }
    setErrore("");
    void confermaSpostamento(t.tocco, s.testo, quandoLeggibile(nuova)).then(
      (ok) => {
        if (!ok) return;
        aggiornaStep(lavoro.id, s.id, {
          quando: nuova.toISOString(),
          minuti: durataStep(s),
          assegnatoA: s.assegnatoA ?? chiSei?.id,
          assegnatoNome: s.assegnatoNome ?? chiSei?.nome,
        });
      },
    );
  };

  // Apre il riquadro coi valori già pronti: se lo step non è mai stato messo
  // a calendario propone ADESSO e — dall'08/09/2026 — SENZA TEMPO. Il tempo
  // si aggiunge quando c'è davvero del lavoro, invece di doverlo togliere
  // ogni volta che non c'è: la maggior parte delle spunte sono promemoria.
  const apriRiquadro = () => {
    setQuando(s.quando ? perInput(new Date(s.quando)) : perInput(adessoTondo()));
    setDurata(typeof s.minuti === "number" ? s.minuti : 0);
    setErrore("");
    setApri(true);
  };

  // Salva data e tempo. `concludi` = lo step diventa anche Fatto.
  const salva = (concludi: boolean) => {
    if (!quando) {
      setErrore("Scegli il giorno.");
      return;
    }
    const messaggio = fuoriScadenza(lavoro, quando);
    if (messaggio) {
      setErrore(messaggio);
      return;
    }
    setErrore("");
    // se lo step è di un ALTRO, chiede di chi sono le ore (12/10/2026)
    void aggiornaStepChiedendo(lavoro, s, {
      quando: new Date(quando).toISOString(),
      minuti: durata,
      ...(concludi
        ? {
            fatto: true,
            fattoAt: new Date().toISOString(),
            // chi lo conclude davvero: è il dato che leggeranno i report
            fattoDaId: chiSei?.id,
            fattoDaNome: chiSei?.nome,
          }
        : { fatto: false, fattoAt: undefined, fattoDaId: undefined, fattoDaNome: undefined }),
      assegnatoA: s.assegnatoA ?? chiSei?.id,
      assegnatoNome: s.assegnatoNome ?? chiSei?.nome,
    }, chiSei).then((fatto) => {
      if (!fatto) return;
      setApri(false);
      if (concludi) controllaAvvio();
    });
  };

  return (
    <li
      onPointerDown={giuIlDito}
      onPointerMove={muovoIlDito}
      onPointerUp={alzoIlDito}
      onPointerCancel={() => {
        trascino.current = null;
        setGhost(null);
      }}
      style={lavorabile ? { touchAction: "none" } : undefined}
      className={cn(
        "rounded-md border px-1.5 py-0.5",
        COLORE_STEP[stato],
        // sezione ancora chiusa: si vede, ma non si può lavorare
        bloccato && "opacity-50",
        lavorabile && "cursor-grab active:cursor-grabbing",
        ghost && "opacity-60",
      )}
      title={
        bloccato
          ? "Bloccato: prima va completata la check-list di avvio"
          : "Trascinalo sul calendario per metterlo in agenda"
      }
    >
      {/* fantasma che segue il dito mentre trascini */}
      {ghost && (
        <span
          className="pointer-events-none fixed z-[60] max-w-[14rem] truncate rounded-md bg-slate-900 px-2 py-1 text-[11px] font-medium text-white shadow-lg"
          style={{ left: ghost.x + 12, top: ghost.y + 12 }}
        >
          {s.testo} · {oreMinuti(durataStep(s))}
        </span>
      )}
      <div className="flex items-center gap-1.5">
        <span
          className={cn("h-2 w-2 shrink-0 rounded-full", PALLINO_STEP[stato])}
        />
        {bloccato && <Lock className="h-3 w-3 shrink-0" />}
        <span
          className={cn(
            "min-w-0 flex-1 truncate text-xs leading-tight",
            s.fatto && "line-through opacity-70",
          )}
        >
          {s.testo}
        </span>
        {/* ▶ chi ha il timer acceso qui adesso (10/12/2026, task F2) */}
        <BadgeStepInCorso stepId={s.id} />
        {inCorso && (
          <span
            title="Ci si sta lavorando: ha già dei tempi salvati"
            className="shrink-0 rounded-full bg-amber-500 px-1.5 text-[10px] font-bold uppercase tracking-wide text-white"
          >
            in corso
          </span>
        )}
        {s.saltato && (
          <span
            title="Fatta il primo mese del servizio: qui non conta ore"
            className="shrink-0 rounded-full bg-white/70 px-1.5 text-[10px] font-medium text-slate-600"
          >
            fatta il primo mese
          </span>
        )}

        {/* LA NOTA DEL PREVENTIVO (20/11/2026): scritta prima della
            produzione per questo cliente; viola, col clic si legge */}
        <IconaNotaPreventivo
          preventivoId={lavoro.preventivoId}
          codice={lavoro.servizioCodice}
          lavoroId={lavoro.id}
          sezione={sezione}
          testo={s.testo}
          // la scrivono tutti da qui (Proprietà 27/11, operative 07/12/2026)
          puoScrivere
        />
        {/* LE COMUNICAZIONI DI PRODUZIONE su questo step (07/12/2026) */}
        <IconaComunicazioni
          preventivoId={lavoro.preventivoId}
          rigaId={lavoro.rigaId}
          stepChiave={chiaveStep(sezione, s.testo)}
          titolo={s.testo}
        />
        {/* il timer: solo sugli step ancora da fare e lavorabili */}
        {!s.fatto && lavorabile && (
          <PulsanteTimer
            s={s}
            aperto={timerAperto}
            onApri={() => setTimerAperto((v) => !v)}
          />
        )}
        {/* Le note: si vedono e si scrivono sempre, anche a step chiuso o
            bloccato — non toccano il lavoro */}
        <button
          type="button"
          onClick={() => setNoteAperte((v) => !v)}
          title={quanteNote ? `${quanteNote} note — aprile` : "Scrivi una nota"}
          className={cn(
            "inline-flex h-5 shrink-0 items-center gap-0.5 rounded px-1 text-[10px] font-semibold",
            quanteNote
              ? "bg-amber-200/80 text-amber-900 hover:bg-amber-200"
              : "bg-white/70 text-slate-500 hover:bg-white",
            noteAperte && "ring-1 ring-slate-400",
          )}
        >
          <StickyNote className="h-3 w-3" />
          {quanteNote > 0 && quanteNote}
        </button>

        {/* Quando è e quanto dura: sempre visibile una volta programmato */}
        {s.quando && (
          <span className="shrink-0 whitespace-nowrap text-[11px] font-medium tabular-nums">
            {fmtQuandoBreve(s.quando)} · {oreMinuti(durataStep(s))}
          </span>
        )}

        {!bloccato && !soloLettura && (
          <span className="flex shrink-0 items-center gap-1">
            <button
              type="button"
              onClick={() => (apri ? setApri(false) : apriRiquadro())}
              title={
                s.quando
                  ? "Cambia giorno o tempo di realizzo"
                  : "Metti in calendario"
              }
              className="grid h-5 w-5 place-items-center rounded bg-white/70 hover:bg-white"
            >
              <CalendarPlus className="h-3.5 w-3.5" />
            </button>
            {stato === "fatto" && isAdmin ? (
              <button
                type="button"
                onClick={() =>
                  aggiornaStep(lavoro.id, s.id, {
                    fatto: false,
                    fattoAt: undefined,
                    fattoDaId: undefined,
                    fattoDaNome: undefined,
                  })
                }
                title="Riapri lo step (solo Admin)"
                className="rounded bg-white/70 px-1.5 py-0.5 text-[11px] font-medium hover:bg-white"
              >
                riapri
              </button>
            ) : stato !== "fatto" ? (
              <button
                type="button"
                onClick={() => {
                  // Fatto: se non c'è già una data vale adesso, ma prima si
                  // chiede quanto tempo ci è voluto (01/10/2026)
                  const quandoOra = s.quando ?? adessoTondo().toISOString();
                  const messaggio = fuoriScadenza(lavoro, quandoOra);
                  if (messaggio) {
                    apriRiquadro();
                    setErrore(messaggio);
                    return;
                  }
                  setApri(false);
                  // col TIMER il tempo c'è già: si chiude subito, col totale
                  // dei tempi arrotondato alla mezz'ora (12/10/2026)
                  if (
                    haTempi(s.id) ||
                    (chiSei && secondiTimer(timerDi(chiSei.id, s.id)) > 0)
                  ) {
                    void aggiornaStepChiedendo(lavoro, s, {
                      fatto: true,
                      fattoAt: new Date().toISOString(),
                      fattoDaId: chiSei?.id,
                      fattoDaNome: chiSei?.nome,
                      quando: quandoOra,
                      assegnatoA: s.assegnatoA ?? chiSei?.id,
                      assegnatoNome: s.assegnatoNome ?? chiSei?.nome,
                    }, chiSei).then((fatto) => {
                      if (fatto) controllaAvvio();
                    });
                    return;
                  }
                  setTempo(typeof s.minuti === "number" && s.minuti > 0 ? s.minuti : -1);
                  setChiediTempo((v) => !v);
                }}
                title="Segna come fatto: ti chiede quanto tempo ci è voluto"
                className="grid h-5 w-5 place-items-center rounded bg-white/70 hover:bg-white"
              >
                <Check className="h-3.5 w-3.5" />
              </button>
            ) : null}
          </span>
        )}
      </div>

      {/* IL TIMER e i tempi di lavoro dello step */}
      {timerAperto && !s.fatto && (
        <div className="mt-1.5">
          <PannelloTimer lavoro={lavoro} s={s} />
        </div>
      )}

      {/* Riquadro: giorno e ora + tempo di realizzo (mezz'ore) */}
      {apri && (
        <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
          <input
            type="datetime-local"
            value={quando}
            onChange={(e) => {
              setQuando(e.target.value);
              setErrore("");
            }}
            max={
              lavoro.scadenza ? `${lavoro.scadenza.slice(0, 10)}T23:59` : undefined
            }
            className="rounded-md border border-slate-300 bg-white px-2 py-1 text-xs"
          />
          <select
            value={durata}
            onChange={(e) => setDurata(Number(e.target.value))}
            aria-label="Tempo di realizzo"
            className="rounded-md border border-slate-300 bg-white px-1.5 py-1 text-xs"
          >
            {DURATE.map((m) => (
              <option key={m} value={m}>
                {m === 0 ? "senza tempo (promemoria)" : oreMinuti(m)}
              </option>
            ))}
          </select>
          <button
            type="button"
            onClick={() => salva(false)}
            className="rounded-md bg-slate-900 px-2 py-1 text-xs font-medium text-white hover:bg-slate-800"
          >
            In calendario
          </button>
          <button
            type="button"
            onClick={() => salva(true)}
            className="rounded-md bg-emerald-600 px-2 py-1 text-xs font-medium text-white hover:bg-emerald-700"
          >
            Fatto
          </button>
          {/* Toglilo dal calendario: torna qui come da fare, rosso */}
          {s.quando && (
            <button
              type="button"
              onClick={() => {
                togliDalCalendario(lavoro.id, s.id);
                setApri(false);
              }}
              title="Torna da fare: via data, tempo e spunta"
              className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs font-medium text-slate-500 hover:bg-red-50 hover:text-red-600"
            >
              <Trash2 className="h-3 w-3" /> Togli dal calendario
            </button>
          )}
        </div>
      )}

      {/* QUANTO TEMPO? — la spunta ✓ chiude lo step solo dopo la risposta */}
      {chiediTempo && !s.fatto && (
        <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
          <span className="text-[11px] font-semibold">Quanto tempo ci è voluto?</span>
          <select
            autoFocus
            value={tempo}
            onChange={(e) => setTempo(Number(e.target.value))}
            aria-label="Tempo impiegato"
            className="rounded-md border border-slate-300 bg-white px-1.5 py-1 text-xs"
          >
            <option value={-1} disabled>
              — scegli —
            </option>
            {DURATE.map((m) => (
              <option key={m} value={m}>
                {m === 0 ? "nessun tempo (promemoria)" : oreMinuti(m)}
              </option>
            ))}
          </select>
          <button
            type="button"
            disabled={tempo < 0}
            onClick={() => {
              // se lo step è di un ALTRO, chiede chi l'ha fatto (12/10/2026)
              void aggiornaStepChiedendo(lavoro, s, {
                fatto: true,
                fattoAt: new Date().toISOString(),
                fattoDaId: chiSei?.id,
                fattoDaNome: chiSei?.nome,
                quando: s.quando ?? adessoTondo().toISOString(),
                minuti: tempo,
                assegnatoA: s.assegnatoA ?? chiSei?.id,
                assegnatoNome: s.assegnatoNome ?? chiSei?.nome,
              }, chiSei).then((fatto) => {
                if (!fatto) return;
                setChiediTempo(false);
                controllaAvvio();
              });
            }}
            title={tempo < 0 ? "Scegli prima il tempo" : "Segna come fatto"}
            className="rounded-md bg-emerald-600 px-2 py-1 text-xs font-medium text-white hover:bg-emerald-700 disabled:cursor-not-allowed disabled:opacity-40"
          >
            Fatto
          </button>
          <button
            type="button"
            onClick={() => setChiediTempo(false)}
            className="rounded-md px-2 py-1 text-xs font-medium text-slate-500 hover:bg-slate-100"
          >
            Annulla
          </button>
        </div>
      )}

      {/* LA DOMANDA, una volta sola per contratto: la check-list di avvio
          va rifatta negli altri mesi? Sì = negli altri mesi le voci
          risultano fatte il primo mese (zero ore) e gli step si sbloccano. */}
      {chiedi && (
        <div className="mt-1.5 rounded-md border border-amber-300 bg-amber-50 p-2 text-[11px] text-amber-900">
          <p className="font-semibold">
            Check-list di avvio completata. Confermi che non vada rifatta per
            gli altri {giroDi(lavoro).length - 1} mesi di questo servizio?
          </p>
          <p className="mt-0.5 text-amber-800">
            Se sì, negli altri mesi le voci risultano «fatte il primo mese»,
            senza ore, e gli step di quei mesi si sbloccano subito. Per un
            singolo mese si può sempre rifarla dalla sua check-list.
          </p>
          <div className="mt-1.5 flex flex-wrap gap-1.5">
            <button
              type="button"
              onClick={() => {
                saltaAvvioAltriMesi(lavoro.id);
                setChiedi(false);
              }}
              className="rounded-md bg-emerald-600 px-2 py-1 font-medium text-white hover:bg-emerald-700"
            >
              Sì, basta questa volta
            </button>
            <button
              type="button"
              onClick={() => {
                tieniAvvioOgniMese(lavoro.id);
                setChiedi(false);
              }}
              className="rounded-md border border-slate-300 bg-white px-2 py-1 font-medium text-slate-700 hover:bg-slate-50"
            >
              No, ogni mese
            </button>
          </div>
        </div>
      )}

      {noteAperte && (
        <div className="mt-1 rounded bg-white/70 px-1.5 py-1">
          <NoteStep lavoroId={lavoro.id} stepId={s.id} />
        </div>
      )}

      {errore && (
        <p className="mt-1 text-[11px] font-medium text-red-700">{errore}</p>
      )}
    </li>
  );
}

/** Il progetto viene da uno «Sviluppo Blog»? Nome a catalogo, se no il
 *  titolo del progetto (che nasce dal nome della riga del preventivo). */
// progettoSenzaPiano sta in lavori-store (05/11/2026): serve anche ai report

function progettoBlog(l: Lavoro): boolean {
  const s = l.servizioCodice ? getServizioByCodice(l.servizioCodice) : undefined;
  return eServizioBlog(s?.nome) || eServizioBlog(l.titolo);
}
