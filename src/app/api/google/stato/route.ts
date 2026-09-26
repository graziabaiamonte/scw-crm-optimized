// 🔑 LO STATO DEL COLLEGAMENTO A GOOGLE (26/09/2026), per Super Admin.
//
// GET          → collegato o no, da quando, con quali permessi
// GET ?prova=1 → in più chiede davvero a Google un accesso: è la prova che
//                il permesso salvato funziona ancora (non è stato revocato)
//
// Risponde solo alla Proprietà. Non restituisce MAI il permesso né
// l'accesso: solo se ci sono e se funzionano.
import { NextResponse, type NextRequest } from "next/server";
import {
  accessoGoogle,
  proprietarioAttivo,
  statoCollegamento,
  verificaChiavi,
} from "@/lib/google/oauth";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  if (!(await proprietarioAttivo()))
    return NextResponse.json({ ok: false, errore: "Non autorizzato" }, { status: 403 });

  const configurato = !!(
    process.env.GOOGLE_CLIENT_ID &&
    process.env.GOOGLE_CLIENT_SECRET &&
    process.env.GOOGLE_TOKEN_ENCRYPTION_KEY &&
    process.env.GOOGLE_REDIRECT_URI
  );

  // GET ?chiavi=1 → solo il controllo delle chiavi (vedi verificaChiavi)
  if (request.nextUrl.searchParams.get("chiavi") === "1") {
    try {
      return NextResponse.json({ ok: true, chiavi: await verificaChiavi() });
    } catch (e) {
      return NextResponse.json({ ok: false, errore: (e as Error).message }, { status: 500 });
    }
  }

  try {
    const stato = await statoCollegamento();
    let prova: { ok: boolean; errore?: string } | undefined;
    if (stato.collegato && request.nextUrl.searchParams.get("prova") === "1") {
      try {
        await accessoGoogle();
        prova = { ok: true };
      } catch (e) {
        prova = { ok: false, errore: (e as Error).message };
      }
    }
    return NextResponse.json({ ok: true, configurato, ...stato, prova });
  } catch (e) {
    return NextResponse.json(
      { ok: false, configurato, errore: (e as Error).message },
      { status: 500 },
    );
  }
}
