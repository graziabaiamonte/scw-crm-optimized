// PULIZIA DOPO I TEST (10/12/2026): toglie i dati «E2E · …» del giro, con
// le lapidi. Gli utenti e2e-* e il loro gruppo restano per il giro dopo.
import { test as teardown } from "@playwright/test";
import { giroCorrente } from "./supporto/dati-prova";
import { cancellaDatiDiProva } from "./supporto/pulizia-dati";

teardown("toglie i dati del giro", async () => {
  // E2E_TIENI_DATI=1 lascia i dati nel database per guardarli a mano
  if (process.env.E2E_TIENI_DATI === "1") return;
  const tolte = await cancellaDatiDiProva(giroCorrente());
  console.log(`Pulizia: ${tolte} righe di prova tolte.`);
});
