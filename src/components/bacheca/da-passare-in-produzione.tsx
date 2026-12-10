"use client";

// ⏳ ACCETTATI DA PASSARE IN PRODUZIONE (10/12/2026). Stava in cima alla
// sveglia ⏰, con il pallino arancione sull'icona; tolta la sveglia, il
// richiamo sta in cima alla Bacheca, dove arrivano i progetti. Solo per la
// Proprietà, che è chi controlla gli step dei prodotti e preme «Ok, passa in
// produzione»: solo allora i progetti nascono e compaiono in Bacheca.
import Link from "next/link";
import { useArchivioPreventivi, inAttesaProduzione } from "@/lib/archivio-preventivi-store";
import { useRole } from "@/components/role-context";

export function DaPassareInProduzione() {
  const { role } = useRole();
  const archivio = useArchivioPreventivi();
  if (role !== "admin") return null;
  const daProdurre = archivio.filter(inAttesaProduzione);
  if (daProdurre.length === 0) return null;
  return (
    <div className="rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-950">
      <p className="font-semibold">
        ⏳ Accettati da passare in produzione ({daProdurre.length})
      </p>
      <p className="text-xs text-amber-900">
        Controllate gli step dei loro prodotti, poi «Ok, passa in produzione»:
        solo allora i progetti arrivano in Bacheca.
      </p>
      <div className="mt-1.5 flex flex-wrap gap-1">
        {daProdurre.map((p) => (
          <Link
            key={p.id}
            href={`/preventivi?apri=${p.id}`}
            className="rounded-full bg-white px-2 py-0.5 text-xs font-medium text-amber-900 ring-1 ring-amber-300 hover:bg-amber-100"
          >
            {p.cliente}
          </Link>
        ))}
      </div>
    </div>
  );
}
