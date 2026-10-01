"use client";

// LA CASELLA DELL'ARTICOLO DEL BLOG (01/10/2026, richiesta dell'utente):
// nello stesso campo Titolo in grassetto, eventuali Sottotitoli un po' più
// piccoli e il Testo. Si scrive come in un programma di videoscrittura: il
// paragrafo su cui sta il cursore diventa Titolo, Sottotitolo o Testo coi
// tre pulsanti. «Copia articolo» mette negli appunti l'articolo GIÀ
// FORMATTATO, da incollare così com'è nella piattaforma del sito.
//
// Si salva HTML semplice (solo <h1>, <h2>, <p>, <br>: vedi piano-blog.ts).
// Quello che si incolla dentro arriva come testo semplice, così da Word o
// dalle pagine web non entra formattazione estranea.
import { useEffect, useRef, useState } from "react";
import { Copy, Check } from "lucide-react";
import { cn } from "@/lib/utils";
import {
  blocchiArticolo,
  htmlArticolo,
  type BloccoArticolo,
} from "@/lib/piano-blog";

/** Legge i blocchi dalla casella, qualunque cosa ci abbia messo il browser. */
function blocchiDalDom(radice: HTMLElement): BloccoArticolo[] {
  const blocchi: BloccoArticolo[] = [];
  const testoDi = (n: Node): string => {
    if (n.nodeType === Node.TEXT_NODE) return n.textContent ?? "";
    if (n.nodeName === "BR") return "\n";
    return Array.from(n.childNodes).map(testoDi).join("");
  };
  let sciolto = ""; // testo fuori da un paragrafo (il browser a volte lo lascia)
  const chiudiSciolto = () => {
    if (sciolto.trim()) blocchi.push({ tipo: "testo", testo: sciolto.trim() });
    sciolto = "";
  };
  for (const n of Array.from(radice.childNodes)) {
    const nome = n.nodeName;
    if (nome === "H1" || nome === "H2" || nome === "P" || nome === "DIV") {
      chiudiSciolto();
      const testo = testoDi(n).replace(/\n$/, "").trim();
      if (testo)
        blocchi.push({
          tipo: nome === "H1" ? "titolo" : nome === "H2" ? "sottotitolo" : "testo",
          testo,
        });
    } else {
      sciolto += testoDi(n);
    }
  }
  chiudiSciolto();
  return blocchi;
}

const STILE =
  "[&_h1]:text-[13px] [&_h1]:font-bold [&_h1]:leading-snug " +
  "[&_h2]:text-[11.5px] [&_h2]:font-semibold [&_h2]:leading-snug [&_h2]:text-slate-700 " +
  "[&_p]:text-[10.5px] [&_p]:leading-snug [&>*+*]:mt-1";

export function EditorArticolo({
  valore,
  onCambia,
}: {
  valore?: string;
  onCambia: (html: string | undefined) => void;
}) {
  const casella = useRef<HTMLDivElement>(null);
  // l'ultimo valore scritto da qui: se arriva lo stesso, non si tocca la
  // casella (il cursore salterebbe all'inizio)
  const ultimo = useRef<string | undefined>(undefined);
  const [copiato, setCopiato] = useState(false);

  useEffect(() => {
    const el = casella.current;
    if (!el || valore === ultimo.current) return;
    ultimo.current = valore;
    // le righe vecchie (testo semplice) si convertono: prima riga = titolo
    el.innerHTML = htmlArticolo(blocchiArticolo(valore)) || "<p><br></p>";
  }, [valore]);

  const salva = () => {
    const el = casella.current;
    if (!el) return;
    const html = htmlArticolo(blocchiDalDom(el)) || undefined;
    ultimo.current = html;
    onCambia(html);
  };

  // il paragrafo col cursore diventa Titolo / Sottotitolo / Testo
  const formato = (tag: "h1" | "h2" | "p") => {
    casella.current?.focus();
    document.execCommand("formatBlock", false, tag);
    salva();
  };

  const copia = async () => {
    const blocchi = casella.current ? blocchiDalDom(casella.current) : [];
    const html = htmlArticolo(blocchi);
    const testo = blocchi.map((b) => b.testo).join("\n\n");
    try {
      await navigator.clipboard.write([
        new ClipboardItem({
          "text/html": new Blob([html], { type: "text/html" }),
          "text/plain": new Blob([testo], { type: "text/plain" }),
        }),
      ]);
    } catch {
      // senza il permesso agli appunti: si seleziona tutto e si copia
      const el = casella.current;
      if (!el) return;
      const r = document.createRange();
      r.selectNodeContents(el);
      const sel = window.getSelection();
      sel?.removeAllRanges();
      sel?.addRange(r);
      document.execCommand("copy");
      sel?.removeAllRanges();
    }
    setCopiato(true);
    setTimeout(() => setCopiato(false), 1800);
  };

  const pulsante =
    "rounded border border-slate-200 bg-white px-1.5 py-px text-[9px] font-medium text-slate-600 hover:bg-slate-100";

  return (
    <div className="min-w-[26rem]">
      <div className="mb-0.5 flex flex-wrap items-center gap-1">
        <button
          type="button"
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => formato("h1")}
          title="Il paragrafo dove sta il cursore diventa il titolo"
          className={cn(pulsante, "font-bold")}
        >
          Titolo
        </button>
        <button
          type="button"
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => formato("h2")}
          title="Il paragrafo dove sta il cursore diventa un sottotitolo"
          className={cn(pulsante, "font-semibold")}
        >
          Sottotitolo
        </button>
        <button
          type="button"
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => formato("p")}
          title="Il paragrafo dove sta il cursore torna testo normale"
          className={pulsante}
        >
          Testo
        </button>
        <button
          type="button"
          onClick={copia}
          title="Copia l'articolo già formattato, da incollare sul sito"
          className="ml-auto inline-flex items-center gap-1 rounded border border-blue-200 bg-blue-50 px-1.5 py-px text-[9px] font-medium text-blue-700 hover:bg-blue-100"
        >
          {copiato ? <Check className="h-3 w-3" /> : <Copy className="h-3 w-3" />}
          {copiato ? "Copiato" : "Copia articolo"}
        </button>
      </div>
      <div
        ref={casella}
        contentEditable
        suppressContentEditableWarning
        role="textbox"
        aria-multiline="true"
        aria-label="Articolo: titolo, sottotitoli e testo"
        // andando a capo nasce un paragrafo di testo, non un altro titolo
        onFocus={() => document.execCommand("defaultParagraphSeparator", false, "p")}
        onInput={salva}
        onBlur={salva}
        onPaste={(e) => {
          // si incolla solo il testo: niente stili di Word o del web
          e.preventDefault();
          const t = e.clipboardData.getData("text/plain");
          document.execCommand("insertText", false, t);
        }}
        className={cn(
          "input max-h-[32rem] min-h-[9em] overflow-y-auto px-1.5 py-1 text-[10.5px] leading-snug",
          STILE,
        )}
      />
    </div>
  );
}
