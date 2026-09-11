"use client";

// ⚠️ PAGINA TEMPORANEA (11/09/2026) — serve SOLO a far vedere la sezione
// «Vendite» prima di pubblicarla: semina quattro opportunità con i loro
// step nel browser di chi la apre, così il calendario non è vuoto.
// Non è nel menù e non tocca il database: scrive solo nella memoria del
// browser. Il pulsante rosso ripulisce tutto. Quando non serve più si
// cancella il file e non resta niente in giro.
import { useState } from "react";
import Link from "next/link";

const CHIAVI = [
  "crm-aree-operative",
  "crm-contatti",
  "crm-persone",
  "crm-opportunita",
  "crm-interazioni",
];

function semina() {
  const oggi = new Date();
  const g = (n: number, h = 10) => {
    const d = new Date(oggi);
    d.setDate(d.getDate() + n);
    d.setHours(h, 0, 0, 0);
    return d.toISOString();
  };

  localStorage.setItem(
    "crm-aree-operative",
    JSON.stringify([
      { id: "privacy", nome: "Privacy" },
      { id: "siti", nome: "Siti Web" },
      { id: "social", nome: "Social" },
    ]),
  );
  localStorage.setItem(
    "crm-contatti",
    JSON.stringify([
      { id: "az1", nome: "PROVA Zeta SRL", azienda: "PROVA Zeta SRL", createdAt: g(-40) },
      { id: "az2", nome: "PROVA Comune di Bassignana", azienda: "PROVA Comune di Bassignana", createdAt: g(-35) },
      { id: "az3", nome: "PROVA Habitarea", azienda: "PROVA Habitarea", createdAt: g(-30) },
    ]),
  );
  localStorage.setItem(
    "crm-persone",
    JSON.stringify([
      { id: "p1", nome: "PROVA Bruno Rossi", aziendaId: "az1", aziendaNome: "PROVA Zeta SRL", createdAt: g(-40) },
      { id: "p2", nome: "PROVA Sabrina Ferro", aziendaId: "az2", aziendaNome: "PROVA Comune di Bassignana", createdAt: g(-35) },
      { id: "p3", nome: "PROVA Mario Neri", aziendaId: "az3", aziendaNome: "PROVA Habitarea", createdAt: g(-30) },
    ]),
  );
  localStorage.setItem(
    "crm-opportunita",
    JSON.stringify([
      { id: "o1", personaId: "p1", personaNome: "PROVA Bruno Rossi", aziendaId: "az1", aziendaNome: "PROVA Zeta SRL", areaId: "privacy", areaNome: "Privacy", stato: "aperta", fase: "qualificato", apertaIl: g(-30), createdAt: g(-30) },
      { id: "o2", aziendaId: "az1", aziendaNome: "PROVA Zeta SRL", areaId: "siti", areaNome: "Siti Web", stato: "aperta", apertaIl: g(-20), createdAt: g(-20) },
      { id: "o3", personaId: "p2", personaNome: "PROVA Sabrina Ferro", aziendaId: "az2", aziendaNome: "PROVA Comune di Bassignana", areaId: "privacy", areaNome: "Privacy", stato: "aperta", fase: "negoziazione", apertaIl: g(-28), createdAt: g(-28) },
      { id: "o4", personaId: "p3", personaNome: "PROVA Mario Neri", aziendaId: "az3", aziendaNome: "PROVA Habitarea", areaId: "social", areaNome: "Social", stato: "aperta", apertaIl: g(-10), createdAt: g(-10) },
    ]),
  );
  localStorage.setItem(
    "crm-interazioni",
    JSON.stringify([
      { id: "i1", personaId: "p1", aziendaId: "az1", opportunitaId: "o1", tipo: "chiamata", testo: "primo contatto", data: g(-25), fatto: true, createdAt: g(-25) },
      { id: "i2", personaId: "p1", aziendaId: "az1", opportunitaId: "o1", tipo: "email", testo: "inviata offerta", data: g(-3, 11), fatto: true, createdAt: g(-3) },
      { id: "i3", personaId: "p1", aziendaId: "az1", opportunitaId: "o1", tipo: "chiamata", testo: "risentire per OK", data: g(2, 9), fatto: false, createdAt: g(-1) },
      { id: "i4", aziendaId: "az1", opportunitaId: "o2", tipo: "incontro", testo: "sopralluogo", data: g(9, 15), fatto: false, createdAt: g(-1) },
      { id: "i5", personaId: "p2", aziendaId: "az2", opportunitaId: "o3", tipo: "email", testo: "brochure PrivacyLab", data: g(-12), fatto: true, createdAt: g(-12) },
      { id: "i6", personaId: "p2", aziendaId: "az2", opportunitaId: "o3", tipo: "incontro", testo: "presentata offerta", data: g(-6, 14), fatto: true, createdAt: g(-6) },
      { id: "i7", personaId: "p2", aziendaId: "az2", opportunitaId: "o3", tipo: "chiamata", testo: "è arrivata la mail?", data: g(-1, 10), fatto: false, createdAt: g(-2) },
      { id: "i8", personaId: "p2", aziendaId: "az2", opportunitaId: "o3", tipo: "whatsapp", testo: "sollecito delibera", data: g(6, 10), fatto: false, createdAt: g(-1) },
      { id: "i9", personaId: "p3", aziendaId: "az3", opportunitaId: "o4", tipo: "chiamata", testo: "interessati ai social", data: g(-8, 16), fatto: true, createdAt: g(-8) },
      { id: "i10", personaId: "p3", aziendaId: "az3", opportunitaId: "o4", tipo: "incontro", testo: "incontro in sede", data: g(2, 15), fatto: false, createdAt: g(-1) },
      { id: "i11", personaId: "p3", aziendaId: "az3", opportunitaId: "o4", tipo: "email", testo: "proposta piano social", data: g(2, 17), fatto: false, createdAt: g(-1) },
      { id: "i12", personaId: "p3", aziendaId: "az3", opportunitaId: "o4", tipo: "nota", testo: "chiedere loghi", data: g(2, 18), fatto: false, createdAt: g(-1) },
      { id: "i13", personaId: "p1", aziendaId: "az1", tipo: "nota", testo: "step senza opportunità", data: g(-1, 12), fatto: false, createdAt: g(-1) },
      { id: "i14", personaId: "p3", aziendaId: "az3", opportunitaId: "o4", tipo: "chiamata", testo: "conferma incontro", data: g(16, 9), fatto: false, createdAt: g(-1) },
    ]),
  );
}

export default function ProvaVenditePage() {
  const [fatto, setFatto] = useState(false);
  const [pulito, setPulito] = useState(false);

  return (
    <div className="mx-auto max-w-xl space-y-4 p-8">
      <h1 className="text-2xl font-semibold text-slate-900">
        Anteprima della sezione Vendite
      </h1>
      <p className="text-sm text-slate-600">
        Questa pagina mette nel <strong>tuo browser</strong> quattro
        opportunità di prova con i loro step, così il calendario e le
        timeline non sono vuoti. Non tocca il database e non c&apos;entra
        con il CRM vero: è tutto finto e si cancella col pulsante rosso.
      </p>

      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          onClick={() => {
            semina();
            setFatto(true);
            setPulito(false);
          }}
          className="rounded-lg bg-emerald-600 px-4 py-2 text-sm font-medium text-white hover:bg-emerald-700"
        >
          Metti i dati di prova
        </button>
        <button
          type="button"
          onClick={() => {
            CHIAVI.forEach((k) => localStorage.setItem(k, "[]"));
            setPulito(true);
            setFatto(false);
          }}
          className="rounded-lg border border-red-200 px-4 py-2 text-sm font-medium text-red-700 hover:bg-red-50"
        >
          Pulisci tutto
        </button>
      </div>

      {fatto && (
        <div className="space-y-2 rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-900">
          <p className="font-medium">Fatto. Ora guarda:</p>
          <ul className="ml-4 list-disc space-y-1">
            <li>
              <Link href="/vendite" className="font-medium underline">
                Vendite
              </Link>{" "}
              — il mese, la settimana, l&apos;elenco e «Vedi le timeline».
            </li>
            <li>
              <Link href="/contatti?apri=p1" className="font-medium underline">
                La scheda di Bruno Rossi
              </Link>{" "}
              — la timeline sopra il diario.
            </li>
            <li>
              <Link href="/vendita/az1" className="font-medium underline">
                La scheda di Zeta SRL
              </Link>{" "}
              — in fondo, il riquadro «Opportunità».
            </li>
          </ul>
        </div>
      )}

      {pulito && (
        <p className="rounded-lg border border-slate-200 bg-slate-50 p-3 text-sm text-slate-700">
          Pulito: contatti, aziende, opportunità e step di prova sono spariti
          da questo browser.
        </p>
      )}
    </div>
  );
}
