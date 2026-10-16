// IL CONTROLLO DELLE PASSWORD SUL SERVER (S10, 16/10/2026)
// Le regole di regole-password.ts più il controllo sugli ELENCHI PUBBLICI
// di password rubate (Have I Been Pwned, il servizio che usa anche
// Supabase): al servizio si mandano solo i primi 5 caratteri dell'impronta
// SHA-1 della password — la password e la sua impronta intera non escono
// mai da qui. Se il servizio non risponde, si va avanti (lo controlla
// comunque Supabase con la sua impostazione).
import { createHash } from "node:crypto";
import { difettoPassword } from "@/lib/regole-password";

async function volteNegliElenchi(password: string): Promise<number> {
  const impronta = createHash("sha1").update(password, "utf8").digest("hex").toUpperCase();
  const testa = impronta.slice(0, 5);
  const coda = impronta.slice(5);
  try {
    const r = await fetch(`https://api.pwnedpasswords.com/range/${testa}`, {
      headers: { "Add-Padding": "true" },
      signal: AbortSignal.timeout(4000),
      cache: "no-store",
    });
    if (!r.ok) return 0;
    for (const riga of (await r.text()).split("\n")) {
      const [h, n] = riga.trim().split(":");
      if (h === coda) return Number(n) || 0;
    }
  } catch {
    // il servizio non risponde: non si blocca nessuno per questo
  }
  return 0;
}

/** Cosa non va nella password, o null se va bene (regole + elenchi). */
export async function controllaPassword(
  password: string,
  persona?: { email?: string | null; nome?: string | null },
): Promise<string | null> {
  const difetto = difettoPassword(password, persona);
  if (difetto) return difetto;
  if ((await volteNegliElenchi(password)) > 0)
    return "Questa password compare negli elenchi di password rubate pubblicati in rete: scegline un'altra.";
  return null;
}
