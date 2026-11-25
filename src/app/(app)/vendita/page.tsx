"use client";

import { useState } from "react";
import Link from "next/link";
import {
  Plus,
  Phone,
  CalendarClock,
  ListTodo,
  UserPlus,
  Trash2,
  Check,
  X,
  MapPin,
  LocateFixed,
  Tag,
  Euro,
  Upload,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { SceltaAree, erroreAree } from "@/components/scelta-aree";
import {
  AvvisoAziendeSimili,
  useControlloDoppioni,
} from "@/components/avviso-aziende-simili";
import { useRole } from "@/components/role-context";
import {
  addContatto,
  removeContatto,
  toggleFatto,
  updateContatto,
  spostaInZona,
  componiIndirizzo,
  useContatti,
  relazioneDi,
  zoneVisibili,
  STAGES,
  STAGE_LABELS,
  RELAZIONE_LABELS,
  RELAZIONE_SINGOLARE,
  FONTI,
  FONTE_LABELS,
  TEMPERATURE,
  TEMP_LABELS,
  MOTIVI_PERSO,
  type TipoContatto,
  type PipelineStage,
  type Relazione,
  type Fonte,
  type Temperatura,
  type Contatto,
} from "@/lib/contatti-store";
import { useVenditori } from "@/lib/venditori-store";
import { PipelineBoard } from "@/components/pipeline-board";
import { ImportaAnagrafica } from "@/components/importa-anagrafica";
import dynamic from "next/dynamic";

// La mappa usa Leaflet (accede a window) → solo client, niente SSR.
const MappaClienti = dynamic(() => import("@/components/mappa-clienti"), {
  ssr: false,
  loading: () => (
    <div className="rounded-xl border border-dashed border-slate-200 px-4 py-16 text-center text-sm text-slate-400">
      Carico la mappa…
    </div>
  ),
});

const TIPI: {
  key: TipoContatto;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  badge: string;
}[] = [
  { key: "lead", label: "Lead", icon: UserPlus, badge: "bg-emerald-100 text-emerald-700" },
  { key: "chiamare", label: "Da chiamare", icon: Phone, badge: "bg-blue-100 text-blue-700" },
  { key: "incontrare", label: "Da incontrare", icon: CalendarClock, badge: "bg-violet-100 text-violet-700" },
  { key: "da_fare", label: "Da fare", icon: ListTodo, badge: "bg-amber-100 text-amber-700" },
];

const metaOf = (t: TipoContatto) => TIPI.find((x) => x.key === t)!;

// Colore del badge zona per le anagrafiche non-contatto.
const RELAZIONE_BADGE: Record<Relazione, string> = {
  contatto: "bg-slate-100 text-slate-700",
  cliente: "bg-emerald-100 text-emerald-700",
  partner: "bg-indigo-100 text-indigo-700",
  fornitore: "bg-amber-100 text-amber-700",
};

// Sottotitolo di ogni zona.
const ZONA_SOTTOTITOLO: Record<Relazione, string> = {
  contatto: "Segna al volo un lead o qualcuno da chiamare / incontrare.",
  cliente: "Chi ha già acquistato: storico, contratti e scadenze.",
  partner: "Le tue partnership commerciali.",
  fornitore: "I fornitori dell'azienda (visibile solo a direzione e capo).",
};

// Etichetta del campo "quando" in base al tipo (niente orario per i lead).
const TIME_LABEL: Partial<Record<TipoContatto, string>> = {
  chiamare: "Quando chiamare",
  incontrare: "Data e ora appuntamento",
  da_fare: "Entro quando",
};

export default function VenditaPage() {
  const { role } = useRole();
  const contatti = useContatti();
  const [open, setOpen] = useState(false);
  const [importOpen, setImportOpen] = useState(false);
  const [filtro, setFiltro] = useState<TipoContatto | "tutti">("tutti");
  const [filtroTemp, setFiltroTemp] = useState<Temperatura | "tutte">("tutte");
  const [vista, setVista] = useState<"lista" | "pipeline" | "mappa">("lista");

  // Zone visibili in base al ruolo (Fornitori solo direttore + capo).
  const zone = zoneVisibili(role);
  const [zonaAttivaRaw, setZonaAttiva] = useState<Relazione>("contatto");
  const zona = zone.includes(zonaAttivaRaw) ? zonaAttivaRaw : "contatto";
  const isContatti = zona === "contatto";

  // Anagrafiche della zona corrente.
  const dellaZona = contatti.filter((c) => relazioneDi(c) === zona);

  const visibili = dellaZona.filter((c) => {
    if (isContatti && filtro !== "tutti" && c.tipo !== filtro) return false;
    if (isContatti && filtroTemp !== "tutte" && c.temperatura !== filtroTemp)
      return false;
    return true;
  });

  // Numeri chiave (solo zona Contatti).
  const lead = dellaZona.filter((c) => c.tipo === "lead");
  const inPipeline = lead.filter(
    (l) => !["vinto", "perso"].includes(l.stage ?? "nuovo"),
  ).length;
  const vinti = lead.filter((l) => l.stage === "vinto").length;
  const daFare = dellaZona.filter((c) => c.tipo !== "lead" && !c.fatto).length;

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold text-slate-900">
            {RELAZIONE_LABELS[zona]}
          </h1>
          <p className="text-sm text-slate-500">{ZONA_SOTTOTITOLO[zona]}</p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => {
              setImportOpen((v) => !v);
              setOpen(false);
            }}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
          >
            <Upload className="h-4 w-4" /> Importa
          </button>
          <button
            type="button"
            onClick={() => {
              setOpen((v) => !v);
              setImportOpen(false);
            }}
            className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3 py-2 text-sm font-medium text-white hover:bg-slate-800"
          >
            {open ? <X className="h-4 w-4" /> : <Plus className="h-4 w-4" />}
            {open ? "Chiudi" : "Nuovo"}
          </button>
        </div>
      </div>

      {/* Tab zona: Contatti / Clienti / Partner / Fornitori */}
      <div className="flex flex-wrap gap-1.5">
        {zone.map((z) => (
          <Chip
            key={z}
            active={zona === z}
            onClick={() => {
              setZonaAttiva(z);
              setFiltro("tutti");
              setFiltroTemp("tutte");
              setVista("lista");
            }}
          >
            {RELAZIONE_LABELS[z]}
            <span className="ml-1 text-xs opacity-70">
              {contatti.filter((c) => relazioneDi(c) === z).length}
            </span>
          </Chip>
        ))}
      </div>

      {importOpen && (
        <ImportaAnagrafica
          zonaIniziale={zona}
          onDone={() => setImportOpen(false)}
        />
      )}

      {/* Numeri chiave — solo per la zona Contatti */}
      {isContatti && (
        <div className="grid grid-cols-4 gap-2">
          <MiniStat label="Lead" value={lead.length} />
          <MiniStat label="In pipeline" value={inPipeline} />
          <MiniStat label="Vinti" value={vinti} accent="text-emerald-600" />
          <MiniStat label="Da fare" value={daFare} />
        </div>
      )}

      {open && (
        <NuovoContattoForm zona={zona} onDone={() => setOpen(false)} />
      )}

      {/* Toggle Lista / Pipeline / Mappa — solo per la zona Contatti */}
      {isContatti && (
        <div className="flex gap-1.5">
          <Chip active={vista === "lista"} onClick={() => setVista("lista")}>
            Lista
          </Chip>
          <Chip active={vista === "pipeline"} onClick={() => setVista("pipeline")}>
            Pipeline
          </Chip>
          <Chip active={vista === "mappa"} onClick={() => setVista("mappa")}>
            Mappa
          </Chip>
        </div>
      )}

      {isContatti && vista === "pipeline" ? (
        <PipelineBoard />
      ) : isContatti && vista === "mappa" ? (
        <MappaClienti />
      ) : (
        <>
          {isContatti && (
            <div className="space-y-2">
              <div className="flex flex-wrap gap-2">
                <Chip active={filtro === "tutti"} onClick={() => setFiltro("tutti")}>
                  Tutti
                </Chip>
                {TIPI.map((t) => (
                  <Chip
                    key={t.key}
                    active={filtro === t.key}
                    onClick={() => setFiltro(t.key)}
                  >
                    {t.label}
                  </Chip>
                ))}
              </div>
              <div className="flex flex-wrap gap-2">
                <Chip
                  active={filtroTemp === "tutte"}
                  onClick={() => setFiltroTemp("tutte")}
                >
                  Ogni temperatura
                </Chip>
                {TEMPERATURE.map((t) => (
                  <Chip
                    key={t}
                    active={filtroTemp === t}
                    onClick={() => setFiltroTemp(t)}
                  >
                    {TEMP_LABELS[t]}
                  </Chip>
                ))}
              </div>
            </div>
          )}

          {visibili.length === 0 ? (
            <div className="rounded-xl border border-dashed border-slate-200 px-4 py-12 text-center text-sm text-slate-400">
              Nessuna voce in <strong>{RELAZIONE_LABELS[zona]}</strong>. Tocca{" "}
              <strong>Nuovo</strong> per aggiungerne una.
            </div>
          ) : (
            <ul className="space-y-2">
              {visibili.map((c) => (
                <ContattoCard key={c.id} c={c} zoneVisibili={zone} />
              ))}
            </ul>
          )}
        </>
      )}
    </div>
  );
}

function ContattoCard({
  c,
  zoneVisibili,
}: {
  c: Contatto;
  zoneVisibili: Relazione[];
}) {
  const rel = relazioneDi(c);
  const isContatto = rel === "contatto";
  const m = metaOf(c.tipo);
  const Icon = m.icon;
  const titolo = c.azienda || c.nome;
  const sotto = c.azienda && c.nome ? c.nome : undefined;

  return (
    <li className="flex items-center gap-3 rounded-xl border border-slate-200 bg-white p-3">
      {isContatto && (
        <button
          type="button"
          onClick={() => toggleFatto(c.id)}
          aria-label="Segna come fatto"
          className={cn(
            "grid h-6 w-6 shrink-0 place-items-center rounded-full border transition-colors",
            c.fatto
              ? "border-slate-900 bg-slate-900 text-white"
              : "border-slate-300 text-transparent",
          )}
        >
          <Check className="h-4 w-4" />
        </button>
      )}

      <div className="min-w-0 flex-1">
        <Link
          href={`/vendita/${c.id}`}
          className={cn(
            "block truncate font-medium text-slate-900 hover:underline",
            c.fatto && "text-slate-400 line-through",
          )}
        >
          {titolo}
          {sotto && <span className="font-normal text-slate-400"> · {sotto}</span>}
        </Link>
        <div className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs">
          {/* Badge: tipo per i contatti, zona per gli altri */}
          {isContatto ? (
            <span
              className={cn(
                "inline-flex items-center gap-1 rounded-full px-2 py-0.5 font-medium",
                m.badge,
              )}
            >
              <Icon className="h-3 w-3" />
              {m.label}
            </span>
          ) : (
            <span
              className={cn(
                "inline-flex items-center gap-1 rounded-full px-2 py-0.5 font-medium",
                RELAZIONE_BADGE[rel],
              )}
            >
              {RELAZIONE_SINGOLARE[rel]}
            </span>
          )}

          {isContatto && c.tipo === "lead" && (
            <select
              value={c.stage ?? "nuovo"}
              onChange={(e) =>
                updateContatto(c.id, {
                  stage: e.target.value as PipelineStage,
                })
              }
              className="rounded-full border border-slate-200 bg-white px-2 py-0.5 text-xs text-slate-600"
              aria-label="Stadio pipeline"
            >
              {STAGES.map((s) => (
                <option key={s} value={s}>
                  {STAGE_LABELS[s]}
                </option>
              ))}
            </select>
          )}

          {c.temperatura && (
            <span className="rounded-full bg-slate-100 px-2 py-0.5 text-slate-600">
              {TEMP_LABELS[c.temperatura]}
            </span>
          )}
          {c.fonte && (
            <span className="text-slate-400">{FONTE_LABELS[c.fonte]}</span>
          )}
          {c.valorePotenziale != null && (
            <span className="inline-flex items-center gap-0.5 text-slate-500">
              <Euro className="h-3 w-3" />
              {c.valorePotenziale.toLocaleString("it-IT")}
            </span>
          )}
          {c.motivoPerdita && c.stage === "perso" && (
            <span className="rounded-full bg-red-50 px-2 py-0.5 text-red-600">
              Perso: {c.motivoPerdita}
            </span>
          )}
          {c.quando && (
            <span className="inline-flex items-center gap-1 text-slate-500">
              <CalendarClock className="h-3 w-3" />
              {new Date(c.quando).toLocaleString("it-IT", {
                day: "2-digit",
                month: "2-digit",
                hour: "2-digit",
                minute: "2-digit",
              })}
            </span>
          )}
          {c.indirizzo && (
            <span className="inline-flex items-center gap-1 text-slate-500">
              <MapPin className="h-3 w-3" />
              <span className="max-w-[10rem] truncate">{c.indirizzo}</span>
            </span>
          )}
          {c.settore && <span className="text-slate-400">{c.settore}</span>}
          {c.tags?.map((t) => (
            <span
              key={t}
              className="inline-flex items-center gap-0.5 rounded-full bg-slate-100 px-2 py-0.5 text-slate-500"
            >
              <Tag className="h-3 w-3" />
              {t}
            </span>
          ))}
        </div>
        {c.note && (
          <p className="mt-1 line-clamp-2 text-xs text-slate-400">{c.note}</p>
        )}
      </div>

      {/* Sposta in un'altra zona */}
      <div className="relative shrink-0">
        <select
          value={rel}
          onChange={(e) => spostaInZona(c.id, e.target.value as Relazione)}
          aria-label="Sposta in zona"
          title="Sposta in zona"
          className="h-9 rounded-lg border border-slate-200 bg-white px-2 text-xs text-slate-500 hover:bg-slate-50"
        >
          {zoneVisibili.map((z) => (
            <option key={z} value={z}>
              {RELAZIONE_SINGOLARE[z]}
            </option>
          ))}
        </select>
      </div>

      {c.telefono && (
        <a
          href={`tel:${c.telefono}`}
          aria-label="Chiama"
          className="grid h-9 w-9 shrink-0 place-items-center rounded-lg text-slate-500 hover:bg-slate-100"
        >
          <Phone className="h-4 w-4" />
        </a>
      )}
      <button
        type="button"
        onClick={() => removeContatto(c.id)}
        aria-label="Elimina"
        className="grid h-9 w-9 shrink-0 place-items-center rounded-lg text-slate-400 hover:bg-red-50 hover:text-red-600"
      >
        <Trash2 className="h-4 w-4" />
      </button>
    </li>
  );
}

function MiniStat({
  label,
  value,
  accent,
}: {
  label: string;
  value: number;
  accent?: string;
}) {
  return (
    <div className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-center">
      <div className={cn("text-lg font-semibold text-slate-900", accent)}>
        {value}
      </div>
      <div className="text-[11px] text-slate-500">{label}</div>
    </div>
  );
}

function Chip({
  active,
  onClick,
  children,
}: {
  active: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        "inline-flex items-center rounded-full border px-3 py-1 text-sm font-medium transition-colors",
        active
          ? "border-slate-900 bg-slate-900 text-white"
          : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50",
      )}
    >
      {children}
    </button>
  );
}

function NuovoContattoForm({
  zona,
  onDone,
}: {
  zona: Relazione;
  onDone: () => void;
}) {
  const venditori = useVenditori();
  const isContatti = zona === "contatto";
  const [tipo, setTipo] = useState<TipoContatto>("lead");
  const [azienda, setAzienda] = useState("");
  const [nome, setNome] = useState("");
  const [telefono, setTelefono] = useState("");
  const [settore, setSettore] = useState("");
  const [stage, setStage] = useState<PipelineStage>("nuovo");
  const [venditore, setVenditore] = useState("");
  const [via, setVia] = useState("");
  const [citta, setCitta] = useState("");
  const [provincia, setProvincia] = useState("");
  const [cap, setCap] = useState("");
  const [coords, setCoords] = useState<{ lat: number; lng: number } | null>(null);
  const [quando, setQuando] = useState("");
  const [note, setNote] = useState("");
  const [gps, setGps] = useState<"idle" | "loading" | "error">("idle");
  // Classificazione (solo zona Contatti)
  const [fonte, setFonte] = useState<Fonte | "">("");
  const [temperatura, setTemperatura] = useState<Temperatura | "">("");
  const [valore, setValore] = useState("");
  const [tags, setTags] = useState("");
  const [motivoPerdita, setMotivoPerdita] = useState("");
  // le aree operative: almeno una (25/11/2026)
  const [aree, setAree] = useState<string[]>([]);
  const [provato, setProvato] = useState(false);
  // ESISTE GIÀ? (13/10/2026, il caso Canobbio)
  const doppioni = useControlloDoppioni({
    nome: azienda.trim() || nome.trim(),
    telefono,
  });
  const [insistito, setInsistito] = useState(false);

  // Campi mostrati in base al tipo — così il venditore vede solo l'essenziale.
  const showTime = isContatti && tipo !== "lead";
  const showGps = isContatti && tipo === "incontrare"; // posizione per l'appuntamento
  const showSettore = !isContatti || tipo === "lead";
  const showClassificazione = isContatti;

  const posizioneAttuale = () => {
    if (!navigator.geolocation) return;
    setGps("loading");
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const { latitude, longitude } = pos.coords;
        setCoords({ lat: latitude, lng: longitude });
        setGps("idle");
      },
      () => setGps("error"),
      { enableHighAccuracy: true, timeout: 8000 },
    );
  };

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!nome.trim() && !azienda.trim()) return;
    if (erroreAree(aree)) {
      setProvato(true);
      return;
    }
    if (doppioni.daControllare) {
      setInsistito(true);
      return;
    }
    const valoreNum = valore.trim() ? Number(valore.replace(",", ".")) : NaN;
    addContatto({
      // Fuori dalla zona Contatti il "tipo" è solo un contenitore neutro.
      tipo: isContatti ? tipo : "da_fare",
      relazione: zona,
      nome: nome.trim(),
      azienda: azienda.trim() || undefined,
      telefono: telefono.trim() || undefined,
      settore: showSettore ? settore.trim() || undefined : undefined,
      stage: isContatti && tipo === "lead" ? stage : undefined,
      venditore: venditore || undefined,
      via: via.trim() || undefined,
      citta: citta.trim() || undefined,
      provincia: provincia.trim() || undefined,
      cap: cap.trim() || undefined,
      indirizzo:
        componiIndirizzo({ via, citta, provincia, cap }) ||
        (coords
          ? `${coords.lat.toFixed(5)}, ${coords.lng.toFixed(5)}`
          : undefined),
      lat: coords?.lat,
      lng: coords?.lng,
      quando: showTime ? quando || undefined : undefined,
      note: note.trim() || undefined,
      fonte: showClassificazione ? fonte || undefined : undefined,
      temperatura: showClassificazione ? temperatura || undefined : undefined,
      valorePotenziale:
        showClassificazione && !Number.isNaN(valoreNum) ? valoreNum : undefined,
      tags: tags.trim()
        ? tags
            .split(",")
            .map((t) => t.trim())
            .filter(Boolean)
        : undefined,
      motivoPerdita:
        isContatti && tipo === "lead" && stage === "perso"
          ? motivoPerdita || undefined
          : undefined,
      clienteDal: zona === "cliente" ? new Date().toISOString() : undefined,
      areeOperative: aree,
    });
    // creata dopo «è un'altra»: lo sa la Proprietà (13/10/2026)
    doppioni.avvisaSeCreata(azienda.trim() || nome.trim());
    onDone();
  };

  return (
    <form
      onSubmit={submit}
      className="space-y-3 rounded-xl border border-slate-200 bg-white p-4"
    >
      {isContatti && (
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          {TIPI.map((t) => {
            const Icon = t.icon;
            const on = tipo === t.key;
            return (
              <button
                key={t.key}
                type="button"
                onClick={() => setTipo(t.key)}
                className={cn(
                  "flex items-center justify-center gap-1.5 rounded-lg border px-2 py-2 text-sm font-medium transition-colors",
                  on
                    ? "border-slate-900 bg-slate-900 text-white"
                    : "border-slate-200 bg-white text-slate-600",
                )}
              >
                <Icon className="h-4 w-4" />
                {t.label}
              </button>
            );
          })}
        </div>
      )}

      {/* B2B: azienda in evidenza, referente subito sotto */}
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Azienda">
          <input
            value={azienda}
            onChange={(e) => setAzienda(e.target.value)}
            autoFocus
            placeholder="Es. Rossi SRL"
            className="input"
          />
        </Field>
        <Field label="Referente">
          <input
            value={nome}
            onChange={(e) => setNome(e.target.value)}
            placeholder="Es. Mario Rossi"
            className="input"
          />
        </Field>
      </div>
      <AvvisoAziendeSimili
        simili={doppioni.simili}
        daControllare={doppioni.daControllare}
        onConferma={doppioni.conferma}
        insistito={insistito}
      />

      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Telefono">
          <input
            value={telefono}
            onChange={(e) => setTelefono(e.target.value)}
            type="tel"
            inputMode="tel"
            placeholder="Es. 333 1234567"
            className="input"
          />
        </Field>
        {showSettore && (
          <Field label="Settore">
            <input
              value={settore}
              onChange={(e) => setSettore(e.target.value)}
              placeholder="Es. Ristorazione"
              className="input"
            />
          </Field>
        )}
        {isContatti && tipo === "lead" && (
          <Field label="Stadio pipeline">
            <select
              value={stage}
              onChange={(e) => setStage(e.target.value as PipelineStage)}
              className="input"
            >
              {STAGES.map((s) => (
                <option key={s} value={s}>
                  {STAGE_LABELS[s]}
                </option>
              ))}
            </select>
          </Field>
        )}
        {showTime && (
          <Field label={TIME_LABEL[tipo] ?? "Quando"}>
            <input
              value={quando}
              onChange={(e) => setQuando(e.target.value)}
              type="datetime-local"
              className="input"
            />
          </Field>
        )}
      </div>

      {/* Classificazione lead — solo zona Contatti */}
      {showClassificazione && (
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Fonte">
            <select
              value={fonte}
              onChange={(e) => setFonte(e.target.value as Fonte | "")}
              className="input"
            >
              <option value="">— Non specificata —</option>
              {FONTI.map((f) => (
                <option key={f} value={f}>
                  {FONTE_LABELS[f]}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Temperatura">
            <select
              value={temperatura}
              onChange={(e) =>
                setTemperatura(e.target.value as Temperatura | "")
              }
              className="input"
            >
              <option value="">— Non specificata —</option>
              {TEMPERATURE.map((t) => (
                <option key={t} value={t}>
                  {TEMP_LABELS[t]}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Valore potenziale (€)">
            <input
              value={valore}
              onChange={(e) => setValore(e.target.value)}
              inputMode="decimal"
              placeholder="Es. 2500"
              className="input"
            />
          </Field>
          <Field label="Tag (separati da virgola)">
            <input
              value={tags}
              onChange={(e) => setTags(e.target.value)}
              placeholder="Es. urgente, e-commerce"
              className="input"
            />
          </Field>
          {tipo === "lead" && stage === "perso" && (
            <Field label="Motivo perdita">
              <select
                value={motivoPerdita}
                onChange={(e) => setMotivoPerdita(e.target.value)}
                className="input"
              >
                <option value="">— Seleziona —</option>
                {MOTIVI_PERSO.map((mv) => (
                  <option key={mv} value={mv}>
                    {mv}
                  </option>
                ))}
              </select>
            </Field>
          )}
        </div>
      )}

      {venditori.length > 0 && (
        <Field label="Venditore (rete vendita)">
          <select
            value={venditore}
            onChange={(e) => setVenditore(e.target.value)}
            className="input"
          >
            <option value="">Non assegnato</option>
            {venditori.map((v) => (
              <option key={v.id} value={v.nome}>
                {v.nome}
              </option>
            ))}
          </select>
        </Field>
      )}

      {/* Località — compilabile a mano (via, città, provincia, CAP) */}
      <div className="space-y-3 rounded-lg border border-slate-100 bg-slate-50/60 p-3">
        <div className="flex items-center justify-between">
          <span className="text-xs font-medium text-slate-500">Località</span>
          {showGps && (
            <button
              type="button"
              onClick={posizioneAttuale}
              title="Usa posizione attuale (per la mappa)"
              className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs text-slate-600 hover:bg-slate-100"
            >
              <LocateFixed className="h-3.5 w-3.5" />
              {gps === "loading" ? "…" : coords ? "Posizione ✓" : "GPS"}
            </button>
          )}
        </div>
        <Field label="Via e civico">
          <input
            value={via}
            onChange={(e) => setVia(e.target.value)}
            placeholder="Es. Via Roma 10"
            className="input"
          />
        </Field>
        <div className="grid gap-3 sm:grid-cols-3">
          <Field label="Città">
            <input
              value={citta}
              onChange={(e) => setCitta(e.target.value)}
              placeholder="Es. Milano"
              className="input"
            />
          </Field>
          <Field label="Provincia">
            <input
              value={provincia}
              onChange={(e) => setProvincia(e.target.value.toUpperCase())}
              placeholder="Es. MI"
              maxLength={4}
              className="input uppercase"
            />
          </Field>
          <Field label="CAP">
            <input
              value={cap}
              onChange={(e) => setCap(e.target.value)}
              inputMode="numeric"
              placeholder="Es. 20100"
              maxLength={5}
              className="input"
            />
          </Field>
        </div>
        {gps === "error" && (
          <span className="block text-xs text-red-500">
            Posizione non disponibile — inserisci l&apos;indirizzo a mano.
          </span>
        )}
      </div>

      <Field label="Info importanti (facoltative)">
        <textarea
          value={note}
          onChange={(e) => setNote(e.target.value)}
          rows={2}
          placeholder="Cosa serve per l'appuntamento, di cosa avete parlato…"
          className="input resize-none"
        />
      </Field>

      {/* le aree operative, obbligatorie (25/11/2026) */}
      <SceltaAree value={aree} onChange={setAree} mostraErrore={provato} />

      <div className="flex justify-end gap-2 pt-1">
        <button
          type="button"
          onClick={onDone}
          className="rounded-lg border border-slate-200 px-4 py-2 text-sm font-medium text-slate-600 hover:bg-slate-50"
        >
          Annulla
        </button>
        <button
          type="submit"
          className="rounded-lg bg-slate-900 px-4 py-2 text-sm font-medium text-white hover:bg-slate-800"
        >
          Salva {RELAZIONE_SINGOLARE[zona].toLowerCase()}
        </button>
      </div>
    </form>
  );
}

function Field({
  label,
  children,
}: {
  label: string;
  children: React.ReactNode;
}) {
  return (
    <label className="block">
      <span className="mb-1 block text-xs font-medium text-slate-500">
        {label}
      </span>
      {children}
    </label>
  );
}
