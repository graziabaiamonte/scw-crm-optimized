// POST /api/piani/excel — corpo: il piano mensile in JSON.
//
// Restituisce il .xlsx da mandare al cliente: tutto bloccato tranne le
// colonne OK e Note del cliente e il riquadro «Approvo tutto il piano».
// Sta sul server perché la protezione delle celle la sa fare exceljs, che
// non conviene spedire nel browser: i piani vivono nel localStorage, quindi
// il dato arriva da lì col POST.
import type { Piano } from "@/lib/piani-store";
import { costruisciExcelPiano, nomeFileExcel } from "@/lib/piano-excel";

export async function POST(richiesta: Request) {
  let piano: Piano;
  try {
    piano = (await richiesta.json()) as Piano;
  } catch {
    return Response.json({ errore: "Corpo non leggibile." }, { status: 400 });
  }
  if (!piano?.mese || !Array.isArray(piano.righe))
    return Response.json(
      { errore: "Serve un piano con mese e righe." },
      { status: 400 },
    );

  const file = await costruisciExcelPiano(piano);
  return new Response(new Uint8Array(file), {
    headers: {
      "Content-Type":
        "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": `attachment; filename*=UTF-8''${encodeURIComponent(nomeFileExcel(piano))}`,
    },
  });
}
