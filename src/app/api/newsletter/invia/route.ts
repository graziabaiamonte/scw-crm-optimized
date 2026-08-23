// ✉️ L'INVIO — il CRM comanda Brevo: crea la lista coi destinatari
// fotografati, crea la campagna sul modello grafico scelto e spedisce
// (davvero o come mail di prova). Risponde con gli id di Brevo, che la
// pagina salva sulla campagna del CRM.
import { NextResponse } from "next/server";
import {
  creaLista,
  caricaDestinatari,
  creaCampagna,
  inviaAdesso,
  inviaProva,
  BrevoErrore,
} from "@/lib/brevo-server";
import { chiamanteAttivo } from "@/lib/guardia-api";

// L'import dei destinatari su Brevo può prendere qualche secondo.
export const maxDuration = 60;

type Corpo = {
  modo?: "prova" | "vero";
  nome?: string;
  oggetto?: string;
  mittenteNome?: string;
  mittenteEmail?: string;
  modelloId?: number;
  destinatari?: { email?: string; nome?: string }[];
  emailProva?: string[];
};

export async function POST(request: Request) {
  const chi = await chiamanteAttivo();
  if (!chi) {
    return NextResponse.json(
      { ok: false, errore: "Devi essere entrato col tuo account." },
      { status: 401 },
    );
  }

  const corpo = (await request.json().catch(() => null)) as Corpo | null;
  const modo = corpo?.modo === "prova" ? "prova" : "vero";
  const nome = corpo?.nome?.trim();
  const oggetto = corpo?.oggetto?.trim();
  const mittenteNome = corpo?.mittenteNome?.trim();
  const mittenteEmail = corpo?.mittenteEmail?.trim().toLowerCase();
  const modelloId = corpo?.modelloId;
  if (!nome || !oggetto || !mittenteNome || !mittenteEmail || !modelloId) {
    return NextResponse.json(
      {
        ok: false,
        errore:
          "Per spedire servono: nome campagna, oggetto, mittente (nome ed email) e il modello grafico di Brevo.",
      },
      { status: 400 },
    );
  }

  // I destinatari: solo email valide, de-duplicate (fotografia del CRM).
  const visti = new Set<string>();
  const destinatari = (corpo?.destinatari ?? [])
    .map((d) => ({
      email: (d.email ?? "").trim().toLowerCase(),
      nome: d.nome?.trim() || undefined,
    }))
    .filter((d) => {
      if (!d.email.includes("@") || visti.has(d.email)) return false;
      visti.add(d.email);
      return true;
    });

  try {
    if (modo === "prova") {
      const emailProva = (corpo?.emailProva ?? [])
        .map((e) => e.trim().toLowerCase())
        .filter((e) => e.includes("@"));
      if (emailProva.length === 0) {
        return NextResponse.json(
          { ok: false, errore: "Scrivi l'email a cui mandare la prova." },
          { status: 400 },
        );
      }
      // La prova viaggia su una campagna d'appoggio (resta tra le bozze di
      // Brevo col suffisso «prova»): la campagna vera nasce solo all'invio.
      const listaId = await creaLista(`CRM · ${nome} · prova`);
      const campagnaId = await creaCampagna({
        nome: `${nome} · prova`,
        oggetto,
        mittenteNome,
        mittenteEmail,
        modelloId,
        listaId,
      });
      await inviaProva(campagnaId, emailProva);
      return NextResponse.json({ ok: true, modo, emailProva });
    }

    // ── INVIO VERO ──────────────────────────────────────────────────────
    if (destinatari.length === 0) {
      return NextResponse.json(
        {
          ok: false,
          errore:
            "Nessun destinatario con un'email valida: controlla i consensi e i filtri.",
        },
        { status: 400 },
      );
    }
    const listaId = await creaLista(
      `CRM · ${nome} · ${new Date().toISOString().slice(0, 10)}`,
    );
    await caricaDestinatari(listaId, destinatari);
    const campagnaId = await creaCampagna({
      nome,
      oggetto,
      mittenteNome,
      mittenteEmail,
      modelloId,
      listaId,
    });
    await inviaAdesso(campagnaId);
    return NextResponse.json({
      ok: true,
      modo,
      brevoCampagnaId: campagnaId,
      brevoListaId: listaId,
      destinatariCaricati: destinatari.length,
    });
  } catch (e) {
    const msg =
      e instanceof BrevoErrore
        ? e.message
        : "Brevo non risponde: riprova tra un momento.";
    return NextResponse.json({ ok: false, errore: msg }, { status: 502 });
  }
}
