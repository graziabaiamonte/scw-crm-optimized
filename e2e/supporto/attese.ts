// LE ATTESE DEI TEST (10/12/2026).
// Il CRM è «local-first»: la pagina lavora sui dati del browser e il motore
// di sincronizzazione li allinea col database. Prima di toccare qualcosa si
// aspetta la spia «● database collegato» nella barra laterale
// (app-shell.tsx), e dopo una mossa si interroga il database finché la riga
// cambia: la spinta parte subito, ma non c'è un contatore di quelle in volo.
import { expect, type Page } from "@playwright/test";
import { riga } from "./admin";

export function spia(page: Page) {
  // c'è anche una copia nella pagina: si guarda quella della barra laterale
  return page.getByRole("complementary").getByText(/database collegato/).first();
}

/** Apre un indirizzo del CRM e aspetta che i dati siano scesi. */
export async function apri(page: Page, indirizzo: string) {
  await page.goto(indirizzo);
  await attendiSync(page);
}

/**
 * Aspetta la spia verde. Al primo avvio di una scheda, se l'unione ha
 * cambiato i dati locali, accesso-vero.tsx ricarica la pagina UNA volta
 * subito dopo: se succede si aspetta di nuovo la spia.
 */
export async function attendiSync(page: Page) {
  await expect(spia(page)).toBeVisible({ timeout: 120_000 });
  let ricaricata = false;
  const segna = (f: unknown) => {
    if (f === page.mainFrame()) ricaricata = true;
  };
  page.on("framenavigated", segna);
  await page.waitForTimeout(1500);
  page.off("framenavigated", segna);
  if (ricaricata) {
    await page.waitForLoadState("domcontentloaded");
    await expect(spia(page)).toBeVisible({ timeout: 120_000 });
  }
}

/** Interroga il database finché la colonna della riga dà il valore atteso. */
export async function attendiColonna(
  tabella: string,
  id: string,
  colonna: string,
  verifica: (valore: unknown) => boolean,
  descrizione: string,
) {
  await expect
    .poll(
      async () => {
        const r = await riga(tabella, id);
        return r ? verifica(r[colonna]) : false;
      },
      { message: `${tabella}.${colonna} di ${id}: ${descrizione}`, timeout: 15_000, intervals: [500, 1000] },
    )
    .toBe(true);
}
