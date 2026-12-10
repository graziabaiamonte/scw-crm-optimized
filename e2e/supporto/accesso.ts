// L'INGRESSO DEI TEST (10/12/2026).
// Si entra dalla pagina /login vera, con email e password dell'utente di
// prova. La verifica in due passaggi in questa copia è spenta
// (NEXT_PUBLIC_DUE_PASSAGGI=false), quindi dopo «Entra» si arriva a «/».
// La sessione si salva in e2e/.auth/<utente>.json e i test la riusano.
import { expect, type Browser, type Page } from "@playwright/test";
import { attendiSync } from "./attese";
import { fileSessione, password, UTENTI, type ChiaveUtente } from "./dati-prova";

export async function entra(page: Page, chi: ChiaveUtente) {
  await page.goto("/login");
  await page.getByLabel("Email").fill(UTENTI[chi].email);
  await page.getByLabel("Password").fill(password());
  await page.getByRole("button", { name: "Entra" }).click();
  await page.waitForURL((u) => !u.pathname.startsWith("/login"), { timeout: 60_000 });
  if (page.url().includes("/verifica"))
    throw new Error("Il CRM chiede ancora la verifica in due passaggi: NEXT_PUBLIC_DUE_PASSAGGI deve essere false.");
  if (page.url().includes("/reimposta-password"))
    throw new Error(`L'utente ${UTENTI[chi].id} deve cambiare la password: togliere cambia_password dagli app_metadata.`);
  await attendiSync(page);
  await expect(page).not.toHaveURL(/in-attesa/);
}

/** Un contesto nuovo con la sessione salvata di quell'utente. */
export async function contestoDi(browser: Browser, chi: ChiaveUtente) {
  const contesto = await browser.newContext({ storageState: fileSessione(chi) });
  const page = await contesto.newPage();
  return { contesto, page };
}
