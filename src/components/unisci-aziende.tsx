"use client";

// 🔗 DOPPIONE? — in fondo alla scheda azienda (13/10/2026, fase 3).
//  · la PROPRIETÀ unisce: sceglie l'altra azienda e quale resta, vede i
//    campi diversi affiancati e sceglie quale tenere, sceglie la cartella
//    SharePoint, vede cosa passerà, conferma. La doppia resta archiviata.
//  · gli ALTRI segnalano: «questa e quella sono la stessa azienda» → avviso
//    alla Proprietà, che decide.
import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { Link2 } from "lucide-react";
import { useRole } from "@/components/role-context";
import { ComboRicerca } from "@/components/combo-ricerca";
import { useContatti, type Contatto } from "@/lib/contatti-store";
import { aziendeSimili } from "@/lib/nomi-simili";
import { avvisaCollegamenti } from "@/lib/avvisi-collegamenti";
import { useChiSei } from "@/lib/team-store";
import { ETICHETTA_TIPO } from "@/components/tipo-relazione";
import {
  confronta,
  contaDaSpostare,
  nomeDi,
  unisciAziende,
  type EsitoUnione,
} from "@/lib/unisci-aziende";

const mostra = (campo: string, v: unknown, tutte: Contatto[]) => {
  if (v == null || v === "") return "—";
  if (campo === "relazione") return ETICHETTA_TIPO[v as keyof typeof ETICHETTA_TIPO] ?? String(v);
  if (campo === "membroDiId") return nomeDi(tutte.find((a) => a.id === v)) || "?";
  return String(v);
};

export function DoppioneAzienda({ azienda }: { azienda: Contatto }) {
  const { role } = useRole();
  const [aperto, setAperto] = useState(false);
  const proprieta = role === "admin";
  return (
    <div className="rounded-lg border border-slate-200 p-2.5 text-xs">
      <div className="flex flex-wrap items-center gap-2">
        <span className="flex items-center gap-1 font-medium text-slate-600">
          <Link2 className="h-3.5 w-3.5 text-slate-400" /> È un doppione?
        </span>
        {!aperto && (
          <button
            type="button"
            onClick={() => setAperto(true)}
            className="font-medium text-blue-700 hover:underline"
          >
            {proprieta ? "Unisci con un'altra azienda…" : "Segnala doppione…"}
          </button>
        )}
      </div>
      {aperto &&
        (proprieta ? (
          <Unione azienda={azienda} onChiudi={() => setAperto(false)} />
        ) : (
          <Segnala azienda={azienda} onChiudi={() => setAperto(false)} />
        ))}
    </div>
  );
}

/** La scelta dell'altra azienda, con le simili in cima. */
function useAltre(azienda: Contatto) {
  const tutte = useContatti();
  return useMemo(() => {
    const altre = tutte.filter((a) => a.id !== azienda.id);
    const simili = aziendeSimili(
      {
        nome: nomeDi(azienda),
        partitaIva: azienda.partitaIva,
        email: azienda.email,
        telefono: azienda.telefono,
      },
      altre,
      5,
    ).map((s) => s.azienda.id);
    const opzioni = [
      ...simili.map((id) => altre.find((a) => a.id === id)!),
      ...altre
        .filter((a) => !simili.includes(a.id))
        .sort((a, b) => nomeDi(a).localeCompare(nomeDi(b), "it")),
    ].map((a) => ({
      id: a.id,
      label: `${simili.includes(a.id) ? "⚠️ " : ""}${nomeDi(a)}`,
    }));
    return { tutte, opzioni };
  }, [tutte, azienda]);
}

function Segnala({ azienda, onChiudi }: { azienda: Contatto; onChiudi: () => void }) {
  const { tutte, opzioni } = useAltre(azienda);
  const chiSei = useChiSei();
  const [altraId, setAltraId] = useState("");
  const [fatto, setFatto] = useState(false);
  const altra = tutte.find((a) => a.id === altraId);
  if (fatto)
    return (
      <p className="mt-1.5 text-emerald-700">
        ✓ Segnalato alla Proprietà: deciderà lei se unirle.
      </p>
    );
  return (
    <div className="mt-1.5 flex flex-wrap items-center gap-2">
      <span>È la stessa azienda di</span>
      <div className="min-w-[14rem] flex-1">
        <ComboRicerca
          ariaLabel="Azienda doppia"
          valore={altraId}
          opzioni={opzioni}
          onChange={setAltraId}
          etichettaVuoto="— scegli —"
          placeholder="Scrivi per cercare…"
        />
      </div>
      <button
        type="button"
        disabled={!altra}
        onClick={() => {
          if (!altra) return;
          const [x, y] = [azienda.id, altra.id].sort();
          avvisaCollegamenti({
            chiave: `doppione:${x}:${y}`,
            testo: `${chiSei?.nome ?? "Qualcuno"} segnala un doppione: «${nomeDi(azienda)}» e «${nomeDi(altra)}» sembrano la stessa azienda. Dalla scheda: «Unisci con un'altra azienda».`,
            href: `/vendita/${azienda.id}`,
          });
          setFatto(true);
        }}
        className="rounded bg-slate-900 px-2 py-1 font-medium text-white disabled:opacity-40"
      >
        Segnala alla Proprietà
      </button>
      <button type="button" onClick={onChiudi} className="text-slate-500 hover:underline">
        annulla
      </button>
    </div>
  );
}

function Unione({ azienda, onChiudi }: { azienda: Contatto; onChiudi: () => void }) {
  const router = useRouter();
  const { tutte, opzioni } = useAltre(azienda);
  const [altraId, setAltraId] = useState("");
  const [restaQuesta, setRestaQuesta] = useState(true);
  // per i campi in conflitto: true = il valore dell'azienda che VA
  const [prendiDaVa, setPrendiDaVa] = useState<Record<string, boolean>>({});
  const [cartellaDi, setCartellaDi] = useState<"resta" | "va">("resta");
  const [lavora, setLavora] = useState(false);
  const [esito, setEsito] = useState<{ e: EsitoUnione; inId: string; nome: string } | null>(null);

  const altra = tutte.find((a) => a.id === altraId);
  const resta = altra ? (restaQuesta ? azienda : altra) : undefined;
  const va = altra ? (restaQuesta ? altra : azienda) : undefined;
  const confronto = useMemo(
    () => (resta && va ? confronta(resta, va) : null),
    [resta, va],
  );
  const passano = useMemo(
    () => (resta && va ? contaDaSpostare(va.id, resta.id) : []),
    [resta, va],
  );
  const dueCartelle =
    !!resta?.cartellaSpId && !!va?.cartellaSpId && resta.cartellaSpId !== va.cartellaSpId;

  const unisci = async () => {
    if (!resta || !va || !confronto || lavora) return;
    setLavora(true);
    const scelte: Partial<Contatto> = { ...confronto.riempi };
    for (const c of confronto.conflitti)
      if (prendiDaVa[c.campo]) (scelte as Record<string, unknown>)[c.campo] = c.va;
    const sorgente = dueCartelle ? (cartellaDi === "va" ? va : resta) : resta.cartellaSpId ? resta : va;
    const cartella = sorgente.cartellaSpId
      ? { id: sorgente.cartellaSpId, nome: sorgente.cartellaSpNome ?? "", url: sorgente.cartellaSpUrl }
      : null;
    const e = await unisciAziende({ daId: va.id, inId: resta.id, scelte, cartella });
    setEsito({ e, inId: resta.id, nome: nomeDi({ ...resta, ...scelte }) });
    setLavora(false);
  };

  if (esito)
    return (
      <div className="mt-2 space-y-1.5 rounded-lg bg-emerald-50 p-2 text-emerald-900">
        <p className="font-semibold">✓ Unione fatta: tutto è in «{esito.nome}».</p>
        {esito.e.spostati.length > 0 && (
          <p>
            Passati:{" "}
            {esito.e.spostati.map((c) => `${c.n} ${c.n === 1 ? c.uno : c.tanti}`).join(", ")}.
          </p>
        )}
        {esito.e.cartellaDaSvuotare && (
          <p className="text-amber-800">
            📂 Su SharePoint la cartella «{esito.e.cartellaDaSvuotare.nome}» va
            svuotata a mano (spostate i file nella cartella collegata) e poi
            cancellata.
            {esito.e.cartellaDaSvuotare.url && (
              <>
                {" "}
                <a
                  href={esito.e.cartellaDaSvuotare.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="font-medium underline"
                >
                  Aprila
                </a>
              </>
            )}
          </p>
        )}
        {esito.e.password === "bloccata" && (
          <p className="text-amber-800">
            🔒 Le password passeranno da sole alla prossima apertura della
            cassaforte.
          </p>
        )}
        {esito.e.resti.length > 0 ? (
          <p className="text-red-700">
            ⚠️ Il codice dell&apos;azienda vecchia è rimasto in: {esito.e.resti.join(", ")}. È
            arrivato l&apos;avviso alla Proprietà.
          </p>
        ) : (
          <p>✓ Controllato: nel CRM non resta niente che punti all&apos;azienda vecchia.</p>
        )}
        {esito.inId !== azienda.id && (
          <button
            type="button"
            onClick={() => router.push(`/vendita/${esito.inId}`)}
            className="rounded bg-emerald-700 px-2 py-1 font-medium text-white"
          >
            Vai a «{esito.nome}»
          </button>
        )}
      </div>
    );

  return (
    <div className="mt-2 space-y-2.5">
      <div className="flex flex-wrap items-center gap-2">
        <span>Unisci con</span>
        <div className="min-w-[14rem] flex-1">
          <ComboRicerca
            ariaLabel="Azienda da unire"
            valore={altraId}
            opzioni={opzioni}
            onChange={(id) => {
              setAltraId(id);
              setPrendiDaVa({});
            }}
            etichettaVuoto="— scegli (⚠️ = simili) —"
            placeholder="Scrivi per cercare…"
          />
        </div>
        <button type="button" onClick={onChiudi} className="text-slate-500 hover:underline">
          annulla
        </button>
      </div>

      {altra && resta && va && confronto && (
        <>
          <div className="space-y-1">
            <p className="font-medium text-slate-700">Quale resta?</p>
            {[true, false].map((q) => (
              <label key={String(q)} className="flex items-center gap-1.5">
                <input
                  type="radio"
                  name="resta"
                  checked={restaQuesta === q}
                  onChange={() => {
                    setRestaQuesta(q);
                    setPrendiDaVa({});
                  }}
                />
                <span>
                  Resta <strong>{nomeDi(q ? azienda : altra)}</strong>, si archivia{" "}
                  {nomeDi(q ? altra : azienda)}
                </span>
              </label>
            ))}
          </div>

          {confronto.conflitti.length > 0 && (
            <div className="overflow-x-auto">
              <p className="mb-1 font-medium text-slate-700">
                Dati diversi: scegli quale tenere
              </p>
              <table className="w-full min-w-[28rem] text-left">
                <thead className="text-[10px] uppercase text-slate-400">
                  <tr>
                    <th className="py-1 pr-2">Campo</th>
                    <th className="py-1 pr-2">{nomeDi(resta)} (resta)</th>
                    <th className="py-1">{nomeDi(va)}</th>
                  </tr>
                </thead>
                <tbody>
                  {confronto.conflitti.map((c) => (
                    <tr key={c.campo} className="border-t border-slate-100">
                      <td className="py-1 pr-2 text-slate-500">{c.etichetta}</td>
                      {[false, true].map((daVa) => (
                        <td key={String(daVa)} className="py-1 pr-2">
                          <label className="flex items-start gap-1">
                            <input
                              type="radio"
                              name={`c-${c.campo}`}
                              checked={!!prendiDaVa[c.campo] === daVa}
                              onChange={() =>
                                setPrendiDaVa((p) => ({ ...p, [c.campo]: daVa }))
                              }
                              className="mt-0.5"
                            />
                            <span className="break-words">
                              {mostra(c.campo, daVa ? c.va : c.resta, tutte)}
                            </span>
                          </label>
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          {Object.keys(confronto.riempi).length > 0 && (
            <p className="text-slate-500">
              I campi vuoti di «{nomeDi(resta)}» si riempiono da «{nomeDi(va)}».
            </p>
          )}

          {dueCartelle && (
            <div className="space-y-1">
              <p className="font-medium text-slate-700">
                Hanno due cartelle SharePoint: quale resta collegata?
              </p>
              {(["resta", "va"] as const).map((k) => {
                const a = k === "resta" ? resta : va;
                return (
                  <label key={k} className="flex items-center gap-1.5">
                    <input
                      type="radio"
                      name="cartella-unione"
                      checked={cartellaDi === k}
                      onChange={() => setCartellaDi(k)}
                    />
                    <span>«{a.cartellaSpNome}»</span>
                  </label>
                );
              })}
              <p className="text-amber-800">
                I file dell&apos;altra cartella non si toccano: dopo l&apos;unione vanno
                spostati a mano.
              </p>
            </div>
          )}

          <p className="text-slate-600">
            {passano.length > 0
              ? `Passano a «${nomeDi(resta)}»: ${passano.map((c) => `${c.n} ${c.n === 1 ? c.uno : c.tanti}`).join(", ")}.`
              : `A «${nomeDi(va)}» non è legato niente: si archivia e basta.`}{" "}
            «{nomeDi(va)}» resta archiviata (non si cancella).
          </p>

          <div className="flex justify-end">
            <button
              type="button"
              disabled={lavora}
              onClick={unisci}
              className="rounded-lg bg-red-600 px-3 py-1.5 text-sm font-medium text-white hover:bg-red-700 disabled:opacity-50"
            >
              {lavora ? "Unisco…" : `Unisci «${nomeDi(va)}» in «${nomeDi(resta)}»`}
            </button>
          </div>
        </>
      )}
    </div>
  );
}
