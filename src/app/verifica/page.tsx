"use client";

// IL SECONDO PASSAGGIO (03/10/2026, punto S4 del piano di sicurezza).
// Dopo la password il CRM chiede il codice di 6 cifre dell'app sul telefono
// (Google o Microsoft Authenticator). La prima volta si inquadra il QR per
// collegare l'app; dalle volte dopo basta il codice. Fuori dalla cornice
// dell'app, come il login.
import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { ShieldCheck } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { NOME_NELL_APP } from "@/lib/due-passaggi";
import { segnaAttivita } from "@/lib/attivita";

type Fase =
  | { tipo: "carico" }
  | { tipo: "collega"; fattoreId: string; qr: string; segreto: string }
  | { tipo: "codice"; fattoreId: string }
  | { tipo: "guasto"; testo: string };

function traduci(messaggio: string): string {
  const m = messaggio.toLowerCase();
  if (m.includes("invalid") && m.includes("code"))
    return "Codice sbagliato o scaduto: scrivi quello che l'app mostra adesso.";
  if (m.includes("rate limit") || m.includes("too many"))
    return "Troppi tentativi: aspetta un minuto e riprova.";
  if (m.includes("expired"))
    return "Il codice è scaduto: scrivi quello nuovo.";
  return "Verifica non riuscita: " + messaggio;
}

export default function PaginaVerifica() {
  const router = useRouter();
  const [fase, setFase] = useState<Fase>({ tipo: "carico" });
  const [codice, setCodice] = useState("");
  const [inCorso, setInCorso] = useState(false);
  const [errore, setErrore] = useState<string | null>(null);
  // UNA PREPARAZIONE SOLA (09/12/2026). In sviluppo React esegue due volte
  // l'avvio della pagina: partivano due collegamenti nello stesso minuto, col
  // nome uguale, e il secondo falliva («A factor with the friendly name …
  // already exists»), lasciando il primo a metà. Il segno resta tra le due
  // esecuzioni, quindi la seconda non riparte.
  const avviata = useRef(false);

  useEffect(() => {
    if (avviata.current) return;
    avviata.current = true;
    const supabase = createClient();
    (async () => {
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (!user) {
        router.replace("/login");
        return;
      }
      // già verificato in questa sessione: niente da fare qui
      const { data: livello } =
        await supabase.auth.mfa.getAuthenticatorAssuranceLevel();
      if (livello?.currentLevel === "aal2") {
        router.replace("/");
        return;
      }
      const { data: fattori, error } = await supabase.auth.mfa.listFactors();
      if (error) {
        setFase({ tipo: "guasto", testo: error.message });
        return;
      }
      const verificato = fattori?.totp?.[0];
      if (verificato) {
        setFase({ tipo: "codice", fattoreId: verificato.id });
        return;
      }
      // PRIMA VOLTA: via gli eventuali collegamenti lasciati a metà (un QR
      // mostrato e mai confermato), poi un collegamento nuovo
      for (const f of fattori?.all ?? [])
        if (f.factor_type === "totp" && f.status !== "verified")
          await supabase.auth.mfa.unenroll({ factorId: f.id });
      const { data: nuovo, error: errNuovo } = await supabase.auth.mfa.enroll({
        factorType: "totp",
        friendlyName: `${NOME_NELL_APP} ${new Date().toISOString().slice(0, 16)}`,
        issuer: NOME_NELL_APP,
      });
      if (errNuovo || !nuovo) {
        setFase({
          tipo: "guasto",
          testo: errNuovo?.message ?? "collegamento non riuscito",
        });
        return;
      }
      setFase({
        tipo: "collega",
        fattoreId: nuovo.id,
        qr: nuovo.totp.qr_code,
        segreto: nuovo.totp.secret,
      });
    })();
  }, [router]);

  const conferma = async (e: React.FormEvent) => {
    e.preventDefault();
    if (fase.tipo !== "collega" && fase.tipo !== "codice") return;
    setInCorso(true);
    setErrore(null);
    const supabase = createClient();
    const { error } = await supabase.auth.mfa.challengeAndVerify({
      factorId: fase.fattoreId,
      code: codice.replace(/\s/g, ""),
    });
    if (error) {
      setErrore(traduci(error.message));
      setInCorso(false);
      setCodice("");
      return;
    }
    // ora la sessione è «a due passaggi»: si entra nel CRM
    segnaAttivita();
    router.replace("/");
    router.refresh();
  };

  return (
    <main className="flex min-h-screen items-center justify-center bg-slate-50 p-6">
      <div className="w-full max-w-sm space-y-4 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
        <div>
          <h1 className="flex items-center gap-2 text-lg font-semibold text-slate-900">
            <ShieldCheck className="h-5 w-5" /> Verifica in due passaggi
          </h1>
          <p className="mt-0.5 text-sm text-slate-500">
            {fase.tipo === "collega"
              ? "Prima volta: collega l'app del telefono al CRM."
              : "Scrivi il codice che vedi nell'app del telefono."}
          </p>
        </div>

        {fase.tipo === "carico" && (
          <p className="text-sm text-slate-500">Un attimo…</p>
        )}

        {fase.tipo === "guasto" && (
          <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">
            Non riesco a preparare la verifica ({fase.testo}). Riprova tra un
            attimo; se continua, avvisa l&apos;amministratore del CRM.
          </p>
        )}

        {fase.tipo === "collega" && (
          <ol className="list-decimal space-y-2 pl-4 text-sm text-slate-700">
            <li>
              Sul telefono installa <strong>Google Authenticator</strong> o{" "}
              <strong>Microsoft Authenticator</strong>.
            </li>
            <li>
              Nell&apos;app tocca <strong>+</strong> e inquadra questo codice:
              {/* il QR arriva da Supabase già pronto, come immagine SVG */}
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={fase.qr}
                alt="Codice QR da inquadrare con l'app"
                className="mx-auto mt-2 h-44 w-44 rounded-lg border border-slate-200 bg-white p-1"
              />
              <span className="mt-1 block text-[11px] text-slate-500">
                Non riesci a inquadrarlo? Scegli «inserisci una chiave» e
                scrivi:{" "}
                <code className="select-all break-all rounded bg-slate-100 px-1">
                  {fase.segreto}
                </code>
              </span>
            </li>
            <li>Scrivi qui sotto il codice di 6 cifre che compare nell&apos;app.</li>
          </ol>
        )}

        {(fase.tipo === "collega" || fase.tipo === "codice") && (
          <form onSubmit={conferma} className="space-y-3">
            <input
              inputMode="numeric"
              autoComplete="one-time-code"
              pattern="[0-9 ]{6,7}"
              maxLength={7}
              required
              autoFocus
              value={codice}
              onChange={(e) => setCodice(e.target.value)}
              placeholder="123 456"
              aria-label="Codice di 6 cifre"
              className="input text-center text-lg tracking-[0.3em]"
            />
            {errore && (
              <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">
                {errore}
              </p>
            )}
            <button
              type="submit"
              disabled={inCorso}
              className="w-full rounded-lg bg-slate-900 px-4 py-2 text-sm font-medium text-white hover:bg-slate-800 disabled:opacity-50"
            >
              {inCorso ? "Un attimo…" : "Conferma"}
            </button>
          </form>
        )}

        <p className="text-center text-xs text-slate-500">
          Hai perso o cambiato telefono? Chiedi all&apos;amministratore di
          azzerare la verifica: al prossimo accesso inquadrerai un QR nuovo.
        </p>
        <p className="text-center text-xs">
          <a href="/esci" className="text-slate-500 hover:underline">
            Esci
          </a>
        </p>
      </div>
    </main>
  );
}
