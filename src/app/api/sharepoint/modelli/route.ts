// GET /api/sharepoint/modelli
// Elenca i file della raccolta Documenti del sito dei contratti.
// È la prova del collegamento: se qui tornano i due modelli, il CRM parla
// davvero con SharePoint. Il segreto resta sul server: al browser arriva
// solo l'elenco (o il motivo per cui non si può leggere).
import { elencoModelli } from "@/lib/sharepoint-server";

export async function GET() {
  const esito = await elencoModelli();
  return Response.json(esito, { status: esito.ok ? 200 : 502 });
}
