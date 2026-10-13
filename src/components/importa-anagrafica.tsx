"use client";

// Pannello di import in blocco: carica un file (CSV/Excel) o incolla una
// tabella → mappa le colonne → anteprima → importa nella zona scelta.
import { useMemo, useRef, useState } from "react";
import { Upload, ClipboardPaste, Check, X, FileSpreadsheet } from "lucide-react";
import { cn } from "@/lib/utils";
import { useRole } from "@/components/role-context";
import {
  addContatto,
  useContatti,
  zoneVisibili,
  RELAZIONE_SINGOLARE,
  RELAZIONE_LABELS,
  type Relazione,
} from "@/lib/contatti-store";
import {
  parseDelimited,
  readXlsx,
  readPdf,
  guessMapping,
  CAMPI_IMPORT,
  type CampoImport,
} from "@/lib/import-utils";
import { aziendeSimili, type AziendaSimile } from "@/lib/aziende-simili";

type Mapping = Partial<Record<CampoImport, number>>;

export function ImportaAnagrafica({
  zonaIniziale,
  onDone,
}: {
  zonaIniziale: Relazione;
  onDone: (importati: number) => void;
}) {
  const { role } = useRole();
  const zone = zoneVisibili(role);
  const fileRef = useRef<HTMLInputElement>(null);

  const [rows, setRows] = useState<string[][]>([]);
  const [primaRigaHeader, setPrimaRigaHeader] = useState(true);
  const [mapping, setMapping] = useState<Mapping>({});
  const [zona, setZona] = useState<Relazione>(zonaIniziale);
  const [paste, setPaste] = useState("");
  const [errore, setErrore] = useState("");
  const [avvisoPdf, setAvvisoPdf] = useState(false);
  const [caricando, setCaricando] = useState(false);
  const [fatto, setFatto] = useState(0);
  // ESISTE GIÀ? (13/10/2026, il caso Canobbio): le righe che somigliano a
  // un'azienda già nel CRM di base NON si importano
  const tutte = useContatti();
  const [ancheSimili, setAncheSimili] = useState(false);

  const headers = useMemo(() => {
    if (rows.length === 0) return [];
    return primaRigaHeader
      ? rows[0].map((h, i) => h || `Colonna ${i + 1}`)
      : rows[0].map((_, i) => `Colonna ${i + 1}`);
  }, [rows, primaRigaHeader]);

  const dataRows = useMemo(
    () => (primaRigaHeader ? rows.slice(1) : rows),
    [rows, primaRigaHeader],
  );

  const caricaMatrice = (m: string[][]) => {
    setErrore("");
    if (m.length === 0) {
      setErrore("Nessun dato riconosciuto nel file/testo.");
      setRows([]);
      return;
    }
    setRows(m);
    const g = guessMapping(m[0]);
    // Se non riconosce nessuna intestazione (es. PDF / elenco senza header),
    // di default collega la prima colonna ad Azienda: così un elenco di
    // nominativi è già importabile.
    if (Object.keys(g).length === 0) g.azienda = 0;
    setMapping(g);
    setFatto(0);
  };

  const onFile = async (file: File) => {
    const nome = file.name.toLowerCase();
    setCaricando(true);
    setAvvisoPdf(false);
    try {
      if (nome.endsWith(".xlsx") || nome.endsWith(".xls")) {
        caricaMatrice(await readXlsx(file));
      } else if (nome.endsWith(".pdf")) {
        const m = await readPdf(file);
        // Gli elenchi PDF di solito non hanno intestazione.
        setPrimaRigaHeader(false);
        setAvvisoPdf(true);
        caricaMatrice(m);
      } else {
        caricaMatrice(parseDelimited(await file.text()));
      }
    } catch {
      setErrore(
        nome.endsWith(".pdf")
          ? "Non sono riuscito a leggere il PDF. Prova a copiarne il testo e incollarlo qui sotto."
          : "Non sono riuscito a leggere il file. Prova con CSV o incolla.",
      );
    } finally {
      setCaricando(false);
    }
  };

  const usaIncolla = () => caricaMatrice(parseDelimited(paste));

  const valore = (r: string[], campo: CampoImport): string => {
    const idx = mapping[campo];
    if (idx == null) return "";
    return (r[idx] ?? "").trim();
  };

  const rigaValida = (r: string[]) =>
    valore(r, "azienda") !== "" || valore(r, "nome") !== "";

  const validi = dataRows.filter(rigaValida);
  const scartati = dataRows.length - validi.length;
  // per ogni riga valida, l'azienda del CRM a cui somiglia di più (se c'è)
  const simili = useMemo(
    () =>
      new Map<string[], AziendaSimile>(
        dataRows.filter(rigaValida).flatMap((r) => {
          const s = aziendeSimili(
            {
              nome: valore(r, "azienda") || valore(r, "nome"),
              telefono: valore(r, "telefono") || undefined,
              email: valore(r, "email") || undefined,
            },
            tutte,
            1,
          )[0];
          return s ? [[r, s] as const] : [];
        }),
      ),
    // eslint-disable-next-line react-hooks/exhaustive-deps -- valore/rigaValida leggono solo mapping
    [dataRows, mapping, tutte],
  );
  const daImportare = ancheSimili ? validi : validi.filter((r) => !simili.has(r));
  const mappaturaVuota = Object.keys(mapping).length === 0;

  const importa = () => {
    let n = 0;
    daImportare.forEach((r) => {
      addContatto({
        tipo: zona === "contatto" ? "lead" : "da_fare",
        relazione: zona,
        nome: valore(r, "nome"),
        azienda: valore(r, "azienda") || undefined,
        telefono: valore(r, "telefono") || undefined,
        email: valore(r, "email") || undefined,
        settore: valore(r, "settore") || undefined,
        indirizzo: valore(r, "indirizzo") || undefined,
        note: valore(r, "note") || undefined,
        fonte: "import",
        stage: zona === "contatto" ? "nuovo" : undefined,
        clienteDal: zona === "cliente" ? new Date().toISOString() : undefined,
      });
      n++;
    });
    setFatto(n);
    onDone(n);
  };

  return (
    <div className="space-y-4 rounded-xl border border-slate-200 bg-white p-4">
      <div className="flex items-center justify-between">
        <h2 className="flex items-center gap-1.5 text-sm font-semibold text-slate-800">
          <FileSpreadsheet className="h-4 w-4" /> Importa anagrafiche
        </h2>
        <button
          type="button"
          onClick={() => onDone(0)}
          className="grid h-8 w-8 place-items-center rounded-lg text-slate-400 hover:bg-slate-100"
          aria-label="Chiudi"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      {fatto > 0 ? (
        <div className="flex items-center gap-2 rounded-lg bg-emerald-50 px-3 py-3 text-sm text-emerald-700">
          <Check className="h-4 w-4" /> Importate <strong>{fatto}</strong>{" "}
          anagrafiche in <strong>{RELAZIONE_LABELS[zona]}</strong>.
        </div>
      ) : (
        <>
          {/* Sorgente: file o incolla */}
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <input
                ref={fileRef}
                type="file"
                accept=".csv,.tsv,.txt,.xlsx,.xls,.pdf"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) onFile(f);
                }}
                className="hidden"
              />
              <button
                type="button"
                onClick={() => fileRef.current?.click()}
                disabled={caricando}
                className="flex w-full items-center justify-center gap-2 rounded-lg border border-dashed border-slate-300 px-3 py-4 text-sm font-medium text-slate-600 hover:bg-slate-50 disabled:opacity-50"
              >
                <Upload className="h-4 w-4" />
                {caricando ? "Leggo il file…" : "Carica CSV / Excel / PDF"}
              </button>
            </div>
            <div className="space-y-2">
              <textarea
                value={paste}
                onChange={(e) => setPaste(e.target.value)}
                rows={3}
                placeholder="…oppure incolla qui una tabella (da Excel, Google Sheets, PDF)"
                className="input resize-none text-xs"
              />
              <button
                type="button"
                onClick={usaIncolla}
                disabled={!paste.trim()}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-1.5 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-40"
              >
                <ClipboardPaste className="h-4 w-4" /> Usa il testo incollato
              </button>
            </div>
          </div>

          {errore && (
            <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-600">
              {errore}
            </p>
          )}

          {avvisoPdf && rows.length > 0 && (
            <p className="rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-700">
              Testo estratto dal PDF (best-effort): controlla la mappatura e
              l&apos;anteprima qui sotto, le colonne potrebbero non essere
              perfette. Per gli elenchi di nominativi di solito basta la colonna
              Azienda/Referente.
            </p>
          )}

          {rows.length > 0 && (
            <>
              {/* Opzioni + zona destinazione */}
              <div className="flex flex-wrap items-center gap-3">
                <label className="flex items-center gap-2 text-sm text-slate-600">
                  <input
                    type="checkbox"
                    checked={primaRigaHeader}
                    onChange={(e) => setPrimaRigaHeader(e.target.checked)}
                    className="h-4 w-4 rounded border-slate-300"
                  />
                  La prima riga è l&apos;intestazione
                </label>
                <label className="ml-auto flex items-center gap-2 text-sm text-slate-600">
                  Importa in
                  <select
                    value={zona}
                    onChange={(e) => setZona(e.target.value as Relazione)}
                    className="rounded-lg border border-slate-200 bg-white px-2 py-1 text-sm"
                  >
                    {zone.map((z) => (
                      <option key={z} value={z}>
                        {RELAZIONE_LABELS[z]}
                      </option>
                    ))}
                  </select>
                </label>
              </div>

              {/* Mappatura colonne */}
              <div className="space-y-2">
                <p className="text-xs font-medium text-slate-500">
                  Collega le colonne del file ai campi del CRM:
                </p>
                <div className="grid gap-2 sm:grid-cols-2">
                  {CAMPI_IMPORT.map((c) => (
                    <label
                      key={c.key}
                      className="flex items-center justify-between gap-2 rounded-lg border border-slate-200 px-3 py-1.5 text-sm"
                    >
                      <span className="text-slate-600">{c.label}</span>
                      <select
                        value={mapping[c.key] ?? ""}
                        onChange={(e) =>
                          setMapping((m) => ({
                            ...m,
                            [c.key]:
                              e.target.value === ""
                                ? undefined
                                : Number(e.target.value),
                          }))
                        }
                        className="max-w-[55%] rounded-md border border-slate-200 bg-white px-1.5 py-1 text-xs text-slate-700"
                      >
                        <option value="">—</option>
                        {headers.map((h, i) => (
                          <option key={i} value={i}>
                            {h}
                          </option>
                        ))}
                      </select>
                    </label>
                  ))}
                </div>
              </div>

              {/* Anteprima */}
              <div className="space-y-1">
                <p className="text-xs font-medium text-slate-500">
                  Anteprima ({validi.length} da importare
                  {scartati > 0 && `, ${scartati} scartate senza nome/azienda`})
                </p>
                <div className="overflow-x-auto rounded-lg border border-slate-200">
                  <table className="w-full text-xs">
                    <thead className="bg-slate-50 text-slate-500">
                      <tr>
                        {CAMPI_IMPORT.map((c) => (
                          <th key={c.key} className="whitespace-nowrap px-2 py-1.5 text-left font-medium">
                            {c.label}
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {validi.slice(0, 5).map((r, ri) => (
                        <tr key={ri} className="border-t border-slate-100">
                          {CAMPI_IMPORT.map((c) => (
                            <td key={c.key} className="max-w-[10rem] truncate px-2 py-1.5 text-slate-700">
                              {valore(r, c.key) || (
                                <span className="text-slate-300">—</span>
                              )}
                            </td>
                          ))}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                {validi.length > 5 && (
                  <p className="text-xs text-slate-400">
                    …e altre {validi.length - 5} righe.
                  </p>
                )}
              </div>

              {/* Le righe che somigliano ad aziende già nel CRM */}
              {simili.size > 0 && (
                <div className="space-y-1 rounded-lg border border-amber-300 bg-amber-50 p-2 text-xs text-amber-900">
                  <p className="font-semibold">
                    ⚠️ {simili.size} {simili.size === 1 ? "riga somiglia" : "righe somigliano"} ad
                    aziende già nel CRM: di base non si importano, per non
                    avere doppioni (e cartelle doppie su SharePoint).
                  </p>
                  <ul className="max-h-32 space-y-0.5 overflow-y-auto">
                    {[...simili.entries()].map(([r, s], i) => (
                      <li key={i}>
                        «{valore(r, "azienda") || valore(r, "nome")}» → già c&apos;è{" "}
                        <strong>{s.azienda.azienda || s.azienda.nome}</strong>{" "}
                        <span className="text-amber-700">({s.perche})</span>
                      </li>
                    ))}
                  </ul>
                  <label className="flex items-center gap-1.5 font-medium">
                    <input
                      type="checkbox"
                      checked={ancheSimili}
                      onChange={(e) => setAncheSimili(e.target.checked)}
                    />
                    Sono aziende diverse: importa anche queste
                  </label>
                </div>
              )}

              <div className="flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => onDone(0)}
                  className="rounded-lg border border-slate-200 px-4 py-2 text-sm font-medium text-slate-600 hover:bg-slate-50"
                >
                  Annulla
                </button>
                <button
                  type="button"
                  onClick={importa}
                  disabled={daImportare.length === 0 || mappaturaVuota}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-4 py-2 text-sm font-medium text-white hover:bg-slate-800 disabled:opacity-40"
                >
                  <Check className="h-4 w-4" /> Importa {daImportare.length} in{" "}
                  {RELAZIONE_SINGOLARE[zona]}
                </button>
              </div>
            </>
          )}
        </>
      )}
    </div>
  );
}
