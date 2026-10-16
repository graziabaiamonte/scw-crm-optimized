"use client";

// IL SELETTORE «SCEGLI» DEI PED (16/10/2026, proposta del 13/10 approvata
// dagli operativi con le risposte di Kristal). Prima: tutti i file di
// tutti i mesi in un mucchio, un clic agganciava subito, niente segni.
// Ora si naviga UNA cartella alla volta come in SharePoint:
// - si apre sulla cartella dell'ANNO della riga (il mese lo scelgono loro);
// - un clic mette la spunta (numerata nell'ordine dei clic), un altro la
//   toglie; quello che la riga ha già è segnato «già nella riga»;
// - i CAROSELLI si agganciano come CARTELLA intera: le slide (jpg per Meta,
//   pdf per LinkedIn) restano come le hanno messe loro, il cliente apre la
//   cartella e le vede;
// - anche i video dei reel si possono scegliere;
// - la lente apre l'anteprima grande, con precedente/successiva;
// - niente si aggancia finché non si preme «Aggiungi alla riga».
import { useCallback, useEffect, useMemo, useState } from "react";
import {
  ArrowUp,
  Check,
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  FileText,
  Folder,
  Image as ImageIcon,
  Play,
  Search,
  X,
  ZoomIn,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { getContatto, collegaCartellaSp } from "@/lib/contatti-store";
import type { MaterialeRiga } from "@/lib/piani-store";

type Voce = {
  nome: string;
  cartella: boolean;
  link?: string;
  miniatura?: string;
  tipo?: MaterialeRiga["tipo"];
  quanti?: number;
};

const MESI = [
  "gennaio",
  "febbraio",
  "marzo",
  "aprile",
  "maggio",
  "giugno",
  "luglio",
  "agosto",
  "settembre",
  "ottobre",
  "novembre",
  "dicembre",
];

/** Il mese scritto nel nome della cartella, anche coi nomi disordinati
 *  («05 MAGGIO», «06 giugno», «07. luglio», «novembre»). -1 = nessuno. */
const meseDelNome = (nome: string) => {
  const n = nome.toLowerCase();
  return MESI.findIndex((m) => n.includes(m));
};

/** In ordine «umano»: le cartelle prima; i mesi in ordine di calendario;
 *  i numeri come numeri (2, 3 … 9, 10, 14 e non 14 prima di 9). */
const inOrdine = (a: Voce, b: Voce) => {
  if (a.cartella !== b.cartella) return a.cartella ? -1 : 1;
  const ma = meseDelNome(a.nome);
  const mb = meseDelNome(b.nome);
  if (ma >= 0 && mb >= 0 && ma !== mb) return ma - mb;
  return a.nome.localeCompare(b.nome, "it", {
    numeric: true,
    sensitivity: "base",
  });
};

export function ScegliMateriale({
  cliente,
  clienteId,
  anno,
  giaNellaRiga,
  onAggiungi,
  onChiudi,
}: {
  cliente: string;
  clienteId?: string;
  /** l'anno della riga: si apre nella sua cartella */
  anno: string;
  /** i link che la riga ha già */
  giaNellaRiga: string[];
  onAggiungi: (scelte: MaterialeRiga[]) => void;
  onChiudi: () => void;
}) {
  const [stato, setStato] = useState<"carico" | "ok" | "manca">("carico");
  const [errore, setErrore] = useState("");
  const [baseId, setBaseId] = useState<string | undefined>();
  const [percorso, setPercorso] = useState<string[]>([]);
  const [cartellaUrl, setCartellaUrl] = useState<string | undefined>();
  const [voci, setVoci] = useState<Voce[]>([]);
  const [cerca, setCerca] = useState("");
  // le scelte, nell'ordine dei clic
  const [scelte, setScelte] = useState<MaterialeRiga[]>([]);
  // l'anteprima grande: l'indice tra i FILE della cartella
  const [grande, setGrande] = useState<number | null>(null);

  const gia = useMemo(() => new Set(giaNellaRiga), [giaNellaRiga]);

  // legge una cartella (le scritture di stato arrivano dopo la risposta)
  const carica = useCallback(
    async (dove: string[], primaVolta = false) => {
      try {
        const r = await fetch("/api/archivio/contenuti-piano", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({
            cliente,
            // la cartella collegata all'azienda: la trova anche se il
            // nome è cambiato (13/10/2026)
            cartellaId: getContatto(clienteId)?.cartellaSpId,
            baseId,
            percorso: dove,
            anno: primaVolta ? anno : undefined,
          }),
        });
        const j = await r.json();
        if (!j.ok) {
          setErrore(j.errore ?? "L'archivio non risponde.");
          setStato("manca");
          return;
        }
        // trovata (anche dal nome): da ora l'azienda se la ricorda
        if (j.cartella) collegaCartellaSp(clienteId, j.cartella);
        setBaseId(j.baseId);
        setPercorso(j.percorso ?? []);
        setCartellaUrl(j.cartellaUrl);
        setVoci(((j.voci ?? []) as Voce[]).slice().sort(inOrdine));
        setStato("ok");
      } catch {
        setErrore("L'archivio SharePoint non risponde.");
        setStato("manca");
      }
    },
    [cliente, clienteId, baseId, anno],
  );

  // la prima apertura: nella cartella dell'anno
  useEffect(() => {
    void Promise.resolve().then(() => carica([], true));
    // eslint-disable-next-line react-hooks/exhaustive-deps -- solo all'apertura
  }, []);

  // entrare in un'altra cartella
  const apri = (dove: string[]) => {
    setStato("carico");
    setCerca("");
    setGrande(null);
    carica(dove);
  };

  const visibili = voci.filter(
    (v) => !cerca || v.nome.toLowerCase().includes(cerca.toLowerCase()),
  );
  const cartelle = visibili.filter((v) => v.cartella);
  const files = visibili.filter((v) => !v.cartella);

  const posto = (link?: string) =>
    link ? scelte.findIndex((s) => s.link === link) : -1;

  const commuta = (v: Voce) => {
    if (!v.link || gia.has(v.link)) return;
    const i = posto(v.link);
    if (i >= 0) setScelte(scelte.filter((_, j) => j !== i));
    else
      setScelte([
        ...scelte,
        {
          link: v.link,
          nome: v.nome,
          cartella: v.cartella || undefined,
          tipo: v.cartella ? undefined : v.tipo,
        },
      ]);
  };

  // la cartella dove si è, come voce (per «Scegli questa cartella»): solo
  // se ha dei file suoi (un carosello), non per l'anno o il mese
  const questaCartella: Voce | null =
    percorso.length > 0 && cartellaUrl && voci.some((v) => !v.cartella)
      ? { nome: percorso[percorso.length - 1], cartella: true, link: cartellaUrl }
      : null;

  // frecce e Esc nell'anteprima grande
  useEffect(() => {
    if (grande === null) return;
    const tasto = (e: KeyboardEvent) => {
      if (e.key === "Escape") setGrande(null);
      if (e.key === "ArrowLeft") setGrande((g) => (g !== null && g > 0 ? g - 1 : g));
      if (e.key === "ArrowRight")
        setGrande((g) => (g !== null && g < files.length - 1 ? g + 1 : g));
    };
    window.addEventListener("keydown", tasto);
    return () => window.removeEventListener("keydown", tasto);
  }, [grande, files.length]);

  const inGrande = grande !== null ? files[grande] : undefined;

  return (
    <div
      className="fixed inset-0 z-50 grid place-items-center bg-slate-900/40 p-3"
      onClick={onChiudi}
    >
      <div
        className="flex max-h-[88vh] w-full max-w-4xl flex-col rounded-xl border border-slate-200 bg-white shadow-xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* testa: titolo, SharePoint, chiudi */}
        <div className="flex flex-wrap items-center gap-2 border-b border-slate-100 px-3 py-2">
          <p className="flex items-center gap-1.5 text-xs font-semibold text-slate-700">
            <ImageIcon className="h-4 w-4 text-slate-400" /> Scegli il materiale
            <span className="font-normal text-slate-400">— {cliente}</span>
          </p>
          {cartellaUrl && (
            <a
              href={cartellaUrl}
              target="_blank"
              rel="noopener noreferrer"
              title="Apre questa cartella su SharePoint (per caricare o rinominare)"
              className="ml-auto inline-flex items-center gap-1 text-[11px] font-medium text-blue-700 hover:underline"
            >
              <ExternalLink className="h-3 w-3" /> apri in SharePoint
            </a>
          )}
          <button
            type="button"
            onClick={onChiudi}
            aria-label="Chiudi"
            className={cn(
              "rounded p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700",
              !cartellaUrl && "ml-auto",
            )}
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* il percorso, la ricerca, «scegli questa cartella» */}
        <div className="flex flex-wrap items-center gap-1.5 border-b border-slate-100 px-3 py-1.5">
          <button
            type="button"
            onClick={() => apri(percorso.slice(0, -1))}
            disabled={percorso.length === 0 || stato === "carico"}
            title="Torna su di una cartella"
            className="rounded p-1 text-slate-500 hover:bg-slate-100 disabled:opacity-30"
          >
            <ArrowUp className="h-3.5 w-3.5" />
          </button>
          <nav className="flex min-w-0 flex-wrap items-center gap-0.5 text-[11px]">
            <button
              type="button"
              onClick={() => apri([])}
              className="rounded px-1 py-0.5 font-medium text-blue-700 hover:bg-blue-50"
            >
              Contenuti grafici
            </button>
            {percorso.map((p, i) => (
              <span key={i} className="flex items-center gap-0.5">
                <ChevronRight className="h-3 w-3 text-slate-300" />
                {i === percorso.length - 1 ? (
                  <span className="px-1 py-0.5 font-semibold text-slate-700">{p}</span>
                ) : (
                  <button
                    type="button"
                    onClick={() => apri(percorso.slice(0, i + 1))}
                    className="rounded px-1 py-0.5 font-medium text-blue-700 hover:bg-blue-50"
                  >
                    {p}
                  </button>
                )}
              </span>
            ))}
          </nav>
          <div className="ml-auto flex items-center gap-1.5">
            {questaCartella && (
              <button
                type="button"
                onClick={() => commuta(questaCartella)}
                disabled={gia.has(questaCartella.link!)}
                title="Aggancia alla riga la cartella intera (caroselli: jpg per Meta, pdf per LinkedIn)"
                className={cn(
                  "inline-flex items-center gap-1 rounded-lg border px-2 py-1 text-[11px] font-medium disabled:opacity-50",
                  posto(questaCartella.link) >= 0
                    ? "border-blue-500 bg-blue-600 text-white"
                    : "border-slate-200 text-slate-700 hover:bg-slate-50",
                )}
              >
                {posto(questaCartella.link) >= 0 ? (
                  <Check className="h-3 w-3" />
                ) : (
                  <Folder className="h-3 w-3" />
                )}
                {gia.has(questaCartella.link!)
                  ? "Cartella già nella riga"
                  : "Scegli questa cartella"}
              </button>
            )}
            <label className="relative">
              <Search className="pointer-events-none absolute left-1.5 top-1/2 h-3 w-3 -translate-y-1/2 text-slate-400" />
              <input
                value={cerca}
                onChange={(e) => setCerca(e.target.value)}
                placeholder="Cerca qui…"
                className="w-32 rounded-md border border-slate-200 bg-white py-1 pl-6 pr-2 text-[11px] text-slate-900 placeholder:text-slate-400 focus:outline focus:outline-2 focus:outline-slate-900"
              />
            </label>
          </div>
        </div>

        {/* il contenuto della cartella */}
        <div className="min-h-[12rem] flex-1 overflow-y-auto px-3 py-2">
          {stato === "carico" && (
            <p className="py-2 text-xs text-slate-400">Leggo l&apos;archivio…</p>
          )}
          {stato === "manca" && (
            <p className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-800">
              ⚠️ {errore} I contenuti si caricano lì: Condivisa → Piani Mensili →
              Contenuti grafici definitivi piani.
            </p>
          )}
          {stato === "ok" && visibili.length === 0 && (
            <p className="py-2 text-xs text-slate-400">
              {cerca
                ? "Niente con questo nome in questa cartella."
                : "La cartella è vuota: quando ci caricate le grafiche definitive, compaiono qui."}
            </p>
          )}

          {stato === "ok" && cartelle.length > 0 && (
            <div className="mb-2 grid grid-cols-2 gap-1.5 sm:grid-cols-3 lg:grid-cols-4">
              {cartelle.map((v) => {
                const n = posto(v.link);
                const giaQui = !!v.link && gia.has(v.link);
                return (
                  <div
                    key={v.nome}
                    className={cn(
                      "flex items-center gap-1 rounded-lg border px-1.5 py-1",
                      n >= 0 ? "border-blue-500 bg-blue-50" : "border-slate-200",
                    )}
                  >
                    <button
                      type="button"
                      onClick={() => apri([...percorso, v.nome])}
                      title={`Entra in «${v.nome}»`}
                      className="flex min-w-0 flex-1 items-center gap-1.5 text-left"
                    >
                      <Folder className="h-4 w-4 shrink-0 fill-amber-100 text-amber-500" />
                      <span className="truncate text-[11px] font-medium text-slate-700">
                        {v.nome}
                      </span>
                      {v.quanti != null && (
                        <span className="shrink-0 text-[9px] text-slate-400">{v.quanti}</span>
                      )}
                    </button>
                    {giaQui ? (
                      <span className="shrink-0 text-[9px] text-emerald-700">già nella riga</span>
                    ) : (
                      <button
                        type="button"
                        onClick={() => commuta(v)}
                        title="Scegli la cartella intera (carosello)"
                        className={cn(
                          "grid h-5 min-w-5 shrink-0 place-items-center rounded border px-1 text-[10px] font-bold",
                          n >= 0
                            ? "border-blue-600 bg-blue-600 text-white"
                            : "border-slate-300 text-transparent hover:border-blue-400",
                        )}
                      >
                        {n >= 0 ? n + 1 : <Check className="h-3 w-3" />}
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          )}

          {stato === "ok" && files.length > 0 && (
            <div className="grid grid-cols-3 gap-2 sm:grid-cols-4 lg:grid-cols-6">
              {files.map((v, i) => {
                const n = posto(v.link);
                const giaQui = !!v.link && gia.has(v.link);
                return (
                  <div
                    key={v.nome}
                    className={cn(
                      "group relative overflow-hidden rounded-lg border",
                      n >= 0
                        ? "border-blue-600 ring-2 ring-blue-500"
                        : "border-slate-200 hover:border-blue-400",
                      giaQui && "opacity-60",
                    )}
                  >
                    <button
                      type="button"
                      onClick={() => commuta(v)}
                      disabled={!v.link || giaQui}
                      title={giaQui ? "Già nella riga" : n >= 0 ? "Togli la spunta" : "Scegli"}
                      className="block w-full text-left"
                    >
                      <Anteprima v={v} piccola />
                      <span className="block truncate px-1 py-0.5 text-[9px] text-slate-500">
                        {v.nome}
                      </span>
                    </button>
                    {/* la spunta numerata, o «già nella riga» */}
                    {giaQui ? (
                      <span className="pointer-events-none absolute left-1 top-1 rounded bg-emerald-600 px-1 text-[9px] font-medium text-white">
                        già nella riga
                      </span>
                    ) : n >= 0 ? (
                      <span className="pointer-events-none absolute left-1 top-1 grid h-5 min-w-5 place-items-center rounded-full bg-blue-600 px-1 text-[10px] font-bold text-white shadow">
                        {n + 1}
                      </span>
                    ) : null}
                    <button
                      type="button"
                      onClick={() => setGrande(i)}
                      aria-label="Anteprima grande"
                      title="Anteprima grande"
                      className="absolute right-1 top-1 grid h-5 w-5 place-items-center rounded bg-white/90 text-slate-600 opacity-0 shadow group-hover:opacity-100"
                    >
                      <ZoomIn className="h-3 w-3" />
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* piede: quante scelte, annulla, aggiungi */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 px-3 py-2">
          <span className="text-[11px] text-slate-500">
            {scelte.length === 0
              ? "Clicca per scegliere: file, video o una cartella intera (caroselli)."
              : `${scelte.length} ${scelte.length === 1 ? "scelta" : "scelte"} · la riga ne ha già ${giaNellaRiga.length}`}
          </span>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={onChiudi}
              className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-50"
            >
              Annulla
            </button>
            <button
              type="button"
              onClick={() => {
                onAggiungi(scelte);
                onChiudi();
              }}
              disabled={scelte.length === 0}
              className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-medium text-white hover:bg-slate-800 disabled:opacity-40"
            >
              <Check className="h-3.5 w-3.5" />
              {scelte.length > 0
                ? `Aggiungi ${scelte.length} alla riga`
                : "Aggiungi alla riga"}
            </button>
          </div>
        </div>
      </div>

      {/* L'ANTEPRIMA GRANDE, con precedente/successiva */}
      {inGrande && grande !== null && (
        <div
          className="fixed inset-0 z-[60] grid place-items-center bg-slate-900/80 p-4"
          onClick={(e) => {
            e.stopPropagation();
            setGrande(null);
          }}
        >
          <div
            className="flex max-h-full w-full max-w-3xl flex-col gap-2"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center gap-2 text-xs text-white">
              <span className="truncate font-medium">{inGrande.nome}</span>
              <span className="text-white/60">
                {grande + 1} di {files.length}
              </span>
              <button
                type="button"
                onClick={() => setGrande(null)}
                aria-label="Chiudi l'anteprima"
                className="ml-auto rounded p-1 text-white/80 hover:bg-white/10"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="relative grid min-h-[16rem] place-items-center rounded-lg bg-black/40">
              <Anteprima v={inGrande} />
              <button
                type="button"
                onClick={() => setGrande(grande - 1)}
                disabled={grande === 0}
                aria-label="Precedente"
                className="absolute left-2 top-1/2 grid h-8 w-8 -translate-y-1/2 place-items-center rounded-full bg-white/90 text-slate-700 shadow disabled:opacity-30"
              >
                <ChevronLeft className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={() => setGrande(grande + 1)}
                disabled={grande === files.length - 1}
                aria-label="Successiva"
                className="absolute right-2 top-1/2 grid h-8 w-8 -translate-y-1/2 place-items-center rounded-full bg-white/90 text-slate-700 shadow disabled:opacity-30"
              >
                <ChevronRight className="h-4 w-4" />
              </button>
            </div>
            <div className="flex items-center justify-center gap-2">
              {inGrande.link && gia.has(inGrande.link) ? (
                <span className="rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-medium text-white">
                  Già nella riga
                </span>
              ) : (
                <button
                  type="button"
                  onClick={() => commuta(inGrande)}
                  className={cn(
                    "inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium",
                    posto(inGrande.link) >= 0
                      ? "bg-blue-600 text-white"
                      : "bg-white text-slate-800 hover:bg-slate-100",
                  )}
                >
                  <Check className="h-3.5 w-3.5" />
                  {posto(inGrande.link) >= 0
                    ? `Scelta n. ${posto(inGrande.link) + 1} — togli`
                    : "Scegli"}
                </button>
              )}
              {inGrande.link && (
                <a
                  href={inGrande.link}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 rounded-lg bg-white/10 px-3 py-1.5 text-xs font-medium text-white hover:bg-white/20"
                >
                  <ExternalLink className="h-3.5 w-3.5" />
                  {inGrande.tipo === "video" ? "guarda il video in SharePoint" : "apri in SharePoint"}
                </a>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

/** La miniatura di Microsoft (o un segnaposto), con il segno del video o
 *  del PDF. */
function Anteprima({ v, piccola }: { v: Voce; piccola?: boolean }) {
  return (
    <span className={cn("relative block", piccola ? "aspect-square w-full" : "")}>
      {v.miniatura ? (
        // eslint-disable-next-line @next/next/no-img-element -- miniatura Microsoft a tempo, niente ottimizzatore
        <img
          src={v.miniatura}
          alt={v.nome}
          className={cn(
            "bg-slate-50",
            piccola
              ? "h-full w-full object-cover"
              : "max-h-[70vh] max-w-full object-contain",
          )}
        />
      ) : (
        <span
          className={cn(
            "grid place-items-center bg-slate-50 px-1 text-center text-[9px] leading-tight text-slate-400",
            piccola ? "h-full w-full" : "h-64 w-64 rounded",
          )}
        >
          {v.tipo === "pdf" ? <FileText className="h-6 w-6" /> : v.nome}
        </span>
      )}
      {v.tipo === "video" && (
        <span className="pointer-events-none absolute inset-0 grid place-items-center">
          <span className="grid h-8 w-8 place-items-center rounded-full bg-black/55 text-white">
            <Play className="h-4 w-4 fill-white" />
          </span>
        </span>
      )}
      {v.tipo === "pdf" && (
        <span className="pointer-events-none absolute bottom-1 right-1 rounded bg-red-600 px-1 text-[8px] font-bold text-white">
          PDF
        </span>
      )}
    </span>
  );
}
