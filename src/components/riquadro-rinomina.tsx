"use client";

// ✏️ IL RIQUADRO DELLA RINOMINA (13/10/2026, richiesta dell'utente: «se
// qualcuno rinomina un'azienda nel CRM che ci avvisi subito che ci sono
// cose collegate e dia la soluzione da farsi in quel momento»).
// Compare quando si salva la scheda con un nome nuovo, PRIMA di cambiare
// qualsiasi cosa:
//  · cosa si aggiorna da solo (progetti, PED, persone, appuntamenti…);
//  · se il nome nuovo somiglia a un'altra azienda (forse è un doppione);
//  · la cartella SharePoint: resta collegata col suo codice. Si può
//    lasciarla col nome che ha, oppure rinominarla anche lei: in quel caso
//    il CRM aggiorna da solo i link salvati che puntano lì dentro.
import { useMemo, useState } from "react";
import Link from "next/link";
import { AlertTriangle, FolderOpen } from "lucide-react";
import { useContatti, type Contatto } from "@/lib/contatti-store";
import { aziendeSimili } from "@/lib/nomi-simili";
import { contaCollegati, etichetta } from "@/lib/rinomina-azienda";
import { riscriviLinkCartellaNeiPiani } from "@/lib/piani-store";
import { riscriviLinkCartellaNeiDocumenti } from "@/lib/documenti-store";

export function RiquadroRinomina({
  azienda,
  nuovo,
  onConferma,
  onAnnulla,
}: {
  azienda: Contatto;
  nuovo: string;
  onConferma: (scelte: { rinominaCartella: boolean; simili: string[] }) => void;
  onAnnulla: () => void;
}) {
  const tutte = useContatti();
  const vecchio = (azienda.azienda || azienda.nome || "").trim();
  const [rinominaCartella, setRinominaCartella] = useState(false);

  const conteggi = useMemo(
    () => contaCollegati(azienda.id, nuovo, vecchio),
    [azienda.id, nuovo, vecchio],
  );
  const simili = useMemo(
    () =>
      aziendeSimili(
        { nome: nuovo },
        tutte.filter((a) => a.id !== azienda.id),
      ),
    [tutte, nuovo, azienda.id],
  );
  // i link salvati che stanno dentro la cartella (si contano soltanto)
  const linkNellaCartella = useMemo(() => {
    const url = azienda.cartellaSpUrl;
    if (!url) return 0;
    return (
      riscriviLinkCartellaNeiPiani(url, url + "-", true) +
      riscriviLinkCartellaNeiDocumenti(url, url + "-", true)
    );
  }, [azienda.cartellaSpUrl]);
  const cartellaUguale =
    (azienda.cartellaSpNome ?? "").trim().toLowerCase() ===
    nuovo.trim().toLowerCase();

  return (
    <div className="space-y-3 rounded-xl border-2 border-amber-300 bg-amber-50 p-3 text-sm text-slate-800 sm:col-span-2 lg:col-span-3">
      <p className="font-semibold text-amber-900">
        Stai rinominando «{vecchio}» in «{nuovo}»
      </p>

      <div>
        <p className="text-xs font-medium text-slate-600">
          Si aggiorna da solo, senza perdere niente:
        </p>
        {conteggi.length > 0 ? (
          <ul className="mt-1 flex flex-wrap gap-1.5">
            {conteggi.map((c) => (
              <li
                key={c.tanti}
                className="rounded-full bg-white px-2 py-0.5 text-xs text-slate-700 ring-1 ring-amber-200"
              >
                <strong>{c.n}</strong> {etichetta(c)}
              </li>
            ))}
          </ul>
        ) : (
          <p className="mt-1 text-xs text-slate-500">
            nessun altro dato porta questo nome: cambia solo la scheda.
          </p>
        )}
      </div>

      {simili.length > 0 && (
        <div className="rounded-lg border border-amber-400 bg-white p-2 text-xs">
          <p className="flex items-center gap-1.5 font-semibold text-amber-900">
            <AlertTriangle className="h-3.5 w-3.5" /> Il nome nuovo somiglia a
            un&apos;altra azienda: forse è un doppione
          </p>
          <ul className="mt-1 space-y-0.5">
            {simili.map((s) => (
              <li key={s.azienda.id}>
                <Link
                  href={`/vendita/${s.azienda.id}`}
                  className="font-medium text-blue-700 hover:underline"
                >
                  {s.azienda.azienda || s.azienda.nome}
                </Link>{" "}
                <span className="text-slate-500">({s.perche})</span>
              </li>
            ))}
          </ul>
          <p className="mt-1 text-slate-500">
            Se è la stessa azienda, annulla e segnalalo alla Proprietà: le
            unirà senza perdere niente.
          </p>
        </div>
      )}

      <div className="rounded-lg bg-white p-2 text-xs ring-1 ring-amber-200">
        <p className="flex items-center gap-1.5 font-medium text-slate-700">
          <FolderOpen className="h-3.5 w-3.5 text-slate-400" /> Cartella
          SharePoint
        </p>
        {azienda.cartellaSpId ? (
          cartellaUguale ? (
            <p className="mt-1 text-slate-600">
              «{azienda.cartellaSpNome}»: ha già questo nome, resta collegata.
            </p>
          ) : (
            <div className="mt-1 space-y-1">
              <label className="flex items-start gap-1.5">
                <input
                  type="radio"
                  name="cartella-rinomina"
                  checked={!rinominaCartella}
                  onChange={() => setRinominaCartella(false)}
                  className="mt-0.5"
                />
                <span>
                  <strong>Lascia «{azienda.cartellaSpNome}» com&apos;è</strong>{" "}
                  — resta collegata, il CRM la ritrova lo stesso. Non si perde
                  niente.
                </span>
              </label>
              <label className="flex items-start gap-1.5">
                <input
                  type="radio"
                  name="cartella-rinomina"
                  checked={rinominaCartella}
                  onChange={() => setRinominaCartella(true)}
                  className="mt-0.5"
                />
                <span>
                  <strong>Rinominala anche su SharePoint in «{nuovo}»</strong>
                  {linkNellaCartella > 0
                    ? ` — il CRM aggiorna da solo i ${linkNellaCartella} link salvati che puntano lì dentro (grafiche dei PED, documenti).`
                    : " — nel CRM non ci sono link salvati che puntano lì dentro."}{" "}
                  <span className="text-amber-800">
                    Chi ha la cartella nei preferiti o sincronizzata sul PC
                    dovrà riaprirla.
                  </span>
                </span>
              </label>
            </div>
          )
        ) : (
          <p className="mt-1 text-slate-500">
            Nessuna cartella collegata: non c&apos;è niente da fare.
          </p>
        )}
      </div>

      <div className="flex flex-wrap justify-end gap-2">
        <button
          type="button"
          onClick={onAnnulla}
          className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-sm font-medium text-slate-600 hover:bg-slate-50"
        >
          Annulla
        </button>
        <button
          type="button"
          onClick={() =>
            onConferma({
              rinominaCartella: rinominaCartella && !cartellaUguale,
              simili: simili.map((s) => s.azienda.azienda || s.azienda.nome),
            })
          }
          className="rounded-lg bg-amber-600 px-3 py-1.5 text-sm font-medium text-white hover:bg-amber-700"
        >
          Conferma la rinomina
        </button>
      </div>
    </div>
  );
}
