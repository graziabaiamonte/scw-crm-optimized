"use client";

// Centro ALERT in alto a destra (stile vtenext): tre contatori —
// 📅 Calendario (cose da gestire), ✉️ Mail (fase 2), 🔔 Notifiche (feed).
// 📣 Dall'08/12/2026 le COMUNICAZIONI hanno il loro stiker, accanto alla
// campana: «aggiungi uno stiker per le comunicazioni… la notifica a noi
// arriva in un altro stiker, così abbiamo sempre queste comunicazioni sotto
// controllo» (richiesta della Proprietà). Tutto il resto resta com'era.
// 🗂️ Dal 10/12/2026 (piano «stile Jira», task H1) la campana ha le schede
// Produzione · Vendite · Comunicazioni · Scadenze (`categoriaAvviso` in
// notifiche-store) e «Segna fatte» per scheda: gli avvisi stanno in un
// posto solo, lo stiker 📣 resta come scorciatoia già filtrata.
import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Mail, Bell, Megaphone } from "lucide-react";
import { cn } from "@/lib/utils";
import { useChiudiFuori } from "@/lib/chiudi-fuori";
import { useChiSei } from "@/lib/team-store";
import {
  useNotifiche,
  segnaNotificaLetta,
  segnaTutteLette,
  segnaTutteNonLette,
  cambiaStatoLettura,
  fuoriDallaCampana,
  eComunicazione,
  categoriaAvviso,
  CATEGORIE_AVVISO,
  CATEGORIA_AVVISO_LABELS,
  TIPO_NOTIFICA_LABELS,
  type CategoriaAvviso,
  type Notifica,
} from "@/lib/notifiche-store";
import { ProgettiAlert } from "@/components/progetti-alert";
import { NotizieAlert } from "@/components/notizie-alert";
import {
  useTickets,
  ambitoDi,
  AMBITI,
  AMBITO_LABELS,
  type AmbitoComunicazione,
} from "@/lib/tickets-store";
import { usePersone } from "@/lib/persone-store";
import { useRole } from "@/components/role-context";
import { generaNotificheRicorrenze } from "@/lib/ricorrenze-notifiche";
import {
  PRIORITA_TESTO,
  PRIORITA_BADGE,
  type Priorita,
} from "@/lib/lavori-store";

const fmtQuando = (iso: string) => {
  const diffMin = Math.round((Date.now() - new Date(iso).getTime()) / 60000);
  if (diffMin < 60) return `${Math.max(1, diffMin)} min fa`;
  const ore = Math.round(diffMin / 60);
  if (ore < 24) return `${ore} ore fa`;
  const giorni = Math.round(ore / 24);
  return giorni === 1 ? "ieri" : `${giorni} giorni fa`;
};

type Aperto = "" | "mail" | "notifiche" | "comunicazioni";

export function AlertCenter() {
  const chiSei = useChiSei();
  const pathname = usePathname();
  const [aperto, setAperto] = useState<Aperto>("");
  // clicca fuori (o Esc) e la tendina si chiude: una zona per icona, così
  // cliccando sull'altra icona quella si apre subito invece di sprecare un
  // click solo per chiudere questa.
  const zonaMail = useChiudiFuori<HTMLDivElement>(aperto === "mail", () =>
    setAperto(""),
  );
  // Cambiando pagina i pannelli si chiudono: un pannello rimasto aperto
  // lascia un velo invisibile che intercetta i tocchi (tasti "morti").
  useEffect(() => {
    setAperto("");
  }, [pathname]);

  // 🎂 RICORRENZE DEI CONTATTI: se una data di ricordo è vicina, qui nasce
  // la notifica (una all'anno, chiave anti-doppione). La vedono i ruoli
  // commerciali, come gli avvisi sui contratti in scadenza.
  const persone = usePersone();
  const { role } = useRole();
  useEffect(() => {
    if (!chiSei) return;
    if (role !== "venditore" && role !== "responsabile" && role !== "admin")
      return;
    generaNotificheRicorrenze(persone, chiSei.id);
  }, [persone, chiSei, role]);

  return (
    <div className="ml-auto flex items-center gap-0.5 md:ml-4">
      {/* ⏰ PROGETTI DA FARE: solo i lavori nati dai preventivi accettati,
          con i loro step da programmare. Le notifiche di assegnazione stanno
          nella campana qui accanto: due icone, due significati. */}
      <ProgettiAlert />

      {/* 📰 RASSEGNA DEL GIORNO: le notizie fresche del settore da cui
          pescare contenuti per le nostre newsletter e i nostri post. Non
          c'entra niente col lavoro dei clienti: sta qui perché deve essere
          a portata di mano in qualsiasi momento. */}
      <NotizieAlert />

      {/* ✉️ Mail — fase 2 */}
      <div className="relative" ref={zonaMail}>
        <button
          type="button"
          aria-label="Mail"
          onClick={() => setAperto(aperto === "mail" ? "" : "mail")}
          className="relative grid h-9 w-9 place-items-center rounded-lg text-slate-500 hover:bg-slate-100"
        >
          <Mail className="h-5 w-5" />
        </button>
        {aperto === "mail" && (
          <>
            <div className="absolute right-0 top-11 z-40 w-64 rounded-xl border border-slate-200 bg-white p-4 text-sm text-slate-500 shadow-lg">
              ✉️ <strong>Mail</strong>
              <p className="mt-1 text-xs">
                L&apos;integrazione con Outlook (vedere le email e collegarle a
                clienti, preventivi e task) arriverà nella fase 2.
              </p>
            </div>
          </>
        )}
      </div>

      {/* 📣 Comunicazioni: solo le notifiche delle Comunicazioni */}
      <Feed
        quale="comunicazioni"
        aperto={aperto === "comunicazioni"}
        apri={(si) => setAperto(si ? "comunicazioni" : "")}
      />

      {/* 🔔 Notifiche: feed "chi ha assegnato cosa a te", diviso in schede
          (Produzione · Vendite · Comunicazioni · Scadenze, 10/12/2026). Le
          Comunicazioni hanno anche lo stiker qui accanto, ma non entrano nel
          numero rosso della campana */}
      <Feed
        quale="notifiche"
        aperto={aperto === "notifiche"}
        apri={(si) => setAperto(si ? "notifiche" : "")}
      />
    </div>
  );
}

/**
 * UNO STIKER CON LA SUA TENDINA: la campana 🔔 o le comunicazioni 📣.
 * Stessa tendina di sempre (letto/non letto, «Tutte lette», le lette più
 * vecchie di una settimana nascoste); cambia solo QUALI notifiche ci stanno.
 */
function Feed({
  quale,
  aperto,
  apri,
}: {
  quale: "notifiche" | "comunicazioni";
  aperto: boolean;
  apri: (si: boolean) => void;
}) {
  const chiSei = useChiSei();
  const comunicazioni = quale === "comunicazioni";
  const zona = useChiudiFuori<HTMLDivElement>(aperto, () => apri(false));
  // 🗂️ LE SCHEDE DELLA CAMPANA (10/12/2026, task H1): Tutte · Produzione ·
  // Vendite · Comunicazioni · Scadenze, con `categoriaAvviso` dello store.
  // Lo stiker 📣 è la stessa tendina con la scheda Comunicazioni fissa.
  const [scheda, setScheda] = useState<CategoriaAvviso | "">("");
  const schedaAttiva: CategoriaAvviso | "" = comunicazioni ? "comunicazioni" : scheda;
  const nellaScheda = (n: Notifica) => !schedaAttiva || categoriaAvviso(n) === schedaAttiva;
  // le scadenze dei contratti stanno solo nella fascia gialla in cima
  // (04/12/2026): nella campana non si contano e non si vedono
  const tutte = useNotifiche(chiSei?.id ?? null).filter((n) => !fuoriDallaCampana(n));
  const feed = tutte.filter(nellaScheda);
  const tickets = useTickets();
  const nonLettaDaMe = (n: Notifica) => !!chiSei && !n.lettoDa.includes(chiSei.id);
  const nonLette = feed.filter(nonLettaDaMe).length;
  // Il NUMERO ROSSO sulla campana non conta le Comunicazioni: hanno già il
  // loro numero azzurro sullo stiker 📣 qui accanto, e contarle due volte
  // farebbe sembrare il doppio il lavoro da leggere. Dentro la campana però
  // si vedono (scheda Comunicazioni e «Tutte»): un posto solo per tutto.
  const nelNumero = comunicazioni
    ? nonLette
    : tutte.filter((n) => nonLettaDaMe(n) && !eComunicazione(n)).length;

  // 📣 QUANDO NE ARRIVA UNA: lo stiker saltella per qualche secondo, così
  // la comunicazione nuova si nota anche senza aprire niente.
  const prima = useRef(0);
  const [salta, setSalta] = useState(false);
  useEffect(() => {
    const crescono = nonLette > prima.current;
    prima.current = nonLette;
    if (!comunicazioni || !crescono) return;
    const via = setTimeout(() => setSalta(true), 0);
    const stop = setTimeout(() => setSalta(false), 6000);
    return () => {
      clearTimeout(via);
      clearTimeout(stop);
    };
  }, [nonLette, comunicazioni]);

  // COSA SI VEDE ANDANDO AVANTI NEI GIORNI: le NON lette restano sempre,
  // vecchie quanto vuoi (sono roba da fare); le già lette si vedono solo se
  // recenti, così l'elenco non diventa un archivio infinito. Il registro
  // completo è l'anagrafica Comunicazioni, non la campana.
  const GIORNI_LETTE = 7;
  const [ancheVecchie, setAncheVecchie] = useState(false);
  const letta = (n: Notifica) => !!chiSei && n.lettoDa.includes(chiSei.id);
  const recente = (n: Notifica) =>
    (Date.now() - new Date(n.createdAt).getTime()) / 86400000 <= GIORNI_LETTE;
  // LE COMUNICAZIONI DIVISE PER AMBITO (05/12/2026): si riconoscono dal loro
  // ticket (Vendite / Produzione / Generica).
  const [soloAmbito, setSoloAmbito] = useState<AmbitoComunicazione | "">("");
  const ticketDi = (n: Notifica) => {
    const id = n.href?.match(/apri=([\w-]+)/)?.[1];
    return id ? tickets.find((x) => x.id === id) : undefined;
  };
  const ambitoNotifica = (n: Notifica): AmbitoComunicazione => {
    const t = ticketDi(n);
    return t ? ambitoDi(t) : "generica";
  };
  const nellAmbito = (n: Notifica) =>
    schedaAttiva !== "comunicazioni" || !soloAmbito || ambitoNotifica(n) === soloAmbito;
  const visibili = feed.filter(
    (n) => (!letta(n) || ancheVecchie || recente(n)) && nellAmbito(n),
  );
  const nascoste = feed.filter(nellAmbito).length - visibili.length;

  // PRIORITÀ delle Comunicazioni: non si copia dentro alla notifica, si legge
  // dal ticket vero — così se qualcuno la cambia, l'alert dice la verità.
  const prioritaDi = (n: Notifica): Priorita | undefined => {
    if (n.tipo !== "ticket") return undefined;
    const t =
      ticketDi(n) ??
      // ripiego per le notifiche vecchie, il cui link portava solo
      // all'elenco: si riconosce la comunicazione dal titolo nel testo
      tickets.find((x) => x.titolo && n.testo.includes(x.titolo));
    return t?.priorita as Priorita | undefined;
  };

  const titolo = comunicazioni ? "Comunicazioni" : "Notifiche";
  const Icona = comunicazioni ? Megaphone : Bell;

  return (
    <div className="relative" ref={zona}>
      <button
        type="button"
        aria-label={titolo}
        title={
          comunicazioni
            ? nelNumero > 0
              ? `${nelNumero} comunicazioni da leggere`
              : "Comunicazioni"
            : titolo
        }
        onClick={() => apri(!aperto)}
        className={cn(
          "relative grid h-9 w-9 place-items-center rounded-lg hover:bg-slate-100",
          comunicazioni && nelNumero > 0 ? "text-sky-700" : "text-slate-500",
          salta && "animate-bounce",
        )}
      >
        <Icona className="h-5 w-5" />
        {nelNumero > 0 && (
          <span
            className={cn(
              "absolute -right-0.5 -top-0.5 grid h-4 min-w-4 place-items-center rounded-full px-1 text-[10px] font-semibold text-white",
              comunicazioni ? "bg-sky-600" : "bg-red-500",
            )}
          >
            {nelNumero > 9 ? "9+" : nelNumero}
          </span>
        )}
      </button>
      {aperto && (
        <>
          {/* più stretta e più densa, come la sveglia dei progetti */}
          <div className="absolute right-0 top-11 z-40 max-h-[75vh] w-[min(94vw,24rem)] overflow-y-auto rounded-xl border border-slate-200 bg-white shadow-lg">
            <div className="sticky top-0 z-10 flex items-center justify-between gap-2 border-b border-slate-100 bg-white px-2.5 py-1.5">
              <span className="text-sm font-semibold text-slate-800">
                {titolo}{" "}
                {nonLette > 0 && (
                  <span className="ml-1 rounded-full bg-slate-100 px-2 text-xs font-medium text-slate-500">
                    {nonLette}
                  </span>
                )}
              </span>
              <span className="flex items-center gap-1">
                {comunicazioni && (
                  <Link
                    href="/assistenza"
                    onClick={() => apri(false)}
                    className="rounded-lg border border-sky-200 px-2 py-0.5 text-[11px] font-medium text-sky-700 hover:bg-sky-50"
                  >
                    Apri Comunicazioni
                  </Link>
                )}
                {/* Interruttore: se ce ne sono da leggere le segna tutte
                    lette, altrimenti le rimette tutte da leggere. Vale solo
                    per le notifiche di questo stiker. */}
                {chiSei && feed.length > 0 && (
                  <button
                    type="button"
                    onClick={() =>
                      nonLette > 0
                        ? segnaTutteLette(chiSei.id, nellaScheda)
                        : segnaTutteNonLette(chiSei.id, nellaScheda)
                    }
                    className="rounded-lg border border-slate-200 px-2 py-0.5 text-[11px] text-slate-500 hover:bg-slate-50"
                  >
                    {nonLette > 0
                      ? schedaAttiva && !comunicazioni
                        ? "Segna fatte"
                        : "Tutte lette"
                      : "Tutte da leggere"}
                  </button>
                )}
              </span>
            </div>
            {/* LE SCHEDE DELLA CAMPANA (10/12/2026, task H1): il numero
                accanto è quante ce ne sono da leggere in quella scheda; il
                pulsante in alto «Segna fatte» vale solo per la scheda scelta */}
            {!comunicazioni && chiSei && tutte.length > 0 && (
              <div className="flex flex-wrap gap-1 border-b border-slate-100 px-2.5 py-1.5">
                {(["", ...CATEGORIE_AVVISO] as const).map((c) => {
                  const nonLetteQui = tutte.filter(
                    (n) => nonLettaDaMe(n) && (!c || categoriaAvviso(n) === c),
                  ).length;
                  return (
                    <button
                      key={c || "tutte"}
                      type="button"
                      onClick={() => setScheda(c)}
                      className={cn(
                        "rounded-full border px-2 py-0.5 text-[11px] font-medium",
                        scheda === c
                          ? "border-slate-800 bg-slate-800 text-white"
                          : "border-slate-200 text-slate-600 hover:bg-slate-50",
                      )}
                    >
                      {c === "" ? "Tutte" : CATEGORIA_AVVISO_LABELS[c]}
                      {nonLetteQui > 0 && <span className="ml-1 opacity-70">{nonLetteQui}</span>}
                    </button>
                  );
                })}
              </div>
            )}
            {/* per ambito: un clic e restano solo quelle (05/12/2026) */}
            {schedaAttiva === "comunicazioni" && chiSei && feed.length > 0 && (
              <div className="flex flex-wrap gap-1 border-b border-slate-100 px-2.5 py-1.5">
                {(["", ...AMBITI] as const).map((a) => {
                  const nonLetteQui = feed.filter(
                    (n) => !letta(n) && (!a || ambitoNotifica(n) === a),
                  ).length;
                  return (
                    <button
                      key={a || "tutte"}
                      type="button"
                      onClick={() => setSoloAmbito(a)}
                      className={cn(
                        "rounded-full border px-2 py-0.5 text-[11px] font-medium",
                        soloAmbito === a
                          ? "border-slate-800 bg-slate-800 text-white"
                          : "border-slate-200 text-slate-600 hover:bg-slate-50",
                      )}
                    >
                      {a === "" ? "Tutte" : AMBITO_LABELS[a]}
                      {nonLetteQui > 0 && <span className="ml-1 opacity-70">{nonLetteQui}</span>}
                    </button>
                  );
                })}
              </div>
            )}
            {!chiSei ? (
              <p className="px-4 py-8 text-center text-sm text-slate-400">
                Imposta &quot;Chi sei&quot; nel menu per vedere le tue
                notifiche.
              </p>
            ) : feed.length === 0 ? (
              <p className="px-4 py-8 text-center text-sm text-slate-400">
                {schedaAttiva === "comunicazioni"
                  ? "Nessuna comunicazione per te."
                  : schedaAttiva
                    ? `Nessuna notifica in ${CATEGORIA_AVVISO_LABELS[schedaAttiva]}.`
                    : "Nessuna notifica."}
              </p>
            ) : (
              <ul className="divide-y divide-slate-100">
                {visibili.map((n) => {
                  const eLetta = letta(n);
                  const priorita = prioritaDi(n);
                  return (
                    <li
                      key={n.id}
                      className={cn(
                        "px-2.5 py-1.5",
                        // come nella sveglia: verde chiaro = già gestita
                        eLetta ? "bg-emerald-50/60" : "bg-red-50/50",
                      )}
                    >
                      <div className="flex items-start gap-2">
                        <div className="min-w-0 flex-1">
                          <p className="text-xs leading-snug text-slate-700">
                            {/* PRIORITÀ della Comunicazione: il semaforo con
                                la sua parola, letto dal ticket vero. Si
                                guarda e basta: per cambiarla si entra nella
                                Comunicazione. */}
                            {priorita && (
                              <span
                                title={`Priorità ${PRIORITA_TESTO[priorita].toLowerCase()} — si cambia dentro la Comunicazione`}
                                className={cn(
                                  "mr-1.5 inline-flex items-center gap-1 rounded-full px-1.5 py-px align-[1px] text-[10px] font-semibold",
                                  PRIORITA_BADGE[priorita],
                                )}
                              >
                                <span
                                  className={cn(
                                    "h-1.5 w-1.5 rounded-full",
                                    priorita === "alta"
                                      ? "bg-red-500"
                                      : priorita === "media"
                                        ? "bg-amber-500"
                                        : "bg-emerald-500",
                                  )}
                                />
                                {PRIORITA_TESTO[priorita]}
                              </span>
                            )}
                            {n.testo}{" "}
                            {/* il tipo tra parentesi si salta quando il
                                testo comincia già con quella parola
                                ("Notifica: … (Notifica)" si legge male) */}
                            {!eComunicazione(n) &&
                              !n.testo
                                .toLowerCase()
                                .startsWith(
                                  TIPO_NOTIFICA_LABELS[n.tipo].toLowerCase(),
                                ) && (
                                <span className="text-[11px] text-slate-400">
                                  ({TIPO_NOTIFICA_LABELS[n.tipo]})
                                </span>
                              )}
                          </p>
                          <div className="mt-0.5 flex items-center gap-2 text-[11px]">
                            {n.href && (
                              <Link
                                href={n.href}
                                onClick={() => {
                                  // Entrarci = letta, anche senza gestirla.
                                  segnaNotificaLetta(n.id, chiSei.id);
                                  apri(false);
                                }}
                                className="font-medium text-blue-700 hover:underline"
                              >
                                › Dettagli
                              </Link>
                            )}
                            {/* LETTO / NON LETTO: la parola stessa è
                                l'interruttore, come gli stati nella
                                sveglia. Cliccandola la notifica diventa
                                verde chiaro; si può anche rimettere da
                                leggere. */}
                            <button
                              type="button"
                              onClick={() =>
                                cambiaStatoLettura(n.id, chiSei.id, !eLetta)
                              }
                              title={
                                eLetta
                                  ? "Letto — tocca per rimetterla da leggere"
                                  : "Tocca per segnarla come letta"
                              }
                              className={cn(
                                "rounded-md border px-1.5 py-0.5 text-[10px] font-semibold hover:opacity-80",
                                eLetta
                                  ? "border-emerald-200 bg-emerald-100 text-emerald-700"
                                  : "border-red-200 bg-red-100 text-red-700",
                              )}
                            >
                              {eLetta ? "Letto" : "Non letto"}
                            </button>
                            <span className="ml-auto text-slate-400">
                              {fmtQuando(n.createdAt)}
                            </span>
                          </div>
                        </div>
                      </div>
                    </li>
                  );
                })}
                {/* Le lette più vecchie di una settimana non ingombrano, ma
                    si possono richiamare: l'archivio vero è l'anagrafica. */}
                {(nascoste > 0 || ancheVecchie) && (
                  <li className="px-2.5 py-1.5 text-center">
                    <button
                      type="button"
                      onClick={() => setAncheVecchie(!ancheVecchie)}
                      className="text-[11px] font-medium text-blue-700 hover:underline"
                    >
                      {ancheVecchie
                        ? "Mostra solo le ultime"
                        : `Mostra anche le lette più vecchie (${nascoste})`}
                    </button>
                  </li>
                )}
              </ul>
            )}
          </div>
        </>
      )}
    </div>
  );
}
