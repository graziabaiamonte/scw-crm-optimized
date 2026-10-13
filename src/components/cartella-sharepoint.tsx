"use client";

// 📁 LA CARTELLA SHAREPOINT DELL'AZIENDA (13/10/2026) — la riga nella
// scheda: quale cartella di «Progetti Attivi» è sua, il link per aprirla
// e «Cambia» per sceglierne un'altra. È il collegamento che tiene insieme
// azienda e cartella anche quando uno dei due cambia nome.
//  · aprendo la scheda il CRM la ricontrolla: se su SharePoint è stata
//    rinominata se ne accorge e aggiorna il nome qui; se non è collegata
//    la cerca col nome e, trovata, la collega da sé;
//  · se trova solo cartelle SIMILI le propone: si conferma con un click.
// Il collegamento si salva subito (è una scelta, non un campo da
// compilare: non aspetta «Salva modifiche»).
import { useEffect, useState } from "react";
import { ExternalLink, FolderOpen } from "lucide-react";
import { ComboRicerca } from "@/components/combo-ricerca";
import { collegaCartellaSp, type Contatto } from "@/lib/contatti-store";
import { avvisaCollegamenti } from "@/lib/avvisi-collegamenti";
import { riscriviLinkCartellaNeiPiani } from "@/lib/piani-store";
import { riscriviLinkCartellaNeiDocumenti } from "@/lib/documenti-store";

type Cartella = { id: string; nome: string; url?: string };

export function CartellaSharePoint({ azienda }: { azienda: Contatto }) {
  const nome = (azienda.azienda || azienda.nome || "").trim();
  const [stato, setStato] = useState<"controllo" | "fatto" | "errore">(
    "controllo",
  );
  const [errore, setErrore] = useState("");
  const [simili, setSimili] = useState<Cartella[]>([]);
  const [persa, setPersa] = useState(false);
  const [cambia, setCambia] = useState(false);
  const [tutte, setTutte] = useState<Cartella[] | null>(null);

  // ricontrollo all'apertura (una chiamata per scheda aperta)
  useEffect(() => {
    let vivo = true;
    (async () => {
      try {
        const r = await fetch("/api/archivio/cartella", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({
            azione: "cerca",
            nome,
            cartellaId: azienda.cartellaSpId,
          }),
        });
        const j = await r.json();
        if (!vivo) return;
        if (!j.ok) {
          setErrore(j.errore ?? "SharePoint non risponde.");
          setStato("errore");
          return;
        }
        const trovata = j.cartella as Cartella | undefined;
        if (trovata) {
          // rinominata su SharePoint? il codice è lo stesso, cambia il nome
          if (
            azienda.cartellaSpId === trovata.id &&
            azienda.cartellaSpNome &&
            azienda.cartellaSpNome !== trovata.nome
          ) {
            // i link salvati che puntavano dentro: al nuovo indirizzo
            const link =
              azienda.cartellaSpUrl && trovata.url && azienda.cartellaSpUrl !== trovata.url
                ? riscriviLinkCartellaNeiPiani(azienda.cartellaSpUrl, trovata.url) +
                  riscriviLinkCartellaNeiDocumenti(azienda.cartellaSpUrl, trovata.url)
                : 0;
            avvisaCollegamenti({
              chiave: `cartella-rinominata:${trovata.id}:${trovata.nome}`,
              testo: `La cartella SharePoint di «${nome}» è stata rinominata da «${azienda.cartellaSpNome}» a «${trovata.nome}»: resta collegata, il CRM la ritrova lo stesso${link > 0 ? ` (aggiornati ${link} link salvati)` : ""}.`,
              href: `/vendita/${azienda.id}`,
            });
          }
          // la collegata non c'è più, ma col nome ne esiste una: si avvisa
          if (azienda.cartellaSpId && azienda.cartellaSpId !== trovata.id) {
            avvisaCollegamenti({
              chiave: `cartella-cambiata:${azienda.id}:${trovata.id}`,
              testo: `La cartella SharePoint collegata a «${nome}» («${azienda.cartellaSpNome ?? "?"}») non c'è più: ora è collegata «${trovata.nome}», trovata col nome. Controllate che sia quella giusta.`,
              href: `/vendita/${azienda.id}`,
            });
          }
          collegaCartellaSp(azienda.id, trovata);
          setSimili([]);
          setPersa(false);
        } else {
          setSimili((j.simili as Cartella[]) ?? []);
          setPersa(!!azienda.cartellaSpId);
        }
        setStato("fatto");
      } catch {
        if (vivo) {
          setErrore("SharePoint non risponde.");
          setStato("errore");
        }
      }
    })();
    return () => {
      vivo = false;
    };
    // si ricontrolla quando cambia l'azienda aperta, non a ogni battitura
    // eslint-disable-next-line react-hooks/exhaustive-deps -- nome/cartella letti all'apertura
  }, [azienda.id]);

  const apriElenco = async () => {
    setCambia(true);
    if (tutte) return;
    try {
      const r = await fetch("/api/archivio/cartella", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ azione: "elenco" }),
      });
      const j = await r.json();
      setTutte(j.ok ? (j.cartelle as Cartella[]) : []);
    } catch {
      setTutte([]);
    }
  };

  const collega = (c: Cartella) => {
    collegaCartellaSp(azienda.id, c);
    setSimili([]);
    setPersa(false);
    setCambia(false);
  };

  const collegata = azienda.cartellaSpId && !persa;

  return (
    <div className="rounded-lg border border-slate-200 bg-slate-50/70 p-2.5 text-xs sm:col-span-2 lg:col-span-3">
      <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
        <span className="flex items-center gap-1 font-medium text-slate-600">
          <FolderOpen className="h-3.5 w-3.5 text-slate-400" /> Cartella SharePoint
        </span>
        {collegata ? (
          <>
            <strong className="text-slate-800">{azienda.cartellaSpNome}</strong>
            {azienda.cartellaSpUrl && (
              <a
                href={azienda.cartellaSpUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-0.5 font-medium text-blue-700 hover:underline"
              >
                <ExternalLink className="h-3 w-3" /> apri
              </a>
            )}
          </>
        ) : stato === "controllo" ? (
          <span className="text-slate-400">la cerco…</span>
        ) : (
          <span className="text-amber-700">
            {persa
              ? `la cartella collegata («${azienda.cartellaSpNome}») non c'è più`
              : "non collegata"}
          </span>
        )}
        {!cambia && (
          <button
            type="button"
            onClick={apriElenco}
            className="font-medium text-slate-500 hover:text-slate-800 hover:underline"
          >
            {collegata ? "cambia" : "scegli dall'elenco"}
          </button>
        )}
      </div>

      {stato === "errore" && (
        <p className="mt-1 text-[11px] text-slate-400">⚠️ {errore}</p>
      )}

      {!collegata && stato === "fatto" && simili.length > 0 && (
        <div className="mt-1.5 flex flex-wrap items-center gap-1.5 text-amber-800">
          <span>Forse è:</span>
          {simili.map((c) => (
            <button
              key={c.id}
              type="button"
              onClick={() => collega(c)}
              className="rounded bg-amber-600 px-1.5 py-0.5 text-[11px] font-medium text-white hover:bg-amber-700"
            >
              «{c.nome}» — collega
            </button>
          ))}
        </div>
      )}
      {!collegata && stato === "fatto" && simili.length === 0 && !cambia && (
        <p className="mt-1 text-[11px] text-slate-400">
          Nessuna cartella con questo nome: nasce da sola al primo preventivo
          accettato, oppure sceglila dall&apos;elenco.
        </p>
      )}

      {cambia && (
        <div className="mt-1.5 flex flex-wrap items-center gap-2">
          {tutte === null ? (
            <span className="text-slate-400">carico l&apos;elenco…</span>
          ) : (
            <div className="min-w-[14rem] flex-1">
              <ComboRicerca
                ariaLabel="Cartella SharePoint"
                valore={azienda.cartellaSpId ?? ""}
                opzioni={tutte.map((c) => ({ id: c.id, label: c.nome }))}
                onChange={(id) => {
                  const c = tutte.find((x) => x.id === id);
                  if (c) collega(c);
                }}
                etichettaVuoto="— scegli la cartella —"
                placeholder="Scrivi per cercare…"
              />
            </div>
          )}
          <button
            type="button"
            onClick={() => setCambia(false)}
            className="font-medium text-slate-500 hover:underline"
          >
            annulla
          </button>
        </div>
      )}
    </div>
  );
}
