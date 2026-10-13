"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import {
  MapContainer,
  TileLayer,
  Marker,
  Popup,
  useMap,
  useMapEvents,
} from "react-leaflet";
import L from "leaflet";
import {
  AvvisoAziendeSimili,
  useControlloDoppioni,
} from "@/components/avviso-aziende-simili";
import "leaflet/dist/leaflet.css";
import { Search, MapPin, TriangleAlert, Plus } from "lucide-react";
import {
  useContatti,
  addContatto,
  STAGE_LABELS,
  STAGES,
  type Contatto,
  type PipelineStage,
} from "@/lib/contatti-store";

const STAGE_COLOR: Record<PipelineStage, string> = {
  nuovo: "#64748b",
  contattato: "#3b82f6",
  appuntamento: "#8b5cf6",
  proposta: "#f59e0b",
  vinto: "#10b981",
  perso: "#ef4444",
};

function coordsOf(c: Contatto): [number, number] | null {
  if (typeof c.lat === "number" && typeof c.lng === "number")
    return [c.lat, c.lng];
  if (c.indirizzo) {
    const m = c.indirizzo.match(/(-?\d+\.\d+)\s*,\s*(-?\d+\.\d+)/);
    if (m) return [parseFloat(m[1]), parseFloat(m[2])];
  }
  return null;
}

function pin(color: string, ring = false) {
  return L.divIcon({
    className: "",
    html: `<span style="display:block;width:18px;height:18px;border-radius:50% 50% 50% 0;background:${color};transform:rotate(-45deg);border:2px solid #fff;box-shadow:0 1px 3px rgba(0,0,0,.4)${ring ? ";outline:3px solid rgba(37,99,235,.4)" : ""}"></span>`,
    iconSize: [18, 18],
    iconAnchor: [9, 18],
    popupAnchor: [0, -16],
  });
}

// Icona per un'azienda trovata su OSM (non ancora nel CRM).
const poiIcon = L.divIcon({
  className: "",
  html: `<span style="display:grid;place-items:center;width:22px;height:22px;border-radius:6px;background:#fff;border:2px solid #94a3b8;box-shadow:0 1px 2px rgba(0,0,0,.3);font-size:12px">🏢</span>`,
  iconSize: [22, 22],
  iconAnchor: [11, 11],
  popupAnchor: [0, -12],
});

type Poi = {
  id: number;
  lat: number;
  lon: number;
  tags: Record<string, string>;
};

const ZOOM_MIN_POI = 14;

// Layer che carica le aziende reali (OpenStreetMap/Overpass) nell'area visibile.
function PoiLayer({ contatti }: { contatti: Contatto[] }) {
  const [pois, setPois] = useState<Poi[]>([]);
  const [tooFar, setTooFar] = useState(true);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const map = useMapEvents({
    moveend: () => carica(),
    zoomend: () => carica(),
  });

  const carica = () => {
    if (map.getZoom() < ZOOM_MIN_POI) {
      setTooFar(true);
      setPois([]);
      return;
    }
    setTooFar(false);
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(async () => {
      const b = map.getBounds();
      const bbox = `${b.getSouth()},${b.getWest()},${b.getNorth()},${b.getEast()}`;
      const q = `[out:json][timeout:20];(node["name"]["shop"](${bbox});node["name"]["office"](${bbox});node["name"]["craft"](${bbox}););out body 80;`;
      try {
        const res = await fetch("https://overpass-api.de/api/interpreter", {
          method: "POST",
          body: "data=" + encodeURIComponent(q),
        });
        const data = (await res.json()) as { elements?: Poi[] };
        setPois((data.elements || []).filter((e) => e.tags?.name));
      } catch {
        setPois([]);
      }
    }, 900);
  };

  // escludi le aziende già nel CRM (nome simile o molto vicine)
  const giaInCrm = (p: Poi) => {
    const nome = p.tags.name.toLowerCase();
    return contatti.some((c) => {
      const az = (c.azienda || c.nome).toLowerCase();
      if (az.length > 2 && (az === nome || nome.includes(az) || az.includes(nome)))
        return true;
      const pc = coordsOf(c);
      return (
        pc != null &&
        Math.abs(pc[0] - p.lat) < 0.0004 &&
        Math.abs(pc[1] - p.lon) < 0.0004
      );
    });
  };

  if (tooFar) return null;

  return (
    <>
      {pois.filter((p) => !giaInCrm(p)).map((p) => (
        <Marker key={p.id} position={[p.lat, p.lon]} icon={poiIcon}>
          <Popup>
            <PoiPopupForm poi={p} />
          </Popup>
        </Marker>
      ))}
    </>
  );
}

function PoiPopupForm({ poi }: { poi: Poi }) {
  const t = poi.tags;
  const categoria = t.shop || t.office || t.craft || "attività";
  const tel = t.phone || t["contact:phone"] || "";
  const sito = t.website || t["contact:website"] || "";
  const [settore, setSettore] = useState(categoria);
  const [stage, setStage] = useState<PipelineStage>("nuovo");
  const [fatto, setFatto] = useState(false);
  // ESISTE GIÀ? (13/10/2026, il caso Canobbio)
  const doppioni = useControlloDoppioni({ nome: t.name, telefono: tel });
  const [insistito, setInsistito] = useState(false);

  const aggiungi = () => {
    if (doppioni.daControllare) {
      setInsistito(true);
      return;
    }
    addContatto({
      tipo: "lead",
      nome: t.name,
      azienda: t.name,
      telefono: tel || undefined,
      settore: settore || undefined,
      indirizzo: [t["addr:street"], t["addr:housenumber"], t["addr:city"]]
        .filter(Boolean)
        .join(" ") || undefined,
      lat: poi.lat,
      lng: poi.lon,
      stage,
      note: sito ? `Sito: ${sito}` : undefined,
    });
    // creata dopo «è un'altra»: lo sa la Proprietà (13/10/2026)
    doppioni.avvisaSeCreata(t.name);
    setFatto(true);
  };

  if (fatto)
    return <span style={{ color: "#059669" }}>✓ Aggiunto come tuo lead</span>;

  return (
    <div style={{ minWidth: 180 }}>
      <strong>{t.name}</strong>
      <br />
      <span style={{ color: "#64748b" }}>{categoria}</span>
      <br />
      {tel && (
        <>
          📞 <a href={`tel:${tel}`}>{tel}</a>
          <br />
        </>
      )}
      {sito && (
        <>
          🌐{" "}
          <a href={sito} target="_blank" rel="noopener noreferrer">
            sito web
          </a>
          <br />
        </>
      )}
      <label style={{ display: "block", marginTop: 6, fontSize: 11 }}>
        Settore
        <input
          value={settore}
          onChange={(e) => setSettore(e.target.value)}
          style={{ width: "100%", border: "1px solid #e2e8f0", borderRadius: 4, padding: "2px 4px" }}
        />
      </label>
      <label style={{ display: "block", marginTop: 4, fontSize: 11 }}>
        Stadio
        <select
          value={stage}
          onChange={(e) => setStage(e.target.value as PipelineStage)}
          style={{ width: "100%", border: "1px solid #e2e8f0", borderRadius: 4, padding: "2px 4px" }}
        >
          {STAGES.map((s) => (
            <option key={s} value={s}>
              {STAGE_LABELS[s]}
            </option>
          ))}
        </select>
      </label>
      <div style={{ marginTop: 6 }}>
        <AvvisoAziendeSimili
          simili={doppioni.simili}
          daControllare={doppioni.daControllare}
          onConferma={doppioni.conferma}
          insistito={insistito}
        />
      </div>
      <button
        type="button"
        onClick={aggiungi}
        style={{ marginTop: 6, background: "#0f172a", color: "#fff", border: 0, borderRadius: 6, padding: "5px 10px", cursor: "pointer", fontSize: 12 }}
      >
        + Aggiungi come lead
      </button>
    </div>
  );
}

type Trovato = { lat: number; lng: number; label: string; nome: string };

// Ricentra la mappa quando cambia il punto trovato (deps primitive → una volta sola).
function FlyTo({ lat, lng }: { lat?: number; lng?: number }) {
  const map = useMap();
  useEffect(() => {
    if (lat != null && lng != null) map.setView([lat, lng], 15);
  }, [lat, lng, map]);
  return null;
}

// Cerca un contatto CRM già esistente vicino / con nome simile al trovato.
function esistenteVicino(trovato: Trovato, contatti: Contatto[]) {
  const nome = trovato.nome.toLowerCase();
  return contatti.find((c) => {
    const az = (c.azienda || c.nome).toLowerCase();
    const nomeMatch =
      az.length > 2 && (nome.includes(az) || az.includes(nome.split(" ")[0]));
    const p = coordsOf(c);
    const vicino =
      p != null &&
      Math.abs(p[0] - trovato.lat) < 0.002 &&
      Math.abs(p[1] - trovato.lng) < 0.002;
    return nomeMatch || vicino;
  });
}

export default function MappaClienti() {
  const contatti = useContatti();
  const [q, setQ] = useState("");
  const [risultati, setRisultati] = useState<Trovato[]>([]);
  const [loading, setLoading] = useState(false);
  const [trovato, setTrovato] = useState<Trovato | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Ricerca su Nominatim (OSM), debounced. Gratis, nessuna chiave.
  useEffect(() => {
    if (q.trim().length < 3) {
      setRisultati([]);
      return;
    }
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(async () => {
      setLoading(true);
      try {
        const res = await fetch(
          `https://nominatim.openstreetmap.org/search?format=jsonv2&countrycodes=it&limit=6&q=${encodeURIComponent(q)}`,
        );
        const data = (await res.json()) as {
          lat: string;
          lon: string;
          display_name: string;
          name?: string;
        }[];
        setRisultati(
          data.map((d) => ({
            lat: parseFloat(d.lat),
            lng: parseFloat(d.lon),
            label: d.display_name,
            nome: d.name || d.display_name.split(",")[0],
          })),
        );
      } catch {
        setRisultati([]);
      } finally {
        setLoading(false);
      }
    }, 700);
    return () => {
      if (timer.current) clearTimeout(timer.current);
    };
  }, [q]);

  const punti = contatti
    .map((c) => ({ c, pos: coordsOf(c) }))
    .filter((x): x is { c: Contatto; pos: [number, number] } => x.pos !== null);

  const esistente = trovato ? esistenteVicino(trovato, contatti) : undefined;
  // ESISTE GIÀ? (13/10/2026): anche col nome scritto diverso
  const doppioni = useControlloDoppioni({ nome: trovato?.nome ?? "" });
  const [insistito, setInsistito] = useState(false);

  const aggiungiLead = () => {
    if (!trovato) return;
    if (doppioni.daControllare) {
      setInsistito(true);
      return;
    }
    addContatto({
      tipo: "lead",
      nome: trovato.nome,
      azienda: trovato.nome,
      indirizzo: trovato.label,
      lat: trovato.lat,
      lng: trovato.lng,
      stage: "nuovo",
    });
    // creata dopo «è un'altra»: lo sa la Proprietà (13/10/2026)
    doppioni.avvisaSeCreata(trovato.nome);
    setTrovato(null);
    setQ("");
    setRisultati([]);
  };

  return (
    <div className="space-y-2">
      {/* Ricerca azienda/indirizzo */}
      <div className="relative">
        <div className="flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-3">
          <Search className="h-4 w-4 text-slate-400" />
          <input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Cerca un'azienda o un indirizzo sulla mappa…"
            className="w-full py-2 text-sm outline-none"
          />
          {loading && <span className="text-xs text-slate-400">…</span>}
        </div>
        {risultati.length > 0 && (
          <ul className="absolute z-[1000] mt-1 max-h-64 w-full overflow-y-auto rounded-lg border border-slate-200 bg-white shadow-lg">
            {risultati.map((r, i) => (
              <li key={i}>
                <button
                  type="button"
                  onClick={() => {
                    setTrovato(r);
                    setRisultati([]);
                  }}
                  className="flex w-full items-start gap-2 px-3 py-2 text-left text-sm hover:bg-slate-50"
                >
                  <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-slate-400" />
                  <span className="min-w-0">
                    <span className="block font-medium text-slate-800">
                      {r.nome}
                    </span>
                    <span className="block truncate text-xs text-slate-400">
                      {r.label}
                    </span>
                  </span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>

      {/* Pannello risultato: già contattata? oppure aggiungi lead */}
      {trovato && (
        <div className="rounded-lg border border-slate-200 bg-white p-3">
          <div className="text-sm font-medium text-slate-800">{trovato.nome}</div>
          <div className="mb-2 truncate text-xs text-slate-400">{trovato.label}</div>
          {esistente ? (
            <div className="flex items-center justify-between gap-2 rounded-lg bg-amber-50 px-3 py-2">
              <span className="flex items-center gap-1.5 text-sm text-amber-800">
                <TriangleAlert className="h-4 w-4" />
                Già contattata da{" "}
                <strong>{esistente.venditore || "un commerciale"}</strong> ·{" "}
                {esistente.tipo === "lead"
                  ? STAGE_LABELS[esistente.stage ?? "nuovo"]
                  : esistente.tipo}
              </span>
              <Link
                href={`/vendita/${esistente.id}`}
                className="shrink-0 rounded-lg border border-amber-300 px-2.5 py-1 text-xs font-medium text-amber-800"
              >
                Apri
              </Link>
            </div>
          ) : (
            <div className="space-y-2">
              <AvvisoAziendeSimili
                simili={doppioni.simili}
                daControllare={doppioni.daControllare}
                onConferma={doppioni.conferma}
                insistito={insistito}
              />
              <button
                type="button"
                onClick={aggiungiLead}
                className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3 py-2 text-sm font-medium text-white hover:bg-slate-800"
              >
                <Plus className="h-4 w-4" /> Aggiungi come lead qui
              </button>
            </div>
          )}
        </div>
      )}

      <p className="text-xs text-slate-400">
        🏢 Zooma sulla tua zona per vedere le <strong>aziende reali</strong> da
        contattare (fonte OpenStreetMap). Clicca un&apos;azienda per info e
        aggiungerla come lead.
      </p>
      <div className="overflow-hidden rounded-xl border border-slate-200">
        <MapContainer
          center={[42.5, 12.5]}
          zoom={5}
          scrollWheelZoom
          style={{ height: "62vh", width: "100%" }}
        >
          <TileLayer
            attribution="&copy; OpenStreetMap"
            url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
          />
          <FlyTo lat={trovato?.lat} lng={trovato?.lng} />
          <PoiLayer contatti={contatti} />
          {punti.map(({ c, pos }) => (
            <Marker
              key={c.id}
              position={pos}
              icon={pin(
                c.tipo === "lead" ? STAGE_COLOR[c.stage ?? "nuovo"] : "#0f172a",
              )}
            >
              <Popup>
                <strong>{c.azienda || c.nome}</strong>
                <br />
                {c.tipo === "lead" ? STAGE_LABELS[c.stage ?? "nuovo"] : c.tipo}
                <br />
                Venditore: {c.venditore || "non assegnato"}
                <br />
                <Link href={`/vendita/${c.id}`}>Apri profilo →</Link>
              </Popup>
            </Marker>
          ))}
          {trovato && !esistente && (
            <Marker position={[trovato.lat, trovato.lng]} icon={pin("#2563eb", true)}>
              <Popup>{trovato.nome} — nuovo</Popup>
            </Marker>
          )}
        </MapContainer>
      </div>

      {punti.length === 0 && (
        <p className="text-center text-xs text-slate-400">
          Cerca un'azienda qui sopra e aggiungila come lead: comparirà sulla mappa
          con il tuo nome, così gli altri commerciali sanno che è già tua.
        </p>
      )}
    </div>
  );
}
