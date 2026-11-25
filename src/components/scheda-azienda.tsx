"use client";

// SCHEDA AZIENDA — si apre sopra l'elenco: qui si vedono e si modificano
// tutti i dati dell'azienda selezionata.
import { useEffect, useState } from "react";
import Link from "next/link";
import { Building2, KeyRound, X, Check } from "lucide-react";
import {
  updateContatto,
  collegaCartellaSp,
  relazioneDi,
  possibiliMadri,
  settoriDi,
  settoriDisponibili,
  RELAZIONE_SINGOLARE,
  type Contatto,
} from "@/lib/contatti-store";
import { ComboRicerca } from "@/components/combo-ricerca";
import { CartellaSharePoint } from "@/components/cartella-sharepoint";
import { RiquadroRinomina } from "@/components/riquadro-rinomina";
import { DoppioneAzienda } from "@/components/unisci-aziende";
import { avvisaCollegamenti } from "@/lib/avvisi-collegamenti";
import { riscriviLinkCartellaNeiPiani } from "@/lib/piani-store";
import { riscriviLinkCartellaNeiDocumenti } from "@/lib/documenti-store";
import { MultiScelta } from "@/components/multi-scelta";
import { SceltaTipo } from "@/components/tipo-relazione";
import {
  AssegnatoA,
  useNotificaModifiche,
  avvisaCambioAssegnati,
} from "@/components/assegnato-a";
import { useGruppi } from "@/lib/gruppi-store";
import { useChiSei } from "@/lib/team-store";
import { BadgeNumero } from "@/components/numero-progressivo";
import { useArchivioPreventivi, statoPreventivo } from "@/lib/archivio-preventivi-store";
import { licenzaDelCliente, NOME_TAGLIA } from "@/lib/privacy-preventivo";
import { numeroDi } from "@/lib/progressivi-store";
import { BottoneSalva } from "@/components/bottone-salva";
import { SceltaAree, erroreAree } from "@/components/scelta-aree";
import { TimelineOpportunita } from "@/components/timeline-opportunita";
import { useOpportunita, opportunitaDi } from "@/lib/opportunita-store";
import { useTutteInterazioni } from "@/lib/interazioni-store";
import {
  CONSENSI_NEWSLETTER,
  CONSENSO_LABELS,
  ORIGINE_CONSENSO_LABELS,
  newsletterRicevute,
  type ConsensoNewsletter,
  type OrigineConsenso,
} from "@/lib/newsletter-store";

const fmtData = (q: string) =>
  new Date(q).toLocaleDateString("it-IT", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  });

// Un campo del blocco fatturazione: etichetta piccola sopra, valore sotto.
function CampoFatt({
  etichetta,
  valore,
  onChange,
  placeholder,
  classe,
}: {
  etichetta: string;
  valore?: string;
  onChange: (v: string | undefined) => void;
  placeholder?: string;
  classe?: string;
}) {
  return (
    <label className={`block ${classe ?? ""}`}>
      <span className="mb-1 block text-[11px] font-medium text-slate-500">
        {etichetta}
      </span>
      <input
        value={valore ?? ""}
        onChange={(e) => onChange(e.target.value || undefined)}
        placeholder={placeholder}
        className="input"
      />
    </label>
  );
}

// ── REPORT AUTOMATICI: spunte canali + aggancio risorse Meta ────────────
// Le risorse (account pubblicitari e pagine) arrivano dal collegamento
// Meta del Super Admin: una chiamata sola per sessione, poi resta in
// memoria per tutte le schede.
type RisorseMeta = {
  accountPubblicitari: { id: string; nome: string }[];
  pagine: { id: string; nome: string; instagram?: string }[];
};
let risorseMetaCache: RisorseMeta | null | undefined; // undefined = mai chiesto

// Le risorse GOOGLE (26/09/2026): dall'account Google centrale di Super
// Admin › Google, stessa logica di Meta — una chiamata per sessione.
type RisorsaGoogle = { id: string; nome: string; dettaglio?: string };
type ServizioGoogle = { ok: boolean; risorse: RisorsaGoogle[]; errore?: string };
type RisorseGoogle = {
  searchConsole: ServizioGoogle;
  ads: ServizioGoogle;
  analytics: ServizioGoogle;
  business: ServizioGoogle;
};
let risorseGoogleCache: RisorseGoogle | null | undefined;
const CANALI_REPORT: [string, string][] = [
  ["facebook", "Facebook"],
  ["instagram", "Instagram"],
  ["google", "Google"],
  ["brevo", "Brevo (mail)"],
];

function RiquadroReportAuto({
  c,
  set,
}: {
  c: Contatto;
  set: (patch: Partial<Contatto>) => void;
}) {
  const canali = c.reportCanali ?? [];
  const metaAttiva = canali.includes("facebook") || canali.includes("instagram");
  const [risorse, setRisorse] = useState<RisorseMeta | null | undefined>(
    risorseMetaCache,
  );

  // le tendine servono solo se Facebook/Instagram sono spuntati
  useEffect(() => {
    if (!metaAttiva || risorseMetaCache !== undefined) return;
    let vivo = true;
    (async () => {
      try {
        const r = await fetch("/api/meta/stato");
        const j = await r.json();
        risorseMetaCache =
          j.ok && j.collegato
            ? {
                accountPubblicitari: j.accountPubblicitari ?? [],
                pagine: j.pagine ?? [],
              }
            : null;
      } catch {
        risorseMetaCache = null;
      }
      if (vivo) setRisorse(risorseMetaCache);
    })();
    return () => {
      vivo = false;
    };
  }, [metaAttiva]);

  const googleAttivo = canali.includes("google");
  const [google, setGoogle] = useState<RisorseGoogle | null | undefined>(
    risorseGoogleCache,
  );
  useEffect(() => {
    if (!googleAttivo || risorseGoogleCache !== undefined) return;
    let vivo = true;
    (async () => {
      try {
        const r = await fetch("/api/google/servizi");
        const j = await r.json();
        risorseGoogleCache =
          j.ok && j.collegato
            ? {
                searchConsole: j.searchConsole,
                ads: j.ads,
                analytics: j.analytics,
                business: j.business,
              }
            : null;
      } catch {
        risorseGoogleCache = null;
      }
      if (vivo) setGoogle(risorseGoogleCache);
    })();
    return () => {
      vivo = false;
    };
  }, [googleAttivo]);

  const cambia = (canale: string, acceso: boolean) => {
    const nuovi = acceso
      ? [...canali.filter((x) => x !== canale), canale]
      : canali.filter((x) => x !== canale);
    set({ reportCanali: nuovi });
  };

  return (
    <div className="rounded-lg border border-slate-200 bg-slate-50/70 p-2.5 sm:col-span-2 lg:col-span-3">
      <span className="block text-xs font-medium text-slate-600">
        Report automatici
      </span>
      <span className="mb-2 block text-[11px] text-slate-400">
        Quali numeri entrano nel report di questo cliente: si leggono da soli
        dai collegamenti (Meta, Google e Brevo).
      </span>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-sm">
        {CANALI_REPORT.map(([chiave, nome]) => (
          <label key={chiave} className="inline-flex items-center gap-1.5">
            <input
              type="checkbox"
              checked={canali.includes(chiave)}
              onChange={(e) => cambia(chiave, e.target.checked)}
            />
            {nome}
          </label>
        ))}
      </div>

      {/* l'aggancio alle risorse Google del cliente (26/09/2026) */}
      {googleAttivo && (
        <div className="mt-2 grid gap-2.5 border-t border-slate-200 pt-2 sm:grid-cols-2">
          {google === undefined && (
            <p className="text-[11px] text-slate-400 sm:col-span-2">
              Leggo le risorse dall&apos;account Google centrale…
            </p>
          )}
          {google === null && (
            <p className="rounded-lg bg-amber-50 px-2 py-1.5 text-[11px] text-amber-800 sm:col-span-2">
              Il collegamento Google non risponde: si controlla da Super Admin
              → Google.
            </p>
          )}
          {google && (
            <>
              <TendinaGoogle
                etichetta="Sito (Search Console)"
                servizio={google.searchConsole}
                valore={c.googleScSito}
                onScegli={(r) => set({ googleScSito: r?.id })}
              />
              <TendinaGoogle
                etichetta="Account Google Ads (campagne)"
                servizio={google.ads}
                valore={c.googleAdsCliente}
                onScegli={(r) =>
                  set({ googleAdsCliente: r?.id, googleAdsNome: r?.nome })
                }
              />
              <TendinaGoogle
                etichetta="Proprietà Google Analytics (sito)"
                servizio={google.analytics}
                valore={c.googleAnalyticsProprieta}
                onScegli={(r) => set({ googleAnalyticsProprieta: r?.id })}
              />
              <TendinaGoogle
                etichetta="Scheda Google Business Profile"
                servizio={google.business}
                valore={c.googleBusinessScheda}
                onScegli={(r) => set({ googleBusinessScheda: r?.id })}
              />
            </>
          )}
        </div>
      )}

      {/* l'aggancio alle risorse Meta del cliente */}
      {metaAttiva && (
        <div className="mt-2 grid gap-2.5 border-t border-slate-200 pt-2 sm:grid-cols-2">
          {risorse === undefined && (
            <p className="text-[11px] text-slate-400 sm:col-span-2">
              Leggo le risorse dal collegamento Meta…
            </p>
          )}
          {risorse === null && (
            <p className="rounded-lg bg-amber-50 px-2 py-1.5 text-[11px] text-amber-800 sm:col-span-2">
              Il collegamento Meta non risponde: le risorse si scelgono da
              Super Admin → Meta quando il semaforo è verde.
            </p>
          )}
          {risorse && (
            <>
              <label className="block">
                <span className="mb-1 block text-[11px] font-medium text-slate-500">
                  Account pubblicitario (campagne)
                </span>
                <select
                  value={c.metaAdAccount ?? ""}
                  onChange={(e) =>
                    set({ metaAdAccount: e.target.value || undefined })
                  }
                  className="input"
                >
                  <option value="">— nessuno —</option>
                  {risorse.accountPubblicitari.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.nome}
                    </option>
                  ))}
                </select>
              </label>
              <label className="block">
                <span className="mb-1 block text-[11px] font-medium text-slate-500">
                  Pagina Facebook (organico, con l&apos;Instagram collegato)
                </span>
                <select
                  value={c.metaPaginaId ?? ""}
                  onChange={(e) => {
                    const p = risorse.pagine.find(
                      (x) => x.id === e.target.value,
                    );
                    set({
                      metaPaginaId: p?.id || undefined,
                      metaPaginaNome: p?.nome || undefined,
                      metaInstagram: p?.instagram || undefined,
                    });
                  }}
                  className="input"
                >
                  <option value="">— nessuna —</option>
                  {risorse.pagine.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.nome}
                      {p.instagram ? ` · IG @${p.instagram}` : ""}
                    </option>
                  ))}
                </select>
              </label>
            </>
          )}
        </div>
      )}
    </div>
  );
}

/**
 * Una tendina per una risorsa Google. Se il servizio non funziona ancora
 * (API da attivare, approvazione in attesa) lo dice al posto della tendina;
 * se il valore salvato non è più fra quelli visibili, lo tiene lo stesso.
 */
function TendinaGoogle({
  etichetta,
  servizio,
  valore,
  onScegli,
}: {
  etichetta: string;
  servizio: ServizioGoogle;
  valore?: string;
  onScegli: (r: RisorsaGoogle | undefined) => void;
}) {
  const perso = valore && !servizio.risorse.some((r) => r.id === valore);
  return (
    <label className="block">
      <span className="mb-1 block text-[11px] font-medium text-slate-500">
        {etichetta}
      </span>
      {!servizio.ok ? (
        <span className="block rounded-lg bg-slate-100 px-2 py-1.5 text-[11px] text-slate-500">
          Non ancora disponibile
          {servizio.errore ? `: ${servizio.errore}` : "."}
        </span>
      ) : (
        <select
          value={valore ?? ""}
          onChange={(e) =>
            onScegli(servizio.risorse.find((r) => r.id === e.target.value))
          }
          className="input"
        >
          <option value="">— nessuno —</option>
          {perso && <option value={valore}>{valore} (non più visibile)</option>}
          {servizio.risorse.map((r) => (
            <option key={r.id} value={r.id}>
              {r.nome}
              {r.dettaglio ? ` · ${r.dettaglio}` : ""}
            </option>
          ))}
        </select>
      )}
    </label>
  );
}

// ── Scheda dell'azienda: tutti i campi, modificabili ────────────────────
export function SchedaAzienda({
  contatto: salvato,
  tutte,
  onChiudi,
}: {
  contatto: Contatto;
  tutte: Contatto[];
  /** se presente, mostra la X per tornare al solo elenco */
  onChiudi?: () => void;
}) {
  // SI SALVA COL PULSANTE, come nei Contatti: quello che si scrive resta in
  // una bozza qui e finisce nell'anagrafica solo premendo "Salva modifiche".
  const [bozza, setBozza] = useState<Partial<Contatto>>({});
  // le opportunità di QUESTA azienda, con i loro step: la timeline qui
  // sotto (11/09/2026)
  const opportunita = useOpportunita();
  const interazioni = useTutteInterazioni();
  const [salvatoOra, setSalvatoOra] = useState(false);
  // `c` è la scheda come la si vede: il salvato più le modifiche in corso.
  const c: Contatto = { ...salvato, ...bozza };
  const timeline = opportunitaDi(opportunita, { aziendaId: salvato.id });
  const daSalvare = Object.keys(bozza).length > 0;
  const rel = relazioneDi(c);
  const gruppi = useGruppi();
  const chiSei = useChiSei();
  const selezionabili = possibiliMadri(tutte, c.id);
  // Ogni modifica avvisa da sola gli assegnati (una notifica sola a fine
  // digitazione, non una per ogni tasto).
  const segnalaModifica = useNotificaModifiche({
    ids: c.assegnatiA,
    tipo: "azienda",
    cosa: c.azienda || c.nome,
    href: `/vendita/${c.id}`,
  });

  // Scrive nella bozza: niente tocca l'anagrafica finché non si salva.
  const set = (patch: Partial<Contatto>) => {
    setBozza((b) => ({ ...b, ...patch }));
    setSalvatoOra(false);
  };

  // LA RINOMINA SICURA (13/10/2026): cambiando il nome, prima di salvare
  // compare il riquadro che dice cosa succede (e chiede della cartella)
  const [rinomina, setRinomina] = useState<string | null>(null);
  const [esitoCartella, setEsitoCartella] = useState("");
  const nomeVecchio = (salvato.azienda || salvato.nome || "").trim();
  const nomeNuovo = (c.azienda || c.nome || "").trim();

  // le aree operative dell'azienda: almeno una (25/11/2026)
  const [provatoAree, setProvatoAree] = useState(false);
  const salva = () => {
    if (!daSalvare) return;
    if (erroreAree(c.areeOperative)) {
      setProvatoAree(true);
      return;
    }
    if (nomeNuovo && nomeNuovo !== nomeVecchio) {
      setRinomina(nomeNuovo);
      return;
    }
    eseguiSalva();
  };

  const confermaRinomina = async (scelte: {
    rinominaCartella: boolean;
    simili: string[];
  }) => {
    const nuovo = rinomina ?? nomeNuovo;
    const cartellaPrima = {
      id: salvato.cartellaSpId,
      url: salvato.cartellaSpUrl,
    };
    setRinomina(null);
    eseguiSalva();
    if (scelte.simili.length > 0)
      avvisaCollegamenti({
        chiave: `rinomina-simile:${salvato.id}:${nuovo}`,
        testo: `${chiSei?.nome ?? "Qualcuno"} ha rinominato «${nomeVecchio}» in «${nuovo}», che somiglia a: ${scelte.simili.join(", ")}. Controllate se è un doppione.`,
        href: `/vendita/${salvato.id}`,
      });
    if (!scelte.rinominaCartella || !cartellaPrima.id) return;
    setEsitoCartella("📂 Rinomino la cartella su SharePoint…");
    try {
      const r = await fetch("/api/archivio/cartella", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          azione: "rinomina",
          cartellaId: cartellaPrima.id,
          nome: nuovo,
        }),
      });
      const j = await r.json();
      if (!j.ok) {
        setEsitoCartella(`⚠️ ${j.errore ?? "SharePoint non ha risposto."}`);
        return;
      }
      collegaCartellaSp(salvato.id, j.cartella);
      // i link salvati che puntavano dentro la cartella: al nuovo indirizzo
      let link = 0;
      if (cartellaPrima.url && j.cartella.url) {
        link =
          riscriviLinkCartellaNeiPiani(cartellaPrima.url, j.cartella.url) +
          riscriviLinkCartellaNeiDocumenti(cartellaPrima.url, j.cartella.url);
      }
      setEsitoCartella(
        `📂 Cartella rinominata in «${j.cartella.nome}»${link > 0 ? `: aggiornati ${link} link` : ""}.`,
      );
    } catch {
      setEsitoCartella("⚠️ SharePoint non risponde: la cartella è rimasta col nome di prima (resta collegata).");
    }
  };

  const eseguiSalva = () => {
    // chi entra adesso in "Assegnato a" riceve l'avviso solo ora, a
    // salvataggio avvenuto: prima era una notifica per modifiche che si
    // potevano ancora abbandonare
    if (bozza.assegnatiA) {
      avvisaCambioAssegnati({
        prima: salvato.assegnatiA ?? [],
        dopo: bozza.assegnatiA,
        gruppi,
        tipo: "azienda",
        cosa: c.azienda || c.nome,
        href: `/vendita/${salvato.id}`,
        daId: chiSei?.id,
        daNome: chiSei?.nome,
      });
    }
    updateContatto(salvato.id, bozza);
    segnalaModifica();
    setBozza({});
    setSalvatoOra(true);
    window.setTimeout(() => setSalvatoOra(false), 2500);
  };

  return (
    <div className="space-y-4 rounded-xl border border-slate-200 bg-white p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h1 className="flex items-center gap-2 text-xl font-semibold text-slate-900">
          <Building2 className="h-5 w-5" />
          {c.azienda || c.nome || "Azienda senza nome"}
          <BadgeNumero registro="aziende" n={numeroDi("aziende", c.id)} />
          {rel !== "contatto" && (
            <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-xs font-medium text-emerald-700">
              {RELAZIONE_SINGOLARE[rel]}
            </span>
          )}
        </h1>
        <div className="flex items-center gap-2">
          <LicenzaPrivacy aziendaId={c.id} />
          {/* Credenziali di questo cliente (pagina protetta da PIN) */}
          <Link
            href={`/password?azienda=${c.id}`}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-1.5 text-sm font-medium text-slate-600 hover:bg-slate-50"
          >
            <KeyRound className="h-4 w-4" /> Password
          </Link>
          {onChiudi && (
            <button
              type="button"
              onClick={onChiudi}
              aria-label="Chiudi scheda"
              className="grid h-9 w-9 place-items-center rounded-lg text-slate-400 hover:bg-slate-100"
            >
              <X className="h-4 w-4" />
            </button>
          )}
        </div>
      </div>

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        <label className="block">
          <span className="mb-1 block text-xs font-medium text-slate-500">
            Ragione sociale
          </span>
          <input
            value={c.azienda ?? ""}
            onChange={(e) => set({ azienda: e.target.value })}
            className="input"
          />
        </label>

        {/* IL TIPO (10/10/2026): come «sposta in zona» della Vendita —
            diventando cliente si segna la data la prima volta */}
        <label className="block">
          <span className="mb-1 block text-xs font-medium text-slate-500">
            Tipo
          </span>
          <SceltaTipo
            value={rel}
            onChange={(v) => {
              const r = v || "contatto";
              set({
                relazione: r,
                clienteDal:
                  r === "cliente"
                    ? (salvato.clienteDal ?? new Date().toISOString())
                    : salvato.clienteDal,
              });
            }}
          />
        </label>

        <label className="block">
          <span className="mb-1 block text-xs font-medium text-slate-500">
            Referente
          </span>
          <input
            value={c.nome ?? ""}
            onChange={(e) => set({ nome: e.target.value })}
            placeholder="Persona di riferimento"
            className="input"
          />
        </label>

        <label className="block">
          <span className="mb-1 block text-xs font-medium text-slate-500">
            Telefono
          </span>
          <input
            value={c.telefono ?? ""}
            onChange={(e) => set({ telefono: e.target.value || undefined })}
            className="input"
          />
        </label>

        <label className="block">
          <span className="mb-1 block text-xs font-medium text-slate-500">
            Email
          </span>
          <input
            value={c.email ?? ""}
            onChange={(e) => set({ email: e.target.value || undefined })}
            className="input"
          />
        </label>

        <div className="block">
          <span className="mb-1 block text-xs font-medium text-slate-500">
            Settore <span className="text-slate-400">(uno o più)</span>
          </span>
          <MultiScelta
            ariaLabel="Settore"
            valori={settoriDi(c)}
            opzioni={settoriDisponibili(tutte)}
            onChange={(v) => set({ settori: v, settore: undefined })}
            placeholder="Scrivi per cercare o aggiungere…"
          />
        </div>

        <label className="block">
          <span className="mb-1 block text-xs font-medium text-slate-500">
            Indirizzo
          </span>
          <input
            value={c.indirizzo ?? ""}
            onChange={(e) => set({ indirizzo: e.target.value || undefined })}
            className="input"
          />
        </label>

        <div className="block">
          <span className="mb-1 block text-xs font-medium text-slate-500">
            Membro di
          </span>
          <ComboRicerca
            ariaLabel="Membro di"
            className="[&_button]:py-2 [&_input]:py-2"
            valore={c.membroDiId ?? ""}
            opzioni={selezionabili.map((a) => ({
              id: a.id,
              label: a.azienda || a.nome,
            }))}
            onChange={(id) => set({ membroDiId: id || undefined })}
            etichettaVuoto="—"
            placeholder="Scrivi per cercare…"
          />
        </div>

        {/* LA CARTELLA SHAREPOINT (13/10/2026): collegata col suo codice,
            resta sua anche se l'azienda o la cartella cambiano nome */}
        <CartellaSharePoint azienda={salvato} />

        {/* "Classificazione" e "Stadio pipeline" tolti su richiesta: erano
            campi da compilare a mano che dicevano cose già scritte altrove.
            Lo stadio lo decide il PREVENTIVO (accettato ⇒ vinto + cliente) e
            i numeri si tirano fuori dai Report. Il dato resta nel record. */}

        {/* La «prossima azione commerciale» (da chiamare/incontrare/da fare
            + quando) è stata TOLTA il 20/08/2026 con tutta la vecchia
            gestione: i promemoria si mettono a CALENDARIO, non in
            anagrafica. I campi tipo/quando/fatto restano nel dato. */}

        {/* Il monte ore pattuito col cliente. I «tempi dei piani» che
            stavano qui accanto (15 + 5) sono stati tolti il 28/08/2026. */}
        <div className="rounded-lg border border-slate-200 bg-slate-50/70 p-2.5 sm:col-span-2 lg:col-span-3">
          <span className="block text-xs font-medium text-slate-600">
            Lavoro mensile — ore pattuite
          </span>
          <span className="mb-2 block text-[11px] text-slate-400">
            Le ore/mese concordate col cliente servono ai report: il residuo
            del mese sono le ore pattuite meno quelle davvero fatte.
          </span>
          <div className="flex flex-wrap gap-3">
            {/* Il monte ore pattuito: serve al Residuo dei report (ore
                pattuite meno ore fatte nel mese). */}
            <label className="block">
              <span className="mb-1 block text-[11px] font-medium text-slate-500">
                Ore/mese pattuite
              </span>
              <input
                type="number"
                min={0}
                step={0.5}
                inputMode="decimal"
                placeholder="es. 23"
                value={c.oreMese ?? ""}
                onChange={(e) =>
                  set({
                    oreMese:
                      e.target.value === "" ? undefined : Number(e.target.value),
                  })
                }
                className="input max-w-[9rem]"
              />
            </label>
          </div>
        </div>

        {/* DATI DI FATTURAZIONE (19/08/2026): i campi contabili che
            serviranno quando si faranno le fatture. Stanno sull'azienda
            perché la fattura si intesta a lei. */}
        <div className="rounded-lg border border-slate-200 bg-slate-50/70 p-2.5 sm:col-span-2 lg:col-span-3">
          <span className="block text-xs font-medium text-slate-600">
            Dati di fatturazione
          </span>
          <span className="mb-2 block text-[11px] text-slate-400">
            Compilali quando li hai: serviranno per intestare fatture e
            pagamenti senza andarli a ripescare.
          </span>
          <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
            <CampoFatt etichetta="Partita IVA" valore={c.partitaIva} onChange={(v) => set({ partitaIva: v })} placeholder="IT01234567890" />
            <CampoFatt etichetta="Codice fiscale (se diverso)" valore={c.codiceFiscale} onChange={(v) => set({ codiceFiscale: v })} />
            <CampoFatt etichetta="Codice SDI" valore={c.codiceSdi} onChange={(v) => set({ codiceSdi: v })} placeholder="7 caratteri" />
            <CampoFatt etichetta="PEC fatturazione" valore={c.pecFatturazione} onChange={(v) => set({ pecFatturazione: v })} placeholder="azienda@pec.it" />
            <CampoFatt classe="sm:col-span-2" etichetta="Sede legale — via e civico" valore={c.sedeVia} onChange={(v) => set({ sedeVia: v })} placeholder="se diversa dall'indirizzo operativo" />
            <CampoFatt etichetta="CAP" valore={c.sedeCap} onChange={(v) => set({ sedeCap: v })} />
            <CampoFatt etichetta="Città" valore={c.sedeCitta} onChange={(v) => set({ sedeCitta: v })} />
            <CampoFatt etichetta="Provincia" valore={c.sedeProvincia} onChange={(v) => set({ sedeProvincia: v })} placeholder="es. AL" />
            <CampoFatt etichetta="Nazione" valore={c.sedeNazione} onChange={(v) => set({ sedeNazione: v })} placeholder="Italia" />
            <CampoFatt classe="sm:col-span-2" etichetta="IBAN" valore={c.iban} onChange={(v) => set({ iban: v })} placeholder="per SDD o rimborsi" />
            <CampoFatt etichetta="Condizioni di pagamento" valore={c.condizioniPagamento} onChange={(v) => set({ condizioniPagamento: v })} placeholder="es. bonifico 30gg df" />
            <CampoFatt etichetta="IVA / regime" valore={c.ivaDefault} onChange={(v) => set({ ivaDefault: v })} placeholder="es. 22, esente art. 10" />
          </div>
        </div>

        {/* REPORT AUTOMATICI (~20/08/2026): quali canali entrano nel
            report del cliente, e l'aggancio alle sue risorse Meta. */}
        <RiquadroReportAuto c={c} set={set} />

        {/* NEWSLETTER (21/08/2026): il consenso della CASELLA AZIENDALE
            (l'email generica qui sopra). Riceve solo chi è «Iscritto»;
            le disiscrizioni arrivano anche da Brevo. */}
        <div className="rounded-lg border border-slate-200 bg-slate-50/70 p-2.5 sm:col-span-2 lg:col-span-3">
          <span className="block text-xs font-medium text-slate-600">
            Newsletter di Scalaweb
          </span>
          <span className="mb-2 block text-[11px] text-slate-400">
            Vale per la casella aziendale{c.email ? ` (${c.email})` : ""}: le
            persone hanno il loro consenso nella scheda Contatti.
          </span>
          <div className="flex flex-wrap items-end gap-2">
            <label className="block min-w-0 max-w-[14rem] flex-1">
              <span className="mb-1 block text-[11px] font-medium text-slate-500">
                Consenso
              </span>
              <select
                value={c.consensoNewsletter ?? ""}
                onChange={(e) => {
                  const v = e.target.value as "" | ConsensoNewsletter;
                  set({
                    consensoNewsletter: v || undefined,
                    consensoData: v ? new Date().toISOString() : undefined,
                    consensoOrigine: v
                      ? (c.consensoOrigine ?? "manuale")
                      : undefined,
                  });
                }}
                className="input"
              >
                <option value="">— mai chiesto —</option>
                {CONSENSI_NEWSLETTER.map((x) => (
                  <option key={x} value={x}>
                    {CONSENSO_LABELS[x]}
                  </option>
                ))}
              </select>
            </label>
            {c.consensoNewsletter && (
              <label className="block min-w-0 max-w-[14rem] flex-1">
                <span className="mb-1 block text-[11px] font-medium text-slate-500">
                  Origine
                </span>
                <select
                  value={c.consensoOrigine ?? "manuale"}
                  onChange={(e) =>
                    set({
                      consensoOrigine: e.target.value as OrigineConsenso,
                    })
                  }
                  className="input"
                >
                  {(
                    Object.keys(ORIGINE_CONSENSO_LABELS) as OrigineConsenso[]
                  ).map((o) => (
                    <option key={o} value={o}>
                      {ORIGINE_CONSENSO_LABELS[o]}
                    </option>
                  ))}
                </select>
              </label>
            )}
            {(salvato.consensoData || newsletterRicevute(c.email) > 0) && (
              <p className="pb-2 text-[11px] text-slate-400">
                {salvato.consensoData &&
                  `Aggiornato il ${fmtData(salvato.consensoData)}. `}
                {newsletterRicevute(c.email) > 0 &&
                  `Newsletter ricevute: ${newsletterRicevute(c.email)}.`}
              </p>
            )}
          </div>
          {/* LE AREE DELL'AZIENDA (25/11/2026): per mirare le newsletter
              anche alla casella aziendale; almeno una */}
          <div className="mt-2">
            <SceltaAree
              value={c.areeOperative ?? []}
              onChange={(v) => set({ areeOperative: v })}
              mostraErrore={provatoAree}
              compatta
            />
          </div>
        </div>

        <label className="block sm:col-span-2 lg:col-span-3">
          <span className="mb-1 block text-xs font-medium text-slate-500">
            Note
          </span>
          <textarea
            value={c.note ?? ""}
            onChange={(e) => set({ note: e.target.value || undefined })}
            rows={2}
            className="input resize-none"
          />
        </label>

        {/* Chi va informato: l'avviso a chi entra parte al salvataggio */}
        <div className="sm:col-span-2 lg:col-span-3">
          <AssegnatoA
            value={c.assegnatiA ?? []}
            onChange={(ids) => set({ assegnatiA: ids })}
            autoIo={false}
            hint="Chi è qui riceve la notifica negli Alert a ogni modifica di questa scheda."
          />
        </div>
      </div>

      {/* Qui NON ci vanno le cose collegate (contatti, preventivi…): la
          scheda mostra solo l'azienda e i suoi dati. Le relazioni si guardano
          dal pannello "Relazioni" di destra.
          L'ECCEZIONE sono le OPPORTUNITÀ (11/09/2026, richiesta dell'utente):
          «nelle aziende farei vedere la timeline dei vari passaggi di quella
          azienda». Non è una cosa collegata da elencare: è a che punto siamo
          con lei. Il quadro di tutti sta nella sezione «Vendite». */}
      {timeline.length > 0 && (
        <div className="space-y-2 border-t border-slate-100 pt-3">
          <h3 className="text-sm font-semibold text-slate-800">
            Opportunità
            <span className="ml-1.5 text-xs font-normal text-slate-400">
              i passaggi con {c.azienda || c.nome}, una timeline per area
            </span>
          </h3>
          {timeline.map((o) => (
            <TimelineOpportunita
              key={o.id}
              opp={o}
              step={interazioni.filter((i) => i.opportunitaId === o.id)}
            />
          ))}
        </div>
      )}

      {/* DOPPIONE? (13/10/2026): la Proprietà unisce, gli altri segnalano */}
      <DoppioneAzienda azienda={salvato} />

      {rinomina && (
        <RiquadroRinomina
          azienda={salvato}
          nuovo={rinomina}
          onConferma={confermaRinomina}
          onAnnulla={() => setRinomina(null)}
        />
      )}
      {esitoCartella && (
        <p className="text-xs font-medium text-slate-600">{esitoCartella}</p>
      )}

      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-2">
        <p className="text-[11px] text-slate-400">
          {daSalvare
            ? "Ci sono modifiche da salvare."
            : "Nessuna modifica in sospeso."}
          {c.clienteDal && ` · Cliente dal ${fmtData(c.clienteDal)}`}
        </p>
        <div className="flex items-center gap-2">
          {salvatoOra && (
            <span className="text-xs font-medium text-emerald-700">
              Salvato.
            </span>
          )}
          <BottoneSalva onSalva={salva} disabled={!daSalvare}>
            <span className="inline-flex items-center gap-1.5">
              <Check className="h-4 w-4" /> Salva modifiche
            </span>
          </BottoneSalva>
        </div>
      </div>
    </div>
  );
}

/** 🔒 LA LICENZA PRIVACYLAB DEL CLIENTE (20/10/2026): la taglia viene
 *  dall'ultimo preventivo accettato con una licenza, e da lì i tool si
 *  propongono sempre in quella taglia. Cambia con una licenza nuova. */
function LicenzaPrivacy({ aziendaId }: { aziendaId: string }) {
  const preventivi = useArchivioPreventivi();
  const l = licenzaDelCliente(aziendaId, preventivi, (p) => statoPreventivo(p) === "accettato");
  if (!l) return null;
  return (
    <span
      title={`Licenza PrivacyLab dal preventivo accettato${l.quando ? ` il ${new Date(l.quando).toLocaleDateString("it-IT")}` : ""}: i tool si propongono in questa taglia`}
      className="rounded-full bg-teal-50 px-2 py-1 text-xs font-medium text-teal-800 ring-1 ring-teal-200"
    >
      🔒 PrivacyLab {NOME_TAGLIA[l.taglia]}
    </span>
  );
}
