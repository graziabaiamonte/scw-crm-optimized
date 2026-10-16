// LE REGOLE SULLE PASSWORD DEL CRM (S10 del piano di sicurezza, 16/10/2026)
// Valgono dappertutto: quando la Proprietà crea o cambia l'accesso di una
// persona (Super Admin › Utenti) e quando la persona sceglie la sua al
// primo accesso o dal link di reimpostazione. Le stesse regole le
// controlla il server (non solo la pagina), e Supabase rifiuta da sé le
// password sotto i 12 caratteri e quelle già finite negli elenchi pubblici
// (impostazioni Auth del progetto).

export const MINIMO_PASSWORD = 12;

// le più usate in assoluto, più quelle «di casa»: rifiutate anche se
// lunghe (il controllo sugli elenchi pubblici le prenderebbe comunque, ma
// così si risponde subito e anche se quel servizio non risponde)
const BANALI = [
  "password",
  "passw0rd",
  "123456",
  "qwerty",
  "scalaweb",
  "crmscalaweb",
  "benvenuto",
  "ciaociao",
  "abc123",
  "letmein",
  "admin",
];

/** Cosa non va nella password (una frase da mostrare), o null se va bene. */
export function difettoPassword(
  password: string,
  persona?: { email?: string | null; nome?: string | null },
): string | null {
  if (password.length < MINIMO_PASSWORD)
    return `La password deve avere almeno ${MINIMO_PASSWORD} caratteri.`;
  const p = password.toLowerCase();
  if (new Set(p).size < 5)
    return "La password ripete troppo pochi caratteri diversi: scegline una più varia.";
  if (BANALI.some((b) => p.includes(b)))
    return "La password contiene una parola troppo facile da indovinare (es. «password», «scalaweb», «123456»).";
  const daMail = (persona?.email ?? "").split("@")[0]?.toLowerCase() ?? "";
  if (daMail.length >= 4 && p.includes(daMail))
    return "La password non deve contenere la tua email.";
  const parole = (persona?.nome ?? "")
    .toLowerCase()
    .split(/\s+/)
    .filter((x) => x.length >= 4);
  if (parole.some((x) => p.includes(x)))
    return "La password non deve contenere il tuo nome.";
  return null;
}

/** Il consiglio che si mostra accanto alla casella. */
export const CONSIGLIO_PASSWORD = `Almeno ${MINIMO_PASSWORD} caratteri. Va bene una frase di 3-4 parole (es. «gatto-lampione-verde-27»): lunga e facile da ricordare.`;
