"use client";

// Bottone di salvataggio a prova di mobile.
// Su telefono, quando la tastiera è aperta, il primo tocco fuori dal campo la
// chiude e il layout risale: il "click" finisce nel vuoto e il pulsante sembra
// non funzionare. Qui il salvataggio parte già al TOCCO (pointerdown), senza
// togliere il fuoco al campo, e resta comunque un <button type="submit">
// così l'invio da tastiera (Enter) continua a funzionare.
import { useRef } from "react";
import { cn } from "@/lib/utils";

// Messaggio di campo mancante: sta SOPRA il layout (posizione assoluta) così
// non sposta i pulsanti mentre stai per premerli.
export function AvvisoCampo({ testo }: { testo: string }) {
  if (!testo) return null;
  return (
    <span className="pointer-events-none absolute left-0 top-full z-10 mt-0.5 rounded-md bg-red-50 px-1.5 py-0.5 text-xs font-medium text-red-600 shadow-sm">
      {testo}
    </span>
  );
}

export function BottoneSalva({
  children,
  className,
  onSalva,
  disabled,
}: {
  children: React.ReactNode;
  className?: string;
  /** Eseguito una sola volta per tocco/click. */
  onSalva: () => void;
  disabled?: boolean;
}) {
  const inCorso = useRef(false);

  const esegui = () => {
    if (disabled || inCorso.current) return;
    inCorso.current = true;
    onSalva();
    // finestra breve: evita il doppio invio (tocco + click successivo)
    window.setTimeout(() => {
      inCorso.current = false;
    }, 600);
  };

  return (
    <button
      type="submit"
      disabled={disabled}
      onPointerDown={(e) => {
        // niente preventDefault: il campo mantiene il fuoco e il tocco vale
        if (e.pointerType === "touch" || e.pointerType === "pen") {
          e.preventDefault();
          esegui();
        }
      }}
      onClick={(e) => {
        e.preventDefault();
        esegui();
      }}
      className={cn(
        "rounded-lg bg-slate-900 px-4 py-2 text-sm font-medium text-white hover:bg-slate-800 disabled:opacity-40",
        className,
      )}
    >
      {children}
    </button>
  );
}
