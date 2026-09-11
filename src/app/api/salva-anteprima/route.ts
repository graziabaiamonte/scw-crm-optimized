// ⚠️ TEMPORANEA (11/09/2026) — serve solo a fotografare le pagine del CRM
// in locale per farle vedere all'utente prima di pubblicare. Scrive in una
// cartella di appoggio e funziona SOLO in sviluppo. Da cancellare subito
// dopo: non deve esistere niente che scriva file su richiesta del browser.
import { NextResponse } from "next/server";
import { writeFile, mkdir } from "node:fs/promises";
import path from "node:path";

export async function POST(req: Request) {
  if (process.env.NODE_ENV === "production")
    return NextResponse.json({ ok: false }, { status: 404 });
  const { nome, html } = (await req.json()) as { nome: string; html: string };
  if (!/^[a-z0-9-]+$/.test(nome ?? ""))
    return NextResponse.json({ ok: false, errore: "nome" }, { status: 400 });
  const dir = path.join(process.cwd(), ".anteprima");
  await mkdir(dir, { recursive: true });
  await writeFile(path.join(dir, `${nome}.html`), html ?? "", "utf8");
  return NextResponse.json({ ok: true, byte: (html ?? "").length });
}
