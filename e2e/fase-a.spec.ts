// VERIFICA A-V — LA BACHECA (10/12/2026).
// Cosa chiede la checklist (_plan/piano-sviluppo-checklist.md, A-V):
// spostare una card per tipo e controllare sul database progetti.stato,
// compiti.in_corso_dal e ticket.stato; Sveglia e Calendario coerenti; un
// operativo vede solo i suoi compiti e i progetti che vede nella Sveglia.
//
// Due cose che il codice NON mostra, e che quindi qui non si cercano:
//  · la Sveglia non scrive lo stato del progetto: si controlla che ci sia
//    (aperto) o non ci sia più (completato);
//  · il Calendario non mostra «in corso» di un compito: si controlla lo
//    stato del PROGETTO nella select «Stato task» della sua scheda.
import { test, expect, type Page, type BrowserContext } from "@playwright/test";
import { admin } from "./supporto/admin";
import { contestoDi } from "./supporto/accesso";
import { apri, attendiColonna } from "./supporto/attese";
import { datiDelGiro, giroCorrente, type DatiGiro } from "./supporto/dati-prova";

type Colonna = "Da fare" | "In corso" | "Fatto";

const colonna = (page: Page, nome: Colonna) => page.getByRole("region", { name: nome });
const card = (page: Page, nome: Colonna, titolo: string) =>
  colonna(page, nome).locator("div[draggable]", { hasText: titolo });

/**
 * Trascina una card in un'altra colonna come farebbe una mano: si afferra,
 * ci si muove di poco, poi si va a passi fino al centro della colonna.
 * (10/12/2026) Con `dragTo` il test falliva a caso: prendeva le coordinate
 * mentre la pagina si stava ancora assestando e afferrava la card di
 * un'altra colonna. Nell'app il trascinamento funzionava.
 */
async function trascina(page: Page, da: Colonna, titolo: string, verso: Colonna) {
  const sorgente = card(page, da, titolo);
  await sorgente.scrollIntoViewIfNeeded();
  const a = (await sorgente.boundingBox())!;
  await page.mouse.move(a.x + a.width / 2, a.y + a.height / 2);
  await page.mouse.down();
  await page.mouse.move(a.x + a.width / 2 + 8, a.y + a.height / 2 + 8, { steps: 4 });
  const z = (await colonna(page, verso).boundingBox())!;
  await page.mouse.move(z.x + z.width / 2, z.y + Math.min(z.height / 2, 200), { steps: 12 });
  await page.mouse.up();
}

/** «⋯ Sposta in…» della card, poi la voce del menu. */
async function sposta(page: Page, da: Colonna, titolo: string, voce: string) {
  await card(page, da, titolo).getByRole("button", { name: "Sposta in…" }).click();
  await page.getByRole("menu").getByRole("menuitem", { name: voce, exact: true }).click();
}

/** Apre la Sveglia, cerca il cliente di prova e legge quanti progetti trova. */
async function progettiNellaSveglia(page: Page, cliente: string): Promise<string> {
  await page.getByRole("button", { name: "Progetti da fare" }).click();
  await page.getByPlaceholder("Cerca un cliente, un preventivo o un servizio").fill(cliente);
  const esito = page.getByText(/progett[oi] trovat[oi]|Nessun progetto trovato/);
  await expect(esito).toBeVisible();
  const testo = (await esito.textContent()) ?? "";
  await page.getByRole("button", { name: "Chiudi", exact: true }).click();
  return testo;
}

test.describe.serial("A-V · Bacheca (Proprietà)", () => {
  let d: DatiGiro;
  let contesto: BrowserContext;
  let page: Page;

  test.beforeAll(async ({ browser }) => {
    d = datiDelGiro(giroCorrente());
    ({ contesto, page } = await contestoDi(browser, "proprieta"));
    // il filtro testo tiene in vista solo le card di prova (le colonne
    // mostrano al massimo 50 card e il database di prova ne ha centinaia)
    await apri(page, "/bacheca?q=E2E");
  });

  test.afterAll(async () => {
    await contesto.close();
  });

  test("progetto: Da fare → In corso dal menu, uguale nel Calendario", async () => {
    const p = d.progettoVisibile;
    expect(await progettiNellaSveglia(page, p.cliente)).toMatch(/^2 progetti trovati/);

    await sposta(page, "Da fare", p.titolo, "In corso");
    await expect(card(page, "In corso", p.titolo)).toBeVisible();
    await attendiColonna("progetti", p.id, "stato", (v) => v === "in_corso", "deve diventare in_corso");

    // il Calendario apre la scheda del progetto (ha una scadenza) con lo stesso stato
    const cal = await contesto.newPage();
    await apri(cal, `/calendario?apri=l-${p.id}`);
    await expect(cal.getByLabel("Stato task")).toHaveValue("in_corso");
    await cal.close();
  });

  test("progetto: verso Fatto chiede conferma e sparisce dalla Sveglia", async () => {
    const p = d.progettoVisibile;
    await sposta(page, "In corso", p.titolo, "Fatto");
    const finestra = page.getByRole("dialog", { name: "Spostare la card?" });
    await expect(finestra).toContainText("2 step aperti su 2");
    await finestra.getByRole("button", { name: "Sì, sposta" }).click();

    await expect(card(page, "Fatto", p.titolo)).toBeVisible();
    await attendiColonna("progetti", p.id, "stato", (v) => v === "completato", "deve diventare completato");
    // resta solo «Progetto altrui»: i chiusi la Sveglia non li mostra
    expect(await progettiNellaSveglia(page, p.cliente)).toMatch(/^1 progetto trovato/);
  });

  test("progetto: riaperto, segnale ⛔ e rifiuto verso Da fare con step spuntati", async () => {
    const p = d.progettoVisibile;
    await sposta(page, "Fatto", p.titolo, "In corso");
    await attendiColonna("progetti", p.id, "stato", (v) => v === "in_corso", "torna in_corso");

    await sposta(page, "In corso", p.titolo, "⛔ Bloccato");
    await expect(card(page, "In corso", p.titolo)).toContainText("⛔ Bloccato");
    await attendiColonna("progetti", p.id, "stato", (v) => v === "bloccato", "deve diventare bloccato");

    await sposta(page, "In corso", p.titolo, "Togli il segnale");
    await attendiColonna("progetti", p.id, "stato", (v) => v === "in_corso", "senza segnale torna in_corso");
    await expect(card(page, "In corso", p.titolo)).not.toContainText("⛔ Bloccato");

    // uno step spuntato «da un collega» (sul database, con il timbro più
    // recente così l'unione lo prende), poi verso Da fare: deve rifiutare
    const db = admin();
    await db.from("progetto_step").update({ fatto: true, fatto_at: new Date().toISOString() }).eq("id", p.step[0]);
    await db.from("progetti").update({ aggiornato_at: new Date().toISOString() }).eq("id", p.id);
    await apri(page, "/bacheca?q=E2E");

    await sposta(page, "In corso", p.titolo, "Da fare");
    const rifiuto = page.getByRole("dialog", { name: "Non si può spostare da qui" });
    await expect(rifiuto).toBeVisible();
    await rifiuto.getByRole("button", { name: "Ho capito" }).click();
    await expect(card(page, "In corso", p.titolo)).toBeVisible();
    await attendiColonna("progetti", p.id, "stato", (v) => v === "in_corso", "il rifiuto non cambia lo stato");
  });

  // (10/12/2026) il clic sulla card progetto apre il popup con le sezioni
  // (le macrotask) e i loro step; la sezione si chiude e si riapre, Esc chiude
  test("progetto: il clic apre il popup con sezioni e step", async () => {
    const p = d.progettoVisibile;
    await card(page, "In corso", p.titolo).getByRole("button", { name: p.titolo }).click();
    const popup = page.getByRole("dialog", { name: p.titolo });
    await expect(popup).toBeVisible();
    // il test prima ha spuntato il primo dei due step
    await expect(popup).toContainText("1 di 2");
    const sezione = popup.getByRole("button", { name: /1\. Lavoro/ });
    await expect(sezione).toHaveAttribute("aria-expanded", "true");
    await expect(popup.getByText("E2E · Passo 2")).toBeVisible();
    await sezione.click();
    await expect(popup.getByText("E2E · Passo 2")).toHaveCount(0);
    await sezione.click();
    await expect(popup.getByText("E2E · Passo 2")).toBeVisible();
    await expect(popup.getByRole("button", { name: "Apri nella sveglia" })).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(popup).toHaveCount(0);
  });

  test("compito: trascinato in In corso, riportato in Da fare, verso Fatto apre il calendario", async () => {
    const c = d.compitoMio;
    await trascina(page, "Da fare", c.titolo, "In corso");
    await expect(card(page, "In corso", c.titolo)).toBeVisible();
    await attendiColonna("compiti", c.id, "in_corso_dal", (v) => !!v, "deve avere una data");

    await sposta(page, "In corso", c.titolo, "Da fare");
    await expect(card(page, "Da fare", c.titolo)).toBeVisible();
    await attendiColonna("compiti", c.id, "in_corso_dal", (v) => v == null, "deve tornare vuoto");

    await sposta(page, "Da fare", c.titolo, "Fatto");
    const finestra = page.getByRole("dialog", { name: "Si fa da un'altra pagina" });
    await finestra.getByRole("button", { name: "Apri il calendario" }).click();
    await expect(page).toHaveURL(new RegExp(`/calendario\\?apri=cp-${c.id}`));
    await apri(page, "/bacheca?q=E2E");
  });

  test("comunicazione: In corso e Fatto cambiano ticket.stato", async () => {
    const t = d.comunicazione;
    await sposta(page, "Da fare", t.titolo, "In corso");
    await attendiColonna("ticket", t.id, "stato", (v) => v === "in_lavorazione", "deve diventare in_lavorazione");

    await sposta(page, "In corso", t.titolo, "Fatto");
    await expect(card(page, "Fatto", t.titolo)).toBeVisible();
    await attendiColonna("ticket", t.id, "stato", (v) => v === "chiuso", "deve diventare chiuso");
    await attendiColonna("ticket", t.id, "chiuso_at", (v) => !!v, "deve avere la data di chiusura");
  });

  // (10/12/2026) 10 card alla volta: senza filtri il database di prova ne ha
  // centinaia, la colonna ne mostra 10 e «Mostra altre» ne aggiunge 10
  test("colonne: 10 card alla volta con «Mostra altre»", async () => {
    await apri(page, "/bacheca");
    const daFare = colonna(page, "Da fare");
    const carte = daFare.locator("div[draggable]");
    await expect(carte.first()).toBeVisible();
    const totale = Number(await daFare.locator("header span").last().textContent());
    test.skip(totale <= 10, "servono più di 10 card in Da fare");
    await expect(carte).toHaveCount(10);
    await daFare.getByRole("button", { name: /^Mostra altre/ }).click();
    await expect(carte).toHaveCount(Math.min(20, totale));
    await apri(page, "/bacheca?q=E2E");
  });
});

test.describe("A-V · Bacheca (operativo, secondo browser)", () => {
  test("vede solo i suoi compiti e gli stessi progetti della Sveglia", async ({ browser }) => {
    const d = datiDelGiro(giroCorrente());
    const { contesto, page } = await contestoDi(browser, "operativo");
    await apri(page, "/bacheca");

    await expect(page.locator("div[draggable]", { hasText: d.compitoMio.titolo })).toBeVisible();
    await expect(page.locator("div[draggable]", { hasText: d.compitoAltrui.titolo })).toHaveCount(0);
    await expect(page.locator("div[draggable]", { hasText: d.progettoAltrui.titolo })).toHaveCount(0);
    // la mossa della Proprietà è arrivata anche qui (stato in_corso)
    await expect(card(page, "In corso", d.progettoVisibile.titolo)).toBeVisible();

    // i progetti aperti della Bacheca sono quelli della Sveglia
    const aperti = page
      .locator('section[aria-label="Da fare"], section[aria-label="In corso"]')
      .locator("div[draggable]", { hasText: "Progetto" })
      .filter({ has: page.getByText("Progetto", { exact: true }) });
    const nBacheca = await aperti.count();
    await page.getByRole("button", { name: "Progetti da fare" }).click();
    const intestazione = page.getByText("Progetti da fare", { exact: false }).locator("span").first();
    await expect(intestazione).toHaveText(String(nBacheca));
    await contesto.close();
  });
});
