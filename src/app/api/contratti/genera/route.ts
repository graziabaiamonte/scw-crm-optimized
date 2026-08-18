// GET /api/contratti/genera?tipo=rateale|una_tantum&numero=3&mesi=12
//     &dataInvio=2026-08-14&dataOfferta=2026-08-14
//
// Prende da SharePoint il modello giusto, ci scrive dentro SOLO i tre punti
// colorati (offerta+numero in rosso, data in blu, mesi in verde) e li porta
// a nero. Restituisce il .docx compilato: il modello su SharePoint non
// viene toccato.
import { modelloPerTipo } from "@/lib/sharepoint-server";
import { compilaContratto } from "@/lib/contratto-compila";

const data = (v: string | null, ripiego: Date) => {
  if (!v) return ripiego;
  const d = new Date(v);
  return Number.isNaN(d.getTime()) ? ripiego : d;
};

export async function GET(richiesta: Request) {
  const p = new URL(richiesta.url).searchParams;
  const tipo = p.get("tipo") === "rateale" ? "rateale" : "una_tantum";
  const numero = Number(p.get("numero") ?? 0);
  const mesi = Number(p.get("mesi") ?? 12);
  const oggi = new Date();

  const modello = await modelloPerTipo(tipo);
  if (!modello.ok) return Response.json(modello, { status: 502 });

  const { file, sostituzioni } = await compilaContratto(modello.dati.file, {
    dataInvio: data(p.get("dataInvio"), oggi),
    dataOfferta: data(p.get("dataOfferta"), oggi),
    numeroPreventivo: numero,
    mesi,
  });

  // Nome del file: si capisce a colpo d'occhio di che offerta è.
  const nome = `Contratto ${tipo === "rateale" ? "Rateale" : "Una Tantum"} — offerta n. ${numero}.docx`;
  return new Response(new Uint8Array(file), {
    headers: {
      "Content-Type":
        "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
      "Content-Disposition": `attachment; filename*=UTF-8''${encodeURIComponent(nome)}`,
      // quante sostituzioni per colore: comodo per accorgersi se il
      // modello è cambiato e un segnaposto non c'è più
      "X-Sostituzioni": JSON.stringify(sostituzioni),
    },
  });
}
