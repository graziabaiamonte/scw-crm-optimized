// VERIFICA B-V — LA SCHEDA CLIENTE (10/12/2026).
// Cosa chiede la checklist (B-V): numeri delle schede = pannello Relazioni;
// i vecchi link /vendita/<id> da notifiche e Ctrl+K si aprono; l'economia è
// nascosta a operativo e venditore; con «società del gruppo» i numeri
// salgono.
//
// Il pannello Relazioni non conta tutto come le schede, e qui se ne tiene
// conto: «Preventivi e contratti» = Preventivi + contratti, «Piani e
// report» = Piani mensili + report mensili, e il pannello non segue mai
// l'interruttore del gruppo (pannello-relazioni.tsx, conGruppo = false).
import { test, expect, type Locator, type Page } from "@playwright/test";
import { contestoDi } from "./supporto/accesso";
import { apri } from "./supporto/attese";
import { ATTESI, datiDelGiro, giroCorrente } from "./supporto/dati-prova";

const numero = async (l: Locator) => Number(((await l.textContent()) ?? "").trim());

/** Il numero accanto al nome della scheda (nessuna scheda = null). */
async function numeroScheda(page: Page, nome: string): Promise<number | null> {
  const linguetta = page
    .locator('nav[aria-label="Schede del cliente"] button')
    .filter({ hasText: new RegExp(`^${nome}\\d*$`) });
  if ((await linguetta.count()) === 0) return null;
  return numero(linguetta.locator("span"));
}

/** Il numero di una voce del pannello Relazioni (voce assente = 0). */
async function numeroPannello(page: Page, voce: string): Promise<number> {
  const pannello = page.locator("aside").filter({ hasText: "Relazioni" });
  const riga = pannello.locator("button").filter({ has: page.locator("span", { hasText: new RegExp(`^${voce}$`) }) });
  if ((await riga.count()) === 0) return 0;
  return numero(riga.locator("span").nth(1));
}

async function leggiTutto(page: Page) {
  return {
    progetti: await numeroScheda(page, "Progetti"),
    preventiviEContratti: await numeroScheda(page, "Preventivi e contratti"),
    pianiEReport: await numeroScheda(page, "Piani e report"),
    comunicazioni: await numeroScheda(page, "Comunicazioni"),
    documenti: await numeroScheda(page, "Documenti"),
    pannello: {
      progetti: await numeroPannello(page, "Progetti"),
      preventivi: await numeroPannello(page, "Preventivi"),
      piani: await numeroPannello(page, "Piani mensili"),
      comunicazioni: await numeroPannello(page, "Comunicazioni"),
      documenti: await numeroPannello(page, "Documenti"),
    },
  };
}

test.describe.serial("B-V · Scheda cliente (Proprietà)", () => {
  test("i numeri delle schede coincidono con il pannello Relazioni", async ({ browser }) => {
    const d = datiDelGiro(giroCorrente());
    const { contesto, page } = await contestoDi(browser, "proprieta");
    await apri(page, `/vendita/${d.capogruppo.id}`);
    await expect(page.getByRole("heading", { level: 1 })).toContainText(d.capogruppo.nome);
    await expect(page.locator("aside").filter({ hasText: "Relazioni" })).toBeVisible();

    const n = await leggiTutto(page);
    const a = ATTESI.senzaGruppo;
    // le schede contro il pannello
    expect(n.progetti, "Progetti").toBe(n.pannello.progetti);
    expect(n.comunicazioni, "Comunicazioni").toBe(n.pannello.comunicazioni);
    expect(n.preventiviEContratti, "Preventivi e contratti").toBe(n.pannello.preventivi + a.contratti);
    expect(n.pianiEReport, "Piani e report").toBe(n.pannello.piani + a.report);
    expect(n.documenti, "Documenti").toBe(n.pannello.documenti);
    // e i numeri attesi dai dati di prova
    expect(n.progetti).toBe(a.progetti);
    expect(n.preventiviEContratti).toBe(a.preventivi + a.contratti);
    expect(n.pianiEReport).toBe(a.piani + a.report);
    expect(n.comunicazioni).toBe(a.comunicazioni);

    // con le società del gruppo i numeri salgono, il pannello no
    await page.getByLabel("Includi le società del gruppo").check();
    await expect(page).toHaveURL(/gruppo=1/);
    await expect(page.getByText("2 aziende")).toBeVisible();
    const g = ATTESI.conGruppo;
    await expect.poll(() => numeroScheda(page, "Progetti")).toBe(g.progetti);
    const ng = await leggiTutto(page);
    expect(ng.preventiviEContratti).toBe(g.preventivi + g.contratti);
    expect(ng.comunicazioni).toBe(g.comunicazioni);
    expect(ng.pannello).toEqual(n.pannello);

    // Economia visibile alla Proprietà (scheda Panoramica, la prima per tutte le aziende)
    await apri(page, `/vendita/${d.capogruppo.id}?scheda=panoramica`);
    await expect(page.getByText("Preventivi accettati")).toBeVisible();
    await contesto.close();
  });

  test("i vecchi link /vendita/<id> si aprono: notifica, Ctrl+K e indirizzo diretto", async ({ browser }) => {
    const d = datiDelGiro(giroCorrente());
    const { contesto, page } = await contestoDi(browser, "proprieta");
    const titolo = page.getByRole("heading", { level: 1 });

    // dalla notifica
    await apri(page, "/");
    await page.getByRole("button", { name: "Notifiche", exact: true }).click();
    await page.locator(`a[href="/vendita/${d.capogruppo.id}"]`, { hasText: "Dettagli" }).first().click();
    await expect(page).toHaveURL(new RegExp(`/vendita/${d.capogruppo.id}`));
    await expect(titolo).toContainText(d.capogruppo.nome);

    // da Ctrl+K
    await apri(page, "/");
    await page.keyboard.press("Control+k");
    await page.getByPlaceholder("Cerca azienda, contatto, preventivo, progetto…").fill("E2E · Capo");
    await page.getByRole("link", { name: new RegExp(d.capogruppo.nome) }).first().click();
    await expect(page).toHaveURL(new RegExp(`/vendita/${d.capogruppo.id}`));
    await expect(titolo).toContainText(d.capogruppo.nome);

    // indirizzo diretto con scheda e ritorno: il ritorno resta
    await apri(page, `/vendita/${d.capogruppo.id}?scheda=progetti&ritorno=%2Faziende`);
    await expect(
      page.locator('nav[aria-label="Schede del cliente"] button[aria-current="page"]'),
    ).toHaveText(/^Progetti/);
    await expect(page).toHaveURL(/ritorno=/);

    // (10/12/2026) si parte sempre dalla Panoramica; la vecchia schermata
    // è «Anagrafica», la seconda, e i vecchi link ?scheda=dati aprono lei
    const schede = page.locator('nav[aria-label="Schede del cliente"] button');
    const attiva = page.locator('nav[aria-label="Schede del cliente"] button[aria-current="page"]');
    await apri(page, `/vendita/${d.capogruppo.id}`);
    await expect(attiva).toHaveText(/^Panoramica/);
    await expect(schede.nth(1)).toHaveText(/^Anagrafica/);
    await apri(page, `/vendita/${d.capogruppo.id}?scheda=dati`);
    await expect(attiva).toHaveText(/^Anagrafica/);
    await contesto.close();
  });
});

test.describe("B-V · Economia nascosta", () => {
  test("il venditore vede il riquadro bloccato", async ({ browser }) => {
    const d = datiDelGiro(giroCorrente());
    const { contesto, page } = await contestoDi(browser, "venditore");
    await apri(page, `/vendita/${d.capogruppo.id}?scheda=panoramica`);
    await expect(page.getByText("Visibile solo ad Amministrazione e Proprietà")).toBeVisible();
    await expect(page.getByText("Preventivi accettati")).toHaveCount(0);
    await contesto.close();
  });

  test("l'operativo vede solo Panoramica, Attività e Progetti, senza economia", async ({ browser }) => {
    const d = datiDelGiro(giroCorrente());
    const { contesto, page } = await contestoDi(browser, "operativo");
    await apri(page, `/vendita/${d.capogruppo.id}`);
    const schede = page.locator('nav[aria-label="Schede del cliente"] button');
    await expect(schede).toHaveCount(3);
    await expect(schede.nth(0)).toHaveText(/^Panoramica/);
    await expect(schede.nth(1)).toHaveText(/^Attività/);
    await expect(schede.nth(2)).toHaveText(/^Progetti/);
    await expect(page.getByText("sono per chi ha la sezione Aziende")).toBeVisible();
    await expect(page.getByText("Visibile solo ad Amministrazione e Proprietà")).toBeVisible();
    await expect(page.getByText("Preventivi accettati")).toHaveCount(0);
    await contesto.close();
  });
});
