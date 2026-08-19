"use client";

// SCHEDA AZIENDA — si apre sopra l'elenco: qui si vedono e si modificano
// tutti i dati dell'azienda selezionata.
import { useState } from "react";
import Link from "next/link";
import { Building2, KeyRound, X, Check } from "lucide-react";
import {
  updateContatto,
  relazioneDi,
  possibiliMadri,
  settoriDi,
  settoriDisponibili,
  RELAZIONE_SINGOLARE,
  type Contatto,
} from "@/lib/contatti-store";
import { ComboRicerca } from "@/components/combo-ricerca";
import { MultiScelta } from "@/components/multi-scelta";
import {
  AssegnatoA,
  useNotificaModifiche,
  avvisaCambioAssegnati,
} from "@/components/assegnato-a";
import { useGruppi } from "@/lib/gruppi-store";
import { useChiSei } from "@/lib/team-store";
import { BadgeNumero } from "@/components/numero-progressivo";
import { numeroDi } from "@/lib/progressivi-store";
import { BottoneSalva } from "@/components/bottone-salva";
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
  const [salvatoOra, setSalvatoOra] = useState(false);
  // `c` è la scheda come la si vede: il salvato più le modifiche in corso.
  const c: Contatto = { ...salvato, ...bozza };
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

  const salva = () => {
    if (!daSalvare) return;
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

        {/* "Classificazione" e "Stadio pipeline" tolti su richiesta: erano
            campi da compilare a mano che dicevano cose già scritte altrove.
            Lo stadio lo decide il PREVENTIVO (accettato ⇒ vinto + cliente) e
            i numeri si tirano fuori dai Report. Il dato resta nel record. */}

        {/* La «prossima azione commerciale» (da chiamare/incontrare/da fare
            + quando) è stata TOLTA il 20/08/2026 con tutta la vecchia
            gestione: i promemoria si mettono a CALENDARIO, non in
            anagrafica. I campi tipo/quando/fatto restano nel dato. */}

        {/* TAPPE DEI PIANI MENSILI SU MISURA: vuote valgono quelle del
            prodotto/servizio. Servono per i clienti che rispondono in due
            giorni e per quelli che ne vogliono due settimane. */}
        <div className="rounded-lg border border-slate-200 bg-slate-50/70 p-2.5 sm:col-span-2 lg:col-span-3">
          <span className="block text-xs font-medium text-slate-600">
            Lavoro mensile — ore pattuite e tempi dei piani
          </span>
          <span className="mb-2 block text-[11px] text-slate-400">
            Le ore/mese concordate col cliente servono ai report (residuo =
            pattuite meno fatte). I tempi valgono solo per i servizi che si
            ripetono ogni mese: vuoti, comandano quelli del prodotto/servizio
            (di fabbrica: piano entro il 15, poi 5 giorni al cliente).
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
            <label className="block">
              <span className="mb-1 block text-[11px] font-medium text-slate-500">
                Piano al cliente entro il giorno
              </span>
              <input
                type="number"
                min={1}
                max={28}
                step={1}
                inputMode="numeric"
                placeholder="come il servizio"
                value={c.giorniPreparazione ?? ""}
                onChange={(e) =>
                  set({
                    giorniPreparazione:
                      e.target.value === ""
                        ? undefined
                        : Number(e.target.value),
                  })
                }
                className="input max-w-[9rem]"
              />
            </label>
            <label className="block">
              <span className="mb-1 block text-[11px] font-medium text-slate-500">
                Giorni per il suo ok
              </span>
              <input
                type="number"
                min={1}
                max={20}
                step={1}
                inputMode="numeric"
                placeholder="come il servizio"
                value={c.giorniOkCliente ?? ""}
                onChange={(e) =>
                  set({
                    giorniOkCliente:
                      e.target.value === ""
                        ? undefined
                        : Number(e.target.value),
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
          dal pannello "Relazioni" di destra. */}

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
