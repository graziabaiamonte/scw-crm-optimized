// GET /api/sharepoint/archivio
// La prova del collegamento all'ARCHIVIO CLIENTI (sito DatiClienti, app
// separata «CRM Scalaweb - Documenti Clienti»): risponde col nome del
// sito e le cartelle nella radice, o col motivo per cui non si entra.
import { provaArchivio } from "@/lib/sharepoint-server";

export async function GET() {
  const esito = await provaArchivio();
  return Response.json(esito, { status: esito.ok ? 200 : 502 });
}
