"use client";

// NEWSLETTER — le newsletter DI SCALAWEB ai propri contatti (21/08/2026).
// Da non confondere col servizio mail marketing venduto ai clienti: qui
// l'azienda scrive alla PROPRIA base. La grafica della mail si disegna in
// BREVO (modelli); il CRM fa il resto: destinatari coi filtri e i consensi,
// de-duplica, invio via API e risultati che tornano indietro.
import { useEffect, useMemo, useState } from "react";
import {
  Send,
  Plus,
  X,
  RefreshCw,
  ExternalLink,
  FlaskConical,
} from "lucide-react";
import { ListaTabella, type Colonna } from "@/components/lista-tabella";
import { BottoneSalva } from "@/components/bottone-salva";
import { cn } from "@/lib/utils";
import {
  useCampagneNewsletter,
  addCampagna,
  updateCampagna,
  removeCampagna,
  type CampagnaNewsletter,
  type DestinatarioNewsletter,
} from "@/lib/newsletter-store";
import {
  useAreeOperative,
  addAreaOperativa,
  rinominaAreaOperativa,
  removeAreaOperativa,
  type AreaOperativa,
} from "@/lib/aree-operative-store";
import {
  usePersone,
  updatePersonaContatto,
  type PersonaContatto,
} from "@/lib/persone-store";
import {
  useContatti,
  updateContatto,
  relazioneDi,
  RELAZIONI,
  RELAZIONE_LABELS,
  type Contatto,
  type Relazione,
} from "@/lib/contatti-store";

// ── Il collegamento a Brevo, letto una volta all'apertura ──────────────
type Mittente = { id: number; nome: string; email: string };
type Modello = { id: number; nome: string; oggetto?: string };
type StatoBrevo = {
  caricato: boolean;
  collegato: boolean;
  errore?: string;
  account?: { email: string; societa?: string };
  mittenti: Mittente[];
};

const fmtData = (iso?: string) =>
  iso
    ? new Date(iso).toLocaleDateString("it-IT", {
        day: "2-digit",
        month: "2-digit",
        year: "numeric",
      })
    : "";
const fmtDataOra = (iso?: string) =>
  iso
    ? new Date(iso).toLocaleString("it-IT", {
        day: "2-digit",
        month: "2-digit",
        hour: "2-digit",
        minute: "2-digit",
      })
    : "";

export default function NewsletterPage() {
  const campagne = useCampagneNewsletter();
  const persone = usePersone();
  const aziende = useContatti();
  const [formAperto, setFormAperto] = useState(false);
  const [apertaId, setApertaId] = useState<string | null>(null);
  // Doppio click per eliminare una campagna GIÀ INVIATA (conferma in
  // pagina: la finestrella del browser su certi browser non compare).
  const [confermaEliminaId, setConfermaEliminaId] = useState<string | null>(
    null,
  );
  // Il raggruppamento per TIPOLOGIA (chiesto il 21/08: «per non vedere
  // nel tempo tutto il listone»): tendina sopra l'elenco + colonna.
  const [tipologiaFiltro, setTipologiaFiltro] = useState("");
  const tipologie = useMemo(() => {
    const s = new Set<string>();
    for (const c of campagne) if (c.tipologia?.trim()) s.add(c.tipologia.trim());
    return [...s].sort((a, b) => a.localeCompare(b));
  }, [campagne]);
  const campagneVisibili = tipologiaFiltro
    ? campagne.filter((c) => (c.tipologia ?? "").trim() === tipologiaFiltro)
    : campagne;
  const inModifica = campagne.find((c) => c.id === apertaId) ?? null;

  const [brevo, setBrevo] = useState<StatoBrevo>({
    caricato: false,
    collegato: false,
    mittenti: [],
  });
  const [modelli, setModelli] = useState<Modello[]>([]);

  useEffect(() => {
    let vivo = true;
    (async () => {
      try {
        const r = await fetch("/api/newsletter/stato");
        const j = await r.json();
        if (!vivo) return;
        setBrevo({
          caricato: true,
          collegato: !!j.collegato,
          errore: j.errore,
          account: j.account,
          mittenti: j.mittenti ?? [],
        });
        if (j.collegato) {
          const rm = await fetch("/api/newsletter/modelli");
          const jm = await rm.json();
          if (vivo && jm.ok) setModelli(jm.modelli ?? []);
        }
      } catch {
        if (vivo)
          setBrevo({
            caricato: true,
            collegato: false,
            errore: "Il server non risponde.",
            mittenti: [],
          });
      }
    })();
    return () => {
      vivo = false;
    };
  }, []);

  const aperta = formAperto || !!inModifica;
  const apriScheda = (c: CampagnaNewsletter) => {
    setFormAperto(false);
    setApertaId(c.id);
    if (typeof window !== "undefined")
      window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const colonne: Colonna<CampagnaNewsletter>[] = [
    {
      key: "nome",
      label: "Campagna",
      filtro: (r) => r.nome,
      render: (r) => (
        <button
          type="button"
          onClick={() => apriScheda(r)}
          title="Apri la campagna"
          className="text-left font-medium text-blue-700 hover:underline"
        >
          {r.nome}
        </button>
      ),
    },
    {
      key: "tipologia",
      label: "Tipologia",
      filtro: (r) => r.tipologia ?? "",
      render: (r) =>
        r.tipologia ? (
          <span className="rounded-full bg-slate-100 px-2 py-0.5 text-xs font-medium text-slate-600">
            {r.tipologia}
          </span>
        ) : (
          <span className="text-slate-300">—</span>
        ),
    },
    {
      key: "oggetto",
      label: "Oggetto",
      filtro: (r) => r.oggetto ?? "",
      render: (r) => r.oggetto ?? <span className="text-slate-300">—</span>,
    },
    {
      key: "stato",
      label: "Stato",
      filtro: (r) => (r.stato === "inviata" ? "inviata" : "bozza"),
      render: (r) =>
        r.stato === "inviata" ? (
          <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-xs font-medium text-emerald-700">
            Inviata
          </span>
        ) : (
          <span className="rounded-full bg-amber-50 px-2 py-0.5 text-xs font-medium text-amber-700">
            Bozza
          </span>
        ),
    },
    {
      key: "destinatari",
      label: "Destinatari",
      render: (r) => (
        <span className="tabular-nums">{r.destinatari.length}</span>
      ),
    },
    {
      key: "inviata",
      label: "Inviata il",
      render: (r) =>
        r.inviataAt ? (
          fmtData(r.inviataAt)
        ) : (
          <span className="text-slate-300">—</span>
        ),
    },
    {
      key: "risultati",
      label: "Aperture / Click",
      render: (r) =>
        r.risultati?.aggiornatoAt ? (
          <span className="tabular-nums">
            {r.risultati.aperture ?? 0} / {r.risultati.click ?? 0}
          </span>
        ) : (
          <span className="text-slate-300">—</span>
        ),
    },
  ];

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-2">
        <div>
          <h1 className="flex items-center gap-2 text-2xl font-semibold text-slate-900">
            <Send className="h-6 w-6" /> Newsletter
          </h1>
          <p className="text-sm text-slate-500">
            {inModifica
              ? "Scheda della campagna."
              : formAperto
                ? "Nuova campagna."
                : "Le newsletter di Scalaweb ai propri contatti: la grafica si fa in Brevo, qui destinatari, consensi, invio e risultati."}
          </p>
        </div>
        {!aperta && (
          <button
            type="button"
            onClick={() => {
              setApertaId(null);
              setFormAperto(true);
            }}
            className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-2 text-sm font-medium text-white hover:bg-emerald-700"
          >
            <Plus className="h-4 w-4" /> Crea
          </button>
        )}
      </div>

      {/* Lo stato del collegamento: giallo finché Brevo non risponde. */}
      {brevo.caricato && !brevo.collegato && (
        <div className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-800">
          <strong>Brevo non collegato.</strong>{" "}
          {brevo.errore ??
            "Controlla la chiave BREVO_API_KEY in .env.local e su Vercel."}{" "}
          Le campagne si possono preparare lo stesso: l&apos;invio si sblocca
          appena il collegamento funziona.
        </div>
      )}
      {brevo.collegato && brevo.mittenti.length === 0 && (
        <div className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-800">
          Brevo è collegato ({brevo.account?.email}) ma non ha{" "}
          <strong>mittenti verificati</strong>: aprilo e verifica un mittente
          in Impostazioni → Mittenti e domini, altrimenti l&apos;invio viene
          rifiutato.
        </div>
      )}

      {aperta ? (
        <FormCampagna
          campagna={inModifica}
          brevo={brevo}
          modelli={modelli}
          persone={persone}
          aziende={aziende}
          onDone={() => {
            setFormAperto(false);
            setApertaId(null);
          }}
        />
      ) : (
        <>
          {tipologie.length > 0 && (
            <div className="flex flex-wrap items-center gap-2">
              <select
                value={tipologiaFiltro}
                onChange={(e) => setTipologiaFiltro(e.target.value)}
                aria-label="Filtra per tipologia"
                className="input max-w-[16rem] py-1.5 text-sm"
              >
                <option value="">— tutte le tipologie —</option>
                {tipologie.map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </select>
              {tipologiaFiltro && (
                <span className="text-xs text-slate-400">
                  {campagneVisibili.length} campagne in «{tipologiaFiltro}» ·{" "}
                  <button
                    type="button"
                    onClick={() => setTipologiaFiltro("")}
                    className="text-blue-600 hover:underline"
                  >
                    vedi tutte
                  </button>
                </span>
              )}
            </div>
          )}
          {confermaEliminaId && (
            <div className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-800">
              La campagna «
              {campagne.find((c) => c.id === confermaEliminaId)?.nome}» è già
              stata inviata: eliminarla cancella solo lo storico nel CRM (le
              mail non si richiamano). <strong>Premi di nuovo la X</strong> per
              eliminarla davvero, o{" "}
              <button
                type="button"
                onClick={() => setConfermaEliminaId(null)}
                className="font-medium text-blue-700 hover:underline"
              >
                lascia perdere
              </button>
              .
            </div>
          )}
          <ListaTabella
            righe={campagneVisibili}
            colonne={colonne}
            onApri={apriScheda}
            onElimina={(r) => {
              if (r.stato !== "inviata" || confermaEliminaId === r.id) {
                removeCampagna(r.id);
                setConfermaEliminaId(null);
              } else {
                setConfermaEliminaId(r.id);
              }
            }}
            vuoto="Nessuna campagna ancora. Tocca Crea per preparare la prima newsletter."
          />
        </>
      )}
    </div>
  );
}

// ═══════════════════════════════════════════════════════════════════════
// LA SCHEDA DELLA CAMPAGNA
// ═══════════════════════════════════════════════════════════════════════
function FormCampagna({
  campagna,
  brevo,
  modelli,
  persone,
  aziende,
  onDone,
}: {
  campagna: CampagnaNewsletter | null;
  brevo: StatoBrevo;
  modelli: Modello[];
  persone: PersonaContatto[];
  aziende: Contatto[];
  onDone: () => void;
}) {
  const inviata = campagna?.stato === "inviata";
  const [nome, setNome] = useState(campagna?.nome ?? "");
  const [tipologia, setTipologia] = useState(campagna?.tipologia ?? "");
  const [oggetto, setOggetto] = useState(campagna?.oggetto ?? "");
  // Le tipologie già usate, per suggerirle mentre si scrive.
  const tutteLeCampagne = useCampagneNewsletter();
  const tipologieEsistenti = useMemo(() => {
    const s = new Set<string>();
    for (const c of tutteLeCampagne)
      if (c.tipologia?.trim()) s.add(c.tipologia.trim());
    return [...s].sort((a, b) => a.localeCompare(b));
  }, [tutteLeCampagne]);
  const [mittenteNome, setMittenteNome] = useState(
    campagna?.mittenteNome ?? brevo.mittenti[0]?.nome ?? "Scalaweb",
  );
  const [mittenteEmail, setMittenteEmail] = useState(
    campagna?.mittenteEmail ?? brevo.mittenti[0]?.email ?? "",
  );
  const [modelloId, setModelloId] = useState<number | "">(
    campagna?.modelloId ?? "",
  );
  const [errore, setErrore] = useState("");
  const [esito, setEsito] = useState("");
  const [lavora, setLavora] = useState(false);
  const [emailProva, setEmailProva] = useState("");
  // La conferma dell'invio vive DENTRO la pagina: la finestrella nativa
  // del browser (window.confirm) su alcuni browser non compare e il
  // pulsante sembrava morto (successo all'utente il 21/08/2026).
  // Il «Sì» resta spento per un attimo quando compare: un doppio click
  // sull'«Invia adesso» non deve MAI trasformarsi in un invio vero.
  const [chiediConferma, setChiediConferma] = useState(false);
  const [confermaPronta, setConfermaPronta] = useState(false);

  // Se la scheda si apre prima che Brevo abbia risposto, i mittenti
  // arrivano dopo: appena ci sono, si aggancia il primo verificato.
  useEffect(() => {
    if (!mittenteEmail && brevo.mittenti.length > 0) {
      setMittenteEmail(brevo.mittenti[0].email);
      setMittenteNome(brevo.mittenti[0].nome);
    }
  }, [brevo.mittenti, mittenteEmail]);

  // ── I FILTRI dei destinatari (solo per le bozze) ─────────────────────
  const [conContatti, setConContatti] = useState(true);
  const [conAziende, setConAziende] = useState(true);
  const [senzaAzienda, setSenzaAzienda] = useState(true);
  const [relSel, setRelSel] = useState<Set<Relazione>>(new Set());
  const [settore, setSettore] = useState("");
  const [provincia, setProvincia] = useState("");
  // L'AREA OPERATIVA (25/08/2026): «manda a tutti i contatti di Privacy».
  // Vale sui CONTATTI (le aree stanno sulla loro scheda), non sulle aziende.
  const areeOperative = useAreeOperative();
  const [area, setArea] = useState("");
  const [esclusi, setEsclusi] = useState<Set<string>>(new Set());

  const aziendePerId = useMemo(() => {
    const m = new Map<string, Contatto>();
    for (const a of aziende) m.set(a.id, a);
    return m;
  }, [aziende]);

  // Le tendine dei filtri si riempiono da sole coi dati veri.
  const settoriDisponibili = useMemo(() => {
    const s = new Set<string>();
    for (const a of aziende) {
      for (const x of a.settori ?? []) s.add(x);
      if (a.settore) s.add(a.settore);
    }
    return [...s].sort((x, y) => x.localeCompare(y));
  }, [aziende]);
  const provinceDisponibili = useMemo(() => {
    const s = new Set<string>();
    for (const a of aziende)
      if (a.provincia?.trim()) s.add(a.provincia.trim().toUpperCase());
    return [...s].sort();
  }, [aziende]);

  // ── LA FOTOGRAFIA: chi riceve, coi consensi e la de-duplica ──────────
  const raccolta = useMemo(() => {
    const out: DestinatarioNewsletter[] = [];
    const visti = new Set<string>();
    let doppioni = 0;
    let senzaConsenso = 0;

    const relOk = (r?: Relazione) => relSel.size === 0 || (!!r && relSel.has(r));
    const settoreOk = (a: Contatto) =>
      !settore || (a.settori ?? []).includes(settore) || a.settore === settore;
    const provinciaOk = (a: Contatto) =>
      !provincia || (a.provincia ?? "").trim().toUpperCase() === provincia;

    if (conContatti) {
      for (const p of persone) {
        const email = (p.email ?? "").trim().toLowerCase();
        if (!email.includes("@")) continue;
        if (p.consensoNewsletter !== "si") {
          senzaConsenso++;
          continue;
        }
        // il filtro AREA OPERATIVA: solo chi è associato a quell'area
        if (area && !(p.areeOperative ?? []).includes(area)) continue;
        const az = p.aziendaId ? aziendePerId.get(p.aziendaId) : undefined;
        if (az) {
          if (!relOk(relazioneDi(az)) || !settoreOk(az) || !provinciaOk(az))
            continue;
        } else if (!senzaAzienda) {
          continue;
        }
        if (visti.has(email)) {
          doppioni++;
          continue;
        }
        visti.add(email);
        out.push({ email, nome: p.nome, fonte: "contatto", refId: p.id });
      }
    }
    // le aree stanno sui contatti: col filtro area attivo, le caselle
    // aziendali restano fuori (non si sa a quale area appartengano)
    if (conAziende && !area) {
      for (const a of aziende) {
        const email = (a.email ?? "").trim().toLowerCase();
        if (!email.includes("@")) continue;
        if (a.consensoNewsletter !== "si") {
          senzaConsenso++;
          continue;
        }
        if (!relOk(relazioneDi(a)) || !settoreOk(a) || !provinciaOk(a))
          continue;
        if (visti.has(email)) {
          doppioni++;
          continue;
        }
        visti.add(email);
        out.push({
          email,
          nome: a.azienda || a.nome,
          fonte: "azienda",
          refId: a.id,
        });
      }
    }
    out.sort((x, y) => (x.nome ?? x.email).localeCompare(y.nome ?? y.email));
    return { out, doppioni, senzaConsenso };
  }, [
    conContatti,
    conAziende,
    senzaAzienda,
    relSel,
    settore,
    provincia,
    area,
    persone,
    aziende,
    aziendePerId,
  ]);

  const destinatari = inviata
    ? (campagna?.destinatari ?? [])
    : raccolta.out.filter((d) => !esclusi.has(d.email));

  // ── SALVA (bozza): la campagna coi destinatari fotografati ───────────
  const salvaInterno = (): string | null => {
    if (!nome.trim()) {
      setErrore("Dai un nome alla campagna per salvare.");
      return null;
    }
    setErrore("");
    const dati = {
      nome: nome.trim(),
      tipologia: tipologia.trim() || undefined,
      oggetto: oggetto.trim() || undefined,
      mittenteNome: mittenteNome.trim() || undefined,
      mittenteEmail: mittenteEmail.trim().toLowerCase() || undefined,
      modelloId: modelloId === "" ? undefined : Number(modelloId),
      modelloNome:
        modelloId === ""
          ? undefined
          : modelli.find((m) => m.id === Number(modelloId))?.nome,
      destinatari,
    };
    if (campagna) {
      updateCampagna(campagna.id, dati);
      return campagna.id;
    }
    return addCampagna({ ...dati, stato: "bozza" }).id;
  };
  const salva = () => {
    if (salvaInterno()) onDone();
  };

  // ── I CAMPI COMPLETI per parlare con Brevo ───────────────────────────
  const campiPerInvio = (): string | null => {
    if (!nome.trim()) return "Dai un nome alla campagna.";
    if (!oggetto.trim()) return "Scrivi l'oggetto della mail.";
    if (!mittenteNome.trim() || !mittenteEmail.includes("@"))
      return "Scegli il mittente (nome ed email verificata su Brevo).";
    if (modelloId === "") return "Scegli il modello grafico fatto in Brevo.";
    return null;
  };

  const prova = async () => {
    const manca = campiPerInvio();
    if (manca) {
      setErrore(manca);
      return;
    }
    if (!emailProva.includes("@")) {
      setErrore("Scrivi l'email a cui mandare la prova.");
      return;
    }
    setErrore("");
    setEsito("");
    setLavora(true);
    try {
      const r = await fetch("/api/newsletter/invia", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          modo: "prova",
          nome: nome.trim(),
          oggetto: oggetto.trim(),
          mittenteNome: mittenteNome.trim(),
          mittenteEmail: mittenteEmail.trim(),
          modelloId: Number(modelloId),
          emailProva: [emailProva.trim()],
        }),
      });
      const j = await r.json();
      if (j.ok) setEsito(`Mail di prova inviata a ${emailProva.trim()}.`);
      else setErrore(j.errore ?? "La prova non è partita.");
    } catch {
      setErrore("Il server non risponde: riprova.");
    } finally {
      setLavora(false);
    }
  };

  // Primo click su «Invia adesso»: si controlla che sia tutto pronto e si
  // mostra la conferma in pagina. L'invio vero parte solo da «Sì, invia».
  const chiediInvio = () => {
    const manca = campiPerInvio();
    if (manca) {
      setErrore(manca);
      return;
    }
    if (destinatari.length === 0) {
      setErrore(
        "Nessun destinatario: servono schede con email e consenso «Iscritto».",
      );
      return;
    }
    setErrore("");
    setEsito("");
    setConfermaPronta(false);
    setChiediConferma(true);
    window.setTimeout(() => setConfermaPronta(true), 1500);
  };

  const invia = async () => {
    setChiediConferma(false);
    setErrore("");
    setEsito("");
    setLavora(true);
    try {
      const id = salvaInterno();
      if (!id) return;
      const r = await fetch("/api/newsletter/invia", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          modo: "vero",
          nome: nome.trim(),
          oggetto: oggetto.trim(),
          mittenteNome: mittenteNome.trim(),
          mittenteEmail: mittenteEmail.trim(),
          modelloId: Number(modelloId),
          destinatari,
        }),
      });
      const j = await r.json();
      if (j.ok) {
        updateCampagna(id, {
          stato: "inviata",
          inviataAt: new Date().toISOString(),
          brevoCampagnaId: j.brevoCampagnaId,
          brevoListaId: j.brevoListaId,
          destinatari,
        });
        setEsito(
          `Newsletter inviata a ${j.destinatariCaricati ?? destinatari.length} destinatari. I numeri arrivano con «Aggiorna risultati».`,
        );
        onDone();
      } else {
        setErrore(j.errore ?? "L'invio non è partito.");
      }
    } catch {
      setErrore("Il server non risponde: riprova.");
    } finally {
      setLavora(false);
    }
  };

  // ── I RISULTATI (campagna già inviata) ───────────────────────────────
  const aggiornaRisultati = async () => {
    if (!campagna?.brevoCampagnaId) return;
    setErrore("");
    setLavora(true);
    try {
      const r = await fetch("/api/newsletter/risultati", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          brevoCampagnaId: campagna.brevoCampagnaId,
          brevoListaId: campagna.brevoListaId,
        }),
      });
      const j = await r.json();
      if (!j.ok) {
        setErrore(j.errore ?? "Brevo non risponde.");
        return;
      }
      updateCampagna(campagna.id, { risultati: j.risultati });
      // Le DISISCRIZIONI tornano sui consensi del CRM: chi si è tolto non
      // va più disturbato (e non si riaccende a mano senza nuovo consenso).
      const fuori = new Set<string>(
        ((j.disiscritti as string[]) ?? []).map((e) => e.toLowerCase()),
      );
      let spenti = 0;
      if (fuori.size > 0) {
        const adesso = new Date().toISOString();
        for (const p of persone) {
          const e = (p.email ?? "").trim().toLowerCase();
          if (e && fuori.has(e) && p.consensoNewsletter === "si") {
            updatePersonaContatto(p.id, {
              consensoNewsletter: "disiscritto",
              consensoData: adesso,
            });
            spenti++;
          }
        }
        for (const a of aziende) {
          const e = (a.email ?? "").trim().toLowerCase();
          if (e && fuori.has(e) && a.consensoNewsletter === "si") {
            updateContatto(a.id, {
              consensoNewsletter: "disiscritto",
              consensoData: adesso,
            });
            spenti++;
          }
        }
      }
      setEsito(
        spenti > 0
          ? `Risultati aggiornati. ${spenti} ${spenti === 1 ? "consenso spento" : "consensi spenti"} nel CRM (disiscritti).`
          : "Risultati aggiornati.",
      );
    } catch {
      setErrore("Il server non risponde: riprova.");
    } finally {
      setLavora(false);
    }
  };

  const ris = campagna?.risultati;

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        if (!inviata) salva();
      }}
      className="grid gap-3 rounded-xl border border-slate-200 bg-white p-4 sm:grid-cols-2 lg:grid-cols-3"
    >
      <div className="flex items-center justify-between gap-2 sm:col-span-2 lg:col-span-3">
        <span className="text-sm font-semibold text-slate-800">
          {campagna
            ? `Campagna — ${campagna.nome}`
            : "Nuova campagna newsletter"}
          {inviata && (
            <span className="ml-2 rounded-full bg-emerald-50 px-2 py-0.5 text-xs font-medium text-emerald-700">
              Inviata il {fmtData(campagna?.inviataAt)}
            </span>
          )}
        </span>
        <button
          type="button"
          onClick={onDone}
          aria-label="Chiudi scheda"
          className="grid h-8 w-8 place-items-center rounded-lg text-slate-400 hover:bg-slate-100"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      <label className="relative block">
        <span className="mb-1 block text-xs font-medium text-slate-500">
          Nome della campagna *
        </span>
        <input
          value={nome}
          onChange={(e) => {
            setNome(e.target.value);
            if (errore) setErrore("");
          }}
          autoFocus={!inviata}
          disabled={inviata}
          placeholder="Es. Novità di settembre"
          className={cn("input", errore && !nome.trim() && "border-red-400")}
        />
      </label>
      <label className="block">
        <span className="mb-1 block text-xs font-medium text-slate-500">
          Oggetto della mail *
        </span>
        <input
          value={oggetto}
          onChange={(e) => setOggetto(e.target.value)}
          disabled={inviata}
          placeholder="Quello che si legge nella casella di posta"
          className="input"
        />
      </label>

      {/* IL MITTENTE: uno di quelli VERIFICATI su Brevo, o scritto a mano */}
      <div className="block">
        <span className="mb-1 block text-xs font-medium text-slate-500">
          Mittente {brevo.mittenti.length > 0 && "(verificato su Brevo)"}
        </span>
        {brevo.mittenti.length > 0 ? (
          <select
            value={mittenteEmail}
            onChange={(e) => {
              const m = brevo.mittenti.find((x) => x.email === e.target.value);
              setMittenteEmail(e.target.value);
              if (m) setMittenteNome(m.nome);
            }}
            disabled={inviata}
            className="input"
          >
            {!brevo.mittenti.some((m) => m.email === mittenteEmail) && (
              <option value={mittenteEmail}>
                {mittenteEmail || "— scegli —"}
              </option>
            )}
            {brevo.mittenti.map((m) => (
              <option key={m.id} value={m.email}>
                {m.nome} — {m.email}
              </option>
            ))}
          </select>
        ) : (
          <div className="grid grid-cols-2 gap-2">
            <input
              value={mittenteNome}
              onChange={(e) => setMittenteNome(e.target.value)}
              disabled={inviata}
              placeholder="Nome"
              className="input"
            />
            <input
              value={mittenteEmail}
              onChange={(e) => setMittenteEmail(e.target.value)}
              disabled={inviata}
              placeholder="mittente@scalaweb.it"
              className="input"
            />
          </div>
        )}
      </div>

      {/* IL MODELLO GRAFICO: la mail si disegna in Brevo, qui si sceglie */}
      <div className="block sm:col-span-2 lg:col-span-2">
        <span className="mb-1 flex items-center justify-between text-xs font-medium text-slate-500">
          <span>Modello grafico (fatto in Brevo) *</span>
          <a
            href="https://app.brevo.com"
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1 text-blue-600 hover:underline"
          >
            Apri Brevo <ExternalLink className="h-3 w-3" />
          </a>
        </span>
        {modelli.length > 0 ? (
          <select
            value={modelloId}
            onChange={(e) =>
              setModelloId(e.target.value === "" ? "" : Number(e.target.value))
            }
            disabled={inviata}
            className="input"
          >
            <option value="">— scegli il modello —</option>
            {modelli.map((m) => (
              <option key={m.id} value={m.id}>
                {m.nome}
              </option>
            ))}
          </select>
        ) : (
          <p className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-500">
            {inviata && campagna?.modelloNome
              ? `Modello usato: ${campagna.modelloNome}`
              : brevo.collegato
                ? "Nessun modello attivo su Brevo: disegnane uno (Campagne → Modelli) e riapri questa pagina."
                : "I modelli compaiono quando Brevo è collegato."}
          </p>
        )}
      </div>

      {/* LA TIPOLOGIA: raggruppa l'elenco (si può dare anche a campagna
          già inviata, per riordinare lo storico: salva da sola). */}
      <label className="block">
        <span className="mb-1 block text-xs font-medium text-slate-500">
          Tipologia (raggruppa l&apos;elenco)
        </span>
        <input
          value={tipologia}
          onChange={(e) => setTipologia(e.target.value)}
          onBlur={() => {
            if (inviata && campagna)
              updateCampagna(campagna.id, {
                tipologia: tipologia.trim() || undefined,
              });
          }}
          list="tipologie-newsletter"
          placeholder="es. Mensile, Auguri, Promozioni"
          className="input"
        />
        <datalist id="tipologie-newsletter">
          {tipologieEsistenti.map((t) => (
            <option key={t} value={t} />
          ))}
        </datalist>
      </label>

      {/* ── I DESTINATARI ─────────────────────────────────────────────── */}
      <div className="rounded-lg border border-slate-200 bg-slate-50/70 p-2.5 sm:col-span-2 lg:col-span-3">
        <span className="block text-xs font-medium text-slate-600">
          Destinatari{" "}
          <span className="font-semibold text-slate-900">
            ({destinatari.length})
          </span>
        </span>
        {!inviata ? (
          <>
            <span className="mb-2 block text-[11px] text-slate-400">
              Riceve solo chi ha il consenso «Iscritto» e un&apos;email; le
              email doppie si contano una volta sola. La fotografia si scatta
              al salvataggio e all&apos;invio.
            </span>
            <div className="mb-2 flex flex-wrap items-center gap-x-4 gap-y-2 text-sm">
              <label className="inline-flex items-center gap-1.5">
                <input
                  type="checkbox"
                  checked={conContatti}
                  onChange={(e) => setConContatti(e.target.checked)}
                />
                Contatti (persone)
              </label>
              <label className="inline-flex items-center gap-1.5">
                <input
                  type="checkbox"
                  checked={conAziende}
                  onChange={(e) => setConAziende(e.target.checked)}
                />
                Caselle delle aziende
              </label>
              <label className="inline-flex items-center gap-1.5 text-slate-500">
                <input
                  type="checkbox"
                  checked={senzaAzienda}
                  onChange={(e) => setSenzaAzienda(e.target.checked)}
                  disabled={!conContatti}
                />
                anche i contatti senza azienda (es. iscritti dal sito)
              </label>
            </div>
            <div className="mb-2 flex flex-wrap items-center gap-2">
              {RELAZIONI.map((r) => (
                <button
                  key={r}
                  type="button"
                  onClick={() =>
                    setRelSel((prima) => {
                      const s = new Set(prima);
                      if (s.has(r)) s.delete(r);
                      else s.add(r);
                      return s;
                    })
                  }
                  className={cn(
                    "rounded-full border px-2.5 py-1 text-xs font-medium",
                    relSel.has(r)
                      ? "border-blue-600 bg-blue-600 text-white"
                      : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50",
                  )}
                >
                  {RELAZIONE_LABELS[r]}
                </button>
              ))}
              <select
                value={settore}
                onChange={(e) => setSettore(e.target.value)}
                className="input max-w-[14rem] py-1 text-xs"
              >
                <option value="">— tutti i settori —</option>
                {settoriDisponibili.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
              <select
                value={provincia}
                onChange={(e) => setProvincia(e.target.value)}
                className="input max-w-[10rem] py-1 text-xs"
              >
                <option value="">— tutte le province —</option>
                {provinceDisponibili.map((p) => (
                  <option key={p} value={p}>
                    {p}
                  </option>
                ))}
              </select>
              {/* L'AREA OPERATIVA (25/08/2026): solo i CONTATTI associati
                  a quest'area (Privacy, Siti Web…) — si assegnano dalla
                  scheda del contatto */}
              <select
                value={area}
                onChange={(e) => setArea(e.target.value)}
                className="input max-w-[14rem] py-1 text-xs"
              >
                <option value="">— tutte le aree operative —</option>
                {areeOperative.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.nome}
                  </option>
                ))}
              </select>
              <GestioneAree aree={areeOperative} />
            </div>
            {area && conAziende && (
              <p className="mt-1 text-[11px] text-amber-700">
                Le aree operative stanno sui CONTATTI: col filtro area attivo,
                le caselle aziendali senza contatto restano fuori.
              </p>
            )}
            <p className="mb-2 text-[11px] text-slate-400">
              {raccolta.senzaConsenso > 0 &&
                `${raccolta.senzaConsenso} schede con email restano fuori perché senza consenso «Iscritto». `}
              {raccolta.doppioni > 0 &&
                `${raccolta.doppioni} email doppie unite. `}
              {esclusi.size > 0 && (
                <>
                  {esclusi.size} esclusi a mano.{" "}
                  <button
                    type="button"
                    onClick={() => setEsclusi(new Set())}
                    className="text-blue-600 hover:underline"
                  >
                    Rimettili
                  </button>
                </>
              )}
            </p>
          </>
        ) : (
          <span className="mb-2 block text-[11px] text-slate-400">
            La fotografia scattata all&apos;invio: queste email hanno ricevuto
            la newsletter.
          </span>
        )}
        <div className="max-h-56 overflow-y-auto rounded-lg border border-slate-200 bg-white">
          {destinatari.length === 0 ? (
            <p className="px-3 py-6 text-center text-sm text-slate-400">
              Nessun destinatario coi filtri attuali: controlla i consensi
              nelle schede Contatti e Aziende.
            </p>
          ) : (
            <table className="w-full text-sm">
              <tbody>
                {destinatari.map((d) => (
                  <tr
                    key={d.email}
                    className="border-b border-slate-50 last:border-0"
                  >
                    <td className="px-2 py-1.5 font-medium text-slate-700">
                      {d.nome ?? d.email}
                    </td>
                    <td className="px-2 py-1.5 text-slate-500">{d.email}</td>
                    <td className="px-2 py-1.5">
                      <span
                        className={cn(
                          "rounded-full px-2 py-0.5 text-[10px] font-medium",
                          d.fonte === "azienda"
                            ? "bg-violet-50 text-violet-700"
                            : "bg-sky-50 text-sky-700",
                        )}
                      >
                        {d.fonte === "azienda" ? "Azienda" : "Contatto"}
                      </span>
                    </td>
                    {!inviata && (
                      <td className="w-8 px-2 py-1.5 text-right">
                        <button
                          type="button"
                          onClick={() =>
                            setEsclusi((prima) => new Set(prima).add(d.email))
                          }
                          aria-label={`Escludi ${d.email}`}
                          className="grid h-5 w-5 place-items-center rounded text-slate-300 hover:bg-red-50 hover:text-red-600"
                        >
                          <X className="h-3 w-3" />
                        </button>
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </div>

      {/* ── I RISULTATI (dopo l'invio) ────────────────────────────────── */}
      {inviata && (
        <div className="rounded-lg border border-slate-200 bg-slate-50/70 p-2.5 sm:col-span-2 lg:col-span-3">
          <div className="mb-2 flex items-center justify-between">
            <span className="text-xs font-medium text-slate-600">
              Risultati{" "}
              {ris?.aggiornatoAt && (
                <span className="font-normal text-slate-400">
                  · aggiornati {fmtDataOra(ris.aggiornatoAt)}
                </span>
              )}
            </span>
            <button
              type="button"
              onClick={aggiornaRisultati}
              disabled={lavora}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-sm font-medium text-slate-600 hover:bg-slate-50 disabled:opacity-50"
            >
              <RefreshCw className={cn("h-4 w-4", lavora && "animate-spin")} />
              Aggiorna risultati
            </button>
          </div>
          <div className="grid grid-cols-3 gap-2 sm:grid-cols-6">
            {(
              [
                ["Inviate", ris?.inviate],
                ["Consegnate", ris?.consegnate],
                ["Aperture", ris?.aperture],
                ["Click", ris?.click],
                ["Disiscritti", ris?.disiscrizioni],
                ["Bounce", ris?.bounce],
              ] as [string, number | undefined][]
            ).map(([etichetta, valore]) => (
              <div
                key={etichetta}
                className="rounded-lg border border-slate-200 bg-white px-2 py-1.5 text-center"
              >
                <div className="text-lg font-semibold tabular-nums text-slate-900">
                  {valore ?? "—"}
                </div>
                <div className="text-[10px] font-medium uppercase tracking-wide text-slate-400">
                  {etichetta}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* ── ESITI, ERRORI E PULSANTI ──────────────────────────────────── */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-2 sm:col-span-2 lg:col-span-3">
        <div className="min-w-0">
          {errore && <p className="text-sm font-medium text-red-600">{errore}</p>}
          {esito && !errore && (
            <p className="text-sm font-medium text-emerald-700">{esito}</p>
          )}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {!inviata && chiediConferma && (
            <>
              {/* LA CONFERMA IN PAGINA: niente finestrella del browser */}
              <span className="rounded-lg bg-amber-50 px-3 py-2 text-sm font-medium text-amber-800">
                Sto per spedire DAVVERO a {destinatari.length}{" "}
                {destinatari.length === 1 ? "destinatario" : "destinatari"}
                {modelloId !== "" &&
                  ` col modello «${modelli.find((m) => m.id === Number(modelloId))?.nome ?? modelloId}»`}
                . Confermi?
              </span>
              <button
                type="button"
                onClick={() => setChiediConferma(false)}
                className="rounded-lg border border-slate-200 px-4 py-2 text-sm font-medium text-slate-600 hover:bg-slate-50"
              >
                No, fermati
              </button>
              <button
                type="button"
                onClick={invia}
                disabled={lavora || !confermaPronta}
                className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700 disabled:opacity-50"
              >
                <Send className="h-4 w-4" />
                {lavora ? "Invio in corso…" : "Sì, invia adesso"}
              </button>
            </>
          )}
          {!inviata && !chiediConferma && (
            <>
              {/* La mail di prova: si guarda nella propria casella prima
                  di disturbare tutti */}
              <input
                value={emailProva}
                onChange={(e) => setEmailProva(e.target.value)}
                placeholder="email per la prova"
                className="input max-w-[13rem] py-1.5 text-sm"
              />
              <button
                type="button"
                onClick={prova}
                disabled={lavora || !brevo.collegato}
                title={
                  brevo.collegato
                    ? "Manda la mail solo a questa casella, per controllarla"
                    : "Serve il collegamento a Brevo"
                }
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-2 text-sm font-medium text-slate-600 hover:bg-slate-50 disabled:opacity-50"
              >
                <FlaskConical className="h-4 w-4" /> Mail di prova
              </button>
              <button
                type="button"
                onClick={onDone}
                className="rounded-lg border border-slate-200 px-4 py-2 text-sm font-medium text-slate-600 hover:bg-slate-50"
              >
                Annulla
              </button>
              <BottoneSalva onSalva={salva}>
                {campagna ? "Salva modifiche" : "Salva bozza"}
              </BottoneSalva>
              <button
                type="button"
                onClick={chiediInvio}
                disabled={lavora || !brevo.collegato}
                title={
                  brevo.collegato
                    ? "Prima chiede conferma qui in pagina, poi spedisce via Brevo"
                    : "Serve il collegamento a Brevo"
                }
                className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700 disabled:opacity-50"
              >
                <Send className="h-4 w-4" />
                {lavora ? "Invio in corso…" : "Invia adesso"}
              </button>
            </>
          )}
          {inviata && (
            <button
              type="button"
              onClick={onDone}
              className="rounded-lg border border-slate-200 px-4 py-2 text-sm font-medium text-slate-600 hover:bg-slate-50"
            >
              Chiudi
            </button>
          )}
        </div>
      </div>
    </form>
  );
}

// ── LA GESTIONE DELLE AREE OPERATIVE (25/08/2026) ───────────────────────
// I nomi delle aree non sono definitivi: da qui si rinominano (i contatti
// restano agganciati, il legame è per id) e si eliminano. La creazione
// sta anche nella scheda del contatto («+ nuova area»).
function GestioneAree({ aree }: { aree: AreaOperativa[] }) {
  const [aperta, setAperta] = useState(false);
  const [nuova, setNuova] = useState("");
  if (!aperta) {
    return (
      <button
        type="button"
        onClick={() => setAperta(true)}
        className="text-[11px] font-medium text-blue-700 hover:underline"
      >
        gestisci le aree
      </button>
    );
  }
  return (
    <div className="w-full rounded-lg border border-slate-200 bg-slate-50/60 p-2">
      <div className="mb-1 flex items-center justify-between">
        <span className="text-[11px] font-semibold text-slate-600">
          Aree operative — rinomina liberamente: i contatti restano agganciati
        </span>
        <button
          type="button"
          onClick={() => setAperta(false)}
          className="text-[11px] font-medium text-blue-700 hover:underline"
        >
          chiudi
        </button>
      </div>
      <div className="space-y-1">
        {aree.map((a) => (
          <div key={a.id} className="flex items-center gap-1">
            <input
              defaultValue={a.nome}
              onBlur={(e) => {
                if (e.target.value.trim() && e.target.value.trim() !== a.nome)
                  rinominaAreaOperativa(a.id, e.target.value);
              }}
              className="input max-w-[16rem] px-2 py-0.5 text-xs"
            />
            <button
              type="button"
              onClick={() => removeAreaOperativa(a.id)}
              title="Elimina l'area (i contatti perdono solo l'etichetta)"
              className="rounded p-0.5 text-slate-400 hover:bg-red-50 hover:text-red-600"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        ))}
        {aree.length === 0 && (
          <p className="text-[11px] text-slate-400">
            Nessuna area ancora: creane una qui sotto (o dalla scheda di un
            contatto).
          </p>
        )}
        <input
          value={nuova}
          onChange={(e) => setNuova(e.target.value)}
          onKeyDown={(e) => {
            if (e.key !== "Enter") return;
            e.preventDefault();
            addAreaOperativa(nuova);
            setNuova("");
          }}
          placeholder="+ nuova area (Invio) — es. Privacy, Siti Web…"
          className="input max-w-[16rem] px-2 py-0.5 text-xs"
        />
      </div>
    </div>
  );
}
