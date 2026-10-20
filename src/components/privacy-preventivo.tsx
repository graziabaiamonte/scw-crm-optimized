"use client";

// 🔒 IL RIQUADRO PRIVACY DEL PREVENTIVO (20/10/2026). Le domande decise
// passo passo con l'utente (obiettivi A–I) e i prodotti PrivacyLab che ne
// nascono, sempre nella taglia del cliente. Si apre da solo quando nel
// preventivo c'è un sito nostro (che vuole Elmo) o un prodotto privacy, o
// quando si sceglie di parlare di privacy col cliente.
// Le regole stanno in privacy-preventivo.ts; i prodotti collegati a ogni
// obiettivo si cambiano da Super Admin › Obiettivi («Privacy A…I»).
import { useState } from "react";
import { ChevronDown, ChevronRight, Lock, Plus } from "lucide-react";
import { cn } from "@/lib/utils";
import { useServizi, type Servizio } from "@/lib/servizi-store";
import { useLibreriaObiettivi, type ObiettiviPreventivo } from "@/lib/obiettivi-store";
import {
  FASCE,
  LINGUE,
  NOME_TAGLIA,
  propostePrivacy,
  type Livello,
  type RispostePrivacy,
  type Taglia,
} from "@/lib/privacy-preventivo";

const LIVELLO: Record<Livello, { nome: string; classe: string }> = {
  obbligatorio: { nome: "obbligatorio", classe: "bg-red-100 text-red-700" },
  consigliato: { nome: "consigliato", classe: "bg-violet-100 text-violet-700" },
  valutare: { nome: "da valutare", classe: "bg-amber-100 text-amber-800" },
};

/** Una domanda a pulsanti: un clic sceglie, un altro clic toglie. */
function Domanda<V extends string>({
  testo,
  valore,
  opzioni,
  onScegli,
  nota,
}: {
  testo: string;
  valore?: V;
  opzioni: { v: V; nome: string }[];
  onScegli: (v: V | undefined) => void;
  nota?: string;
}) {
  return (
    <div className="flex flex-wrap items-center gap-1.5 text-xs">
      <span className="font-medium text-slate-700">{testo}</span>
      {opzioni.map((o) => (
        <button
          key={o.v}
          type="button"
          onClick={() => onScegli(valore === o.v ? undefined : o.v)}
          className={cn(
            "rounded-full border px-2 py-0.5",
            valore === o.v
              ? "border-teal-700 bg-teal-700 text-white"
              : "border-slate-200 bg-white text-slate-600 hover:border-teal-400",
          )}
        >
          {o.nome}
        </button>
      ))}
      {nota && <span className="text-[10px] italic text-slate-400">{nota}</span>}
    </div>
  );
}

function Testo({
  etichetta,
  valore,
  onCambia,
  segnaposto,
}: {
  etichetta: string;
  valore?: string;
  onCambia: (v: string | undefined) => void;
  segnaposto?: string;
}) {
  return (
    <label className="ml-4 flex items-center gap-1.5 text-xs text-slate-500">
      {etichetta}
      <input
        key={valore ?? ""}
        defaultValue={valore ?? ""}
        onBlur={(e) => onCambia(e.target.value.trim() || undefined)}
        placeholder={segnaposto}
        className="w-56 rounded border border-slate-200 bg-white px-1.5 py-0.5 text-slate-700"
      />
    </label>
  );
}

const SN = [
  { v: "si" as const, nome: "Sì" },
  { v: "no" as const, nome: "No" },
];

export function PrivacyDelCliente({
  obiettivi,
  codiciInPreventivo,
  conSito,
  conSitoEsistente = false,
  licenzaCliente,
  onCambia,
  onAggiungi,
}: {
  obiettivi?: ObiettiviPreventivo;
  codiciInPreventivo: string[];
  conSito: boolean;
  /** si lavora su un sito che c'è già (restyling, modifiche, hosting…) */
  conSitoEsistente?: boolean;
  licenzaCliente?: { taglia: Taglia; quando?: string };
  onCambia: (o: ObiettiviPreventivo | undefined) => void;
  onAggiungi: (s: Servizio, quantita: number) => void;
}) {
  const servizi = useServizi();
  const libreria = useLibreriaObiettivi();
  const r: RispostePrivacy = obiettivi?.privacy ?? {};
  const conPrivacy =
    codiciInPreventivo.some((c) => c.startsWith("SWPCY")) ||
    // «Lavorare in regola e al sicuro» scelto fra gli obiettivi
    !!obiettivi?.voci.some((v) => v.obiettivoId === "regola");
  // un sito che c'è già conta solo se non ne vendiamo anche uno nuovo
  const sitoEsistente = conSitoEsistente && !conSito;
  const [aperto, setAperto] = useState(!!r.attivo || conSito || sitoEsistente || conPrivacy);

  const esito = propostePrivacy(r, {
    codici: codiciInPreventivo,
    conSito,
    conSitoEsistente: sitoEsistente,
    licenzaCliente: licenzaCliente?.taglia,
  });
  // i prodotti collegati in Super Admin › Obiettivi («Privacy A…I»): un
  // prodotto scollegato lì non si propone più (la licenza sì, sempre)
  const collegati = (lettera: string) =>
    libreria.find((o) => o.id === `privacy-${lettera.toLowerCase()}`);
  const proposte = esito.proposte
    .filter((p) => {
      if (p.livello === "obbligatorio" && p.codice.startsWith("SWPCYGDPR")) return true;
      const ob = collegati(p.motivo.slice(0, 1));
      return !ob || ob.servizi.some((x) => x.codice === p.codice);
    })
    .map((p) => ({ ...p, servizio: servizi.find((s) => s.codice === p.codice && !s.ritirato) }));
  const daAggiungere = proposte.filter((p) => p.servizio && p.livello !== "valutare");

  const scrivi = (patch: Partial<RispostePrivacy>) => {
    const privacy = { ...r, ...patch };
    const next: ObiettiviPreventivo = { voci: [], ...obiettivi, privacy };
    onCambia(next);
  };
  const aggiungi = (p: (typeof proposte)[number]) => p.servizio && onAggiungi(p.servizio, p.quantita);

  // nessun motivo per mostrarlo: una riga sola per aprirlo
  if (!r.attivo && !conSito && !sitoEsistente && !conPrivacy) {
    return (
      <button
        type="button"
        onClick={() => {
          scrivi({ attivo: true });
          setAperto(true);
        }}
        className="flex w-full items-center gap-2 rounded-xl border border-dashed border-teal-300 px-3 py-2 text-left text-sm text-teal-800 hover:bg-teal-50"
      >
        <Lock className="h-4 w-4" /> Privacy: il cliente deve mettersi in regola col GDPR? <span className="text-xs text-teal-600">apri le domande</span>
      </button>
    );
  }

  const haSitoEsistente = sitoEsistente || (r.attivo && r.sito === "si");
  const domandeSito = (
    <>
      {!conSito && haSitoEsistente && (
        <>
          <Domanda
            testo="Avete già un cookie banner a norma GDPR?"
            valore={r.banner}
            opzioni={[...SN, { v: "nonso" as const, nome: "Non so" }]}
            onScegli={(v) => scrivi({ banner: v })}
          />
          {r.banner === "si" && (
            <Testo etichetta="Quale?" valore={r.bannerQuale} onCambia={(v) => scrivi({ bannerQuale: v })} segnaposto="es. Iubenda, Cookiebot, fatto dal webmaster" />
          )}
        </>
      )}
      {(conSito || haSitoEsistente) && (
        <>
          <Domanda testo="Quante visite all'anno?" valore={r.visite} opzioni={VISITE} onScegli={(v) => scrivi({ visite: v })} nota="non lo sa → Elmo BASE" />
          <Domanda testo={conSito ? "Il sito sarà in altre lingue?" : "Il sito è anche in altre lingue?"} valore={r.sitoLingue} opzioni={SN} onScegli={(v) => scrivi({ sitoLingue: v })} />
        </>
      )}
    </>
  );

  const riassunto = esito.taglia
    ? `licenza ${NOME_TAGLIA[esito.taglia]}${proposte.length ? ` · ${proposte.length} proposte` : ""}`
    : "manca il numero di dipendenti";

  return (
    <div className="rounded-xl border border-teal-200 bg-teal-50/40">
      <button type="button" onClick={() => setAperto(!aperto)} className="flex w-full items-center gap-2 px-3 py-2 text-left">
        {aperto ? <ChevronDown className="h-4 w-4 text-teal-600" /> : <ChevronRight className="h-4 w-4 text-teal-500" />}
        <Lock className="h-4 w-4 text-teal-700" />
        <span className="text-sm font-semibold text-slate-800">Privacy (PrivacyLab)</span>
        <span className={cn("truncate text-xs", esito.taglia ? "text-slate-500" : "font-medium text-red-600")}>{riassunto}</span>
      </button>

      {aperto && (
        <div className="space-y-3 border-t border-teal-100 px-3 py-3">
          {esito.blocchi.length > 0 && (
            <ul className="rounded-lg bg-red-50 px-2.5 py-1.5 text-xs font-medium text-red-700">
              {esito.blocchi.map((b) => (
                <li key={b}>{b}</li>
              ))}
            </ul>
          )}

          {esito.avvisi.length > 0 && (
            <ul className="rounded-lg bg-amber-50 px-2.5 py-1.5 text-xs text-amber-800">
              {esito.avvisi.map((a) => (
                <li key={a}>⚠️ {a}</li>
              ))}
            </ul>
          )}

          {/* LA TAGLIA: del cliente, o dai dipendenti (obbligatori) */}
          <div className="space-y-1.5 rounded-lg bg-white px-2.5 py-2">
            {licenzaCliente && !r.cambiaTaglia ? (
              <p className="text-xs text-slate-600">
                Il cliente ha già la licenza <strong>{NOME_TAGLIA[licenzaCliente.taglia]}</strong>
                {licenzaCliente.quando && ` (dal ${new Date(licenzaCliente.quando).toLocaleDateString("it-IT")})`}: i tool si propongono in questa taglia.{" "}
                <button type="button" onClick={() => scrivi({ cambiaTaglia: true })} className="text-teal-700 underline">
                  I dipendenti sono cambiati?
                </button>
              </p>
            ) : (
              <>
                <Domanda
                  testo="Che cos'è?"
                  valore={r.ente ?? "azienda"}
                  opzioni={[
                    { v: "azienda", nome: "Azienda" },
                    { v: "pubblico", nome: "Ente pubblico" },
                    { v: "scuola", nome: "Scuola" },
                    { v: "noprofit", nome: "No profit" },
                  ]}
                  onScegli={(v) => scrivi({ ente: v ?? "azienda" })}
                />
                {r.ente === "scuola" || r.ente === "noprofit" ? (
                  <p className="text-xs text-slate-500">Scuole e no profit: sempre licenza <strong>SMALL / EDU</strong>.</p>
                ) : (
                  <Domanda
                    testo="Quanti dipendenti ha l'azienda? *"
                    valore={r.dipendenti}
                    opzioni={FASCE.map((f) => ({ v: f.id, nome: f.nome }))}
                    onScegli={(v) => scrivi({ dipendenti: v })}
                    nota={r.dipendenti ? `→ licenza ${NOME_TAGLIA[FASCE.find((f) => f.id === r.dipendenti)!.taglia]}` : "obbligatoria: decide la taglia"}
                  />
                )}
                {licenzaCliente && (
                  <button type="button" onClick={() => scrivi({ cambiaTaglia: false })} className="text-[11px] text-slate-500 underline">
                    Torna alla licenza del cliente ({NOME_TAGLIA[licenzaCliente.taglia]})
                  </button>
                )}
              </>
            )}
          </div>

          {/* IL SITO CHE VENDIAMO: la taglia di Elmo e le lingue */}
          {(conSito || sitoEsistente) && !r.attivo && (
            <div className="space-y-1.5 rounded-lg bg-white px-2.5 py-2">
              <p className="text-[11px] font-semibold uppercase tracking-wide text-teal-700">
                {conSito ? "Il sito nuovo nel preventivo" : "Il sito che c'è già (restyling, modifiche, hosting…)"}
              </p>
              {domandeSito}
              {r.sitoLingue === "si" && <SceltaLingue r={r} scrivi={scrivi} />}
            </div>
          )}

          {r.attivo && (
            <div className="space-y-2 rounded-lg bg-white px-2.5 py-2">
              <Sezione titolo="A · In regola col GDPR">
                <Domanda
                  testo="Oltre alla verifica annuale al rinnovo, servono verifiche durante l'anno?"
                  valore={r.verifiche}
                  opzioni={[
                    { v: "no", nome: "No" },
                    { v: "6", nome: "Ogni 6 mesi" },
                    { v: "3", nome: "Ogni 3 mesi" },
                    { v: "2", nome: "Ogni 2 mesi" },
                  ]}
                  onScegli={(v) => scrivi({ verifiche: v })}
                />
                <Domanda testo="Avete già fatto un controllo complessivo di privacy, informatica e dati?" valore={r.checkup} opzioni={SN} onScegli={(v) => scrivi({ checkup: v })} />
              </Sezione>

              <Sezione titolo="B · Sito, e-commerce o app a norma">
                {conSito ? (
                  <p className="text-xs text-slate-500">Nel preventivo c&apos;è un nostro sito nuovo: Elmo si propone comunque.</p>
                ) : sitoEsistente ? (
                  <p className="text-xs text-slate-500">Si lavora su un sito che c&apos;è già: va controllato il banner.</p>
                ) : (
                  <Domanda testo="Avete un sito, un e-commerce o un'app?" valore={r.sito} opzioni={SN} onScegli={(v) => scrivi({ sito: v })} />
                )}
                {domandeSito}
              </Sezione>

              <Sezione titolo="C · Fornitori esterni">
                <Domanda testo="Volete verificare che i vostri fornitori siano a norma GDPR?" valore={r.fornitori} opzioni={SN} onScegli={(v) => scrivi({ fornitori: v })} nota="facoltativo, non è un obbligo" />
              </Sezione>

              <Sezione titolo="D · Furto o perdita di dati">
                <Domanda
                  testo="Sapete cosa fare se perdete o vi rubano dati?"
                  valore={r.breach}
                  opzioni={[{ v: "si", nome: "Sì, c'è una procedura" }, { v: "no", nome: "No" }, { v: "nonso", nome: "Non so" }]}
                  onScegli={(v) => scrivi({ breach: v })}
                />
                {r.breach === "si" && <Testo etichetta="Come la gestite?" valore={r.breachCome} onCambia={(v) => scrivi({ breachCome: v })} segnaposto="es. su carta, su Excel" />}
              </Sezione>

              <Sezione titolo="E · Formazione">
                <Domanda testo="Il personale che tratta dati è stato formato sulla privacy?" valore={r.formati} opzioni={SN} onScegli={(v) => scrivi({ formati: v })} />
                {r.formati && (
                  <label className="ml-4 flex items-center gap-1.5 text-xs text-slate-500">
                    Quante persone da formare?
                    <input
                      key={r.formatiQuanti ?? ""}
                      type="number"
                      min={1}
                      defaultValue={r.formatiQuanti ?? ""}
                      onBlur={(e) => scrivi({ formatiQuanti: Number(e.target.value) > 0 ? Math.round(Number(e.target.value)) : undefined })}
                      className="w-16 rounded border border-slate-200 px-1.5 py-0.5 text-right text-slate-700"
                    />
                  </label>
                )}
                {r.formati === "si" && <Testo etichetta="Come? Avete gli attestati?" valore={r.formatiCome} onCambia={(v) => scrivi({ formatiCome: v })} />}
              </Sezione>

              <Sezione titolo="F · Whistleblowing">
                {r.dipendenti === "16-99" && (
                  <Domanda testo="Avete 50 o più dipendenti?" valore={r.oltre50} opzioni={SN} onScegli={(v) => scrivi({ oltre50: v })} />
                )}
                <Domanda testo="Avete un modello organizzativo 231?" valore={r.modello231} opzioni={SN} onScegli={(v) => scrivi({ modello231: v })} />
                <p className="text-[10px] text-slate-400">Obbligatorio con 50+ dipendenti, col modello 231 e per gli enti pubblici.</p>
              </Sezione>

              <Sezione titolo="G · Documenti in altre lingue">
                <Domanda testo="Vi servono i documenti privacy anche in un'altra lingua?" valore={r.documentiLingue} opzioni={SN} onScegli={(v) => scrivi({ documentiLingue: v })} nota="di base escono in italiano" />
              </Sezione>
              {(r.documentiLingue === "si" || r.sitoLingue === "si") && <SceltaLingue r={r} scrivi={scrivi} />}

              <Sezione titolo="H · Archivio">
                <Domanda testo="Avete molti documenti privacy da conservare?" valore={r.archivio} opzioni={SN} onScegli={(v) => scrivi({ archivio: v })} />
              </Sezione>

              <Sezione titolo="I · Sicurezza informatica">
                <Domanda
                  testo="Avete backup, password personali per ognuno, accessi protetti e antivirus aggiornati?"
                  valore={r.sicurezza}
                  opzioni={[{ v: "si", nome: "Sì" }, { v: "parte", nome: "In parte" }, { v: "no", nome: "No" }]}
                  onScegli={(v) => scrivi({ sicurezza: v })}
                />
              </Sezione>
            </div>
          )}

          {!r.attivo && (
            <button type="button" onClick={() => scrivi({ attivo: true })} className="text-xs font-medium text-teal-700 underline">
              Fai anche le domande sulla privacy (GDPR, fornitori, data breach, formazione…)
            </button>
          )}

          {/* LE PROPOSTE */}
          {proposte.length > 0 && (
            <div>
              <div className="mb-1 flex items-center gap-2">
                <span className="text-xs font-semibold text-slate-700">Prodotti proposti</span>
                {daAggiungere.length > 0 && (
                  <button
                    type="button"
                    onClick={() => daAggiungere.forEach(aggiungi)}
                    className="inline-flex items-center gap-1 rounded-lg bg-teal-700 px-2 py-0.5 text-xs font-medium text-white hover:bg-teal-800"
                  >
                    <Plus className="h-3 w-3" /> Aggiungi obbligatori e consigliati ({daAggiungere.length})
                  </button>
                )}
              </div>
              <ul className="space-y-1">
                {proposte.map((p) => (
                  <li key={p.codice} className="flex items-start gap-2 rounded-lg bg-white px-2 py-1 text-xs">
                    <span className={cn("mt-0.5 shrink-0 rounded px-1.5 py-px text-[10px] font-semibold", LIVELLO[p.livello].classe)}>
                      {LIVELLO[p.livello].nome}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block font-medium text-slate-800">
                        {p.servizio?.nome ?? p.codice}
                        {p.quantita > 1 && <span className="ml-1 text-slate-500">× {p.quantita}</span>}
                        {!p.servizio && <span className="ml-1 text-[10px] font-normal text-red-600">non nel catalogo (manca il blocco 100?)</span>}
                      </span>
                      <span className="block text-[10px] text-slate-400">{p.motivo}</span>
                      {p.nota && <span className="block text-[10px] italic text-amber-700">📝 {p.nota}</span>}
                    </span>
                    {p.servizio && (
                      <button
                        type="button"
                        onClick={() => aggiungi(p)}
                        aria-label="Aggiungi al preventivo"
                        className="rounded border border-slate-200 p-0.5 text-slate-500 hover:border-teal-500 hover:text-teal-700"
                      >
                        <Plus className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </li>
                ))}
              </ul>
              <p className="mt-1 text-[10px] text-slate-400">Le note 📝 sono promemoria per voi: non vanno nel PDF del cliente.</p>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

const VISITE = [
  { v: "300" as const, nome: "fino a 300.000" },
  { v: "600" as const, nome: "300–600.000" },
  { v: "oltre" as const, nome: "oltre 600.000" },
  { v: "nonso" as const, nome: "non lo so" },
];

function Sezione({ titolo, children }: { titolo: string; children: React.ReactNode }) {
  return (
    <div className="space-y-1">
      <p className="text-[11px] font-semibold uppercase tracking-wide text-teal-700">{titolo}</p>
      {children}
    </div>
  );
}

function SceltaLingue({ r, scrivi }: { r: RispostePrivacy; scrivi: (p: Partial<RispostePrivacy>) => void }) {
  const scelte = r.lingue ?? [];
  return (
    <div className="ml-4 flex flex-wrap items-center gap-1.5 text-xs">
      <span className="text-slate-500">Quali lingue? (una licenza per lingua)</span>
      {LINGUE.map((l) => {
        const on = scelte.includes(l);
        return (
          <button
            key={l}
            type="button"
            onClick={() => scrivi({ lingue: on ? scelte.filter((x) => x !== l) : [...scelte, l] })}
            className={cn(
              "rounded-full border px-2 py-0.5 capitalize",
              on ? "border-teal-700 bg-teal-700 text-white" : "border-slate-200 bg-white text-slate-600 hover:border-teal-400",
            )}
          >
            {l}
          </button>
        );
      })}
    </div>
  );
}
