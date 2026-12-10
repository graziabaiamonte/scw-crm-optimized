// PREPARAZIONE DEI TEST (10/12/2026).
// 1. toglie i dati rimasti da giri precedenti interrotti;
// 2. crea (o rimette a posto) i tre utenti di prova e il loro gruppo;
// 3. controlla che il database non chieda più il secondo passaggio (aal2);
// 4. crea i dati «E2E · …» del giro, con numeri noti;
// 5. entra con ciascun utente dalla pagina /login e salva la sessione.
import { test as setup, expect } from "@playwright/test";
import { createClient } from "@supabase/supabase-js";
import { writeFileSync, mkdirSync } from "node:fs";
import { admin, scrivi } from "./supporto/admin";
import { entra } from "./supporto/accesso";
import {
  CARTELLA_AUTH,
  GRUPPO_E2E,
  UTENTI,
  datiDelGiro,
  fileSessione,
  nuovoGiro,
  password,
  type ChiaveUtente,
  type DatiGiro,
} from "./supporto/dati-prova";
import { cancellaDatiDiProva } from "./supporto/pulizia-dati";

const adesso = () => new Date().toISOString();
const traGiorni = (n: number) => new Date(Date.now() + n * 86_400_000);
const soloData = (d: Date) => d.toLocaleDateString("sv-SE", { timeZone: "Europe/Rome" });

setup.describe.configure({ mode: "serial" });

setup("pulisce i giri precedenti", async () => {
  await cancellaDatiDiProva();
});

setup("utenti e gruppo di prova", async () => {
  const db = admin();
  const { data: elenco, error } = await db.auth.admin.listUsers({ perPage: 1000 });
  if (error) throw new Error(`Elenco utenti: ${error.message}`);
  for (const chi of Object.keys(UTENTI) as ChiaveUtente[]) {
    const u = UTENTI[chi];
    let authId = elenco.users.find((x) => x.email === u.email)?.id;
    if (authId) {
      const { error: e } = await db.auth.admin.updateUserById(authId, {
        password: password(),
        email_confirm: true,
        app_metadata: { cambia_password: false, cambia_password_dal: null },
      });
      if (e) throw new Error(`Aggiornamento di ${u.email}: ${e.message}`);
    } else {
      const { data, error: e } = await db.auth.admin.createUser({
        email: u.email,
        password: password(),
        email_confirm: true,
        app_metadata: { cambia_password: false },
      });
      if (e || !data.user) throw new Error(`Creazione di ${u.email}: ${e?.message}`);
      authId = data.user.id;
    }
    // il blocco 07 crea da solo una scheda «in attesa» (id = uuid) per ogni
    // nuovo account: si toglie, con la lapide, e si tiene quella e2e-…
    const { data: doppie } = await db.from("utenti").select("id").eq("auth_id", authId).neq("id", u.id);
    for (const { id } of doppie ?? []) {
      await scrivi("cancellati", [
        { id: `crm-team|${id}`, chiave: "crm-team", riga_id: id, quando: adesso(), chi_id: UTENTI.proprieta.id, chi_nome: "Test automatici" },
      ]);
      const { error: e } = await db.from("utenti").delete().eq("id", id);
      if (e) throw new Error(`Scheda automatica di ${u.email}: ${e.message}`);
    }
    await scrivi("utenti", [
      { id: u.id, auth_id: authId, nome: u.nome, email: u.email, ruolo: u.ruolo, accesso_totale: u.accessoTotale, stato: "attivo" },
    ]);
  }
  await scrivi("gruppi", [{ id: GRUPPO_E2E.id, nome: GRUPPO_E2E.nome, livello: GRUPPO_E2E.livello, padre_id: null }]);
  await scrivi("gruppo_membri", [{ gruppo_id: GRUPPO_E2E.id, utente_id: UTENTI.operativo.id }], "gruppo_id,utente_id");
});

setup("il database non chiede il secondo passaggio", async () => {
  // entrando con la sola password la sessione è «aal1»: se il blocco 67 è
  // ancora attivo, utente_corrente() risponde null e il CRM non vede dati
  const anon = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { error } = await anon.auth.signInWithPassword({ email: UTENTI.operativo.email, password: password() });
  expect(error, "login dell'operativo di prova").toBeNull();
  const { data, error: e } = await anon.rpc("utente_corrente");
  expect(e, "chiamata a utente_corrente()").toBeNull();
  expect(
    data,
    "Il database chiede ancora la verifica in due passaggi: lanciare a mano supabase/schema/67-indietro.sql nel SQL Editor del progetto di prova.",
  ).toBe(UTENTI.operativo.id);
  await anon.auth.signOut();
});

setup("dati del giro", async () => {
  const d = datiDelGiro(nuovoGiro());
  await creaDati(d);
});

for (const chi of Object.keys(UTENTI) as ChiaveUtente[]) {
  setup(`sessione di ${chi}`, async ({ browser }) => {
    const contesto = await browser.newContext();
    const page = await contesto.newPage();
    await entra(page, chi);
    // si tengono solo i cookie della sessione: i dati del CRM nel
    // localStorage li riscarica ogni test, così nessuno parte da una copia
    // vecchia che il motore proverebbe a rimandare su
    const stato = await contesto.storageState();
    mkdirSync(CARTELLA_AUTH, { recursive: true });
    writeFileSync(fileSessione(chi), JSON.stringify({ cookies: stato.cookies, origins: [] }));
    await contesto.close();
  });
}

async function creaDati(d: DatiGiro) {
  const firma = { creato_da_id: UTENTI.proprieta.id, creato_da_nome: UTENTI.proprieta.nome, creato_at: adesso() };
  const timbro = { aggiornato_at: adesso() };

  // ── Aziende (prima: gli altri le citano) ──
  await scrivi("aziende", [
    { id: d.capogruppo.id, nome: d.capogruppo.nome, azienda: d.capogruppo.nome, relazione: "cliente", ...firma, ...timbro },
    { id: d.figlia.id, nome: d.figlia.nome, azienda: d.figlia.nome, relazione: "cliente", membro_di_id: d.capogruppo.id, ...firma, ...timbro },
  ]);

  // ── Progetti con sezioni e step ──
  const progetto = (p: {
    id: string;
    titolo: string;
    cliente: string;
    aziendaId?: string;
    gruppoId?: string;
  }) => ({
    id: p.id,
    titolo: p.titolo,
    cliente_nome: p.cliente,
    azienda_id: p.aziendaId ?? null,
    capability: "marketing",
    priorita: "media",
    scadenza: traGiorni(10).toISOString(),
    stato: "da_fare",
    gruppo_id: p.gruppoId ?? null,
    gruppo_nome: p.gruppoId ? GRUPPO_E2E.nome : null,
    specializzazioni: [],
    assegnati_a: [],
    assegnati_nomi: [],
    fatto: false,
    ...firma,
    ...timbro,
  });
  await scrivi("progetti", [
    progetto({ ...d.progettoVisibile, gruppoId: GRUPPO_E2E.id }),
    progetto(d.progettoAltrui),
    progetto({ id: d.progettoCapo.id, titolo: d.progettoCapo.titolo, cliente: d.capogruppo.nome, aziendaId: d.capogruppo.id }),
    progetto({ id: d.progettoFiglia.id, titolo: d.progettoFiglia.titolo, cliente: d.figlia.nome, aziendaId: d.figlia.id }),
  ]);
  await scrivi("progetto_sezioni", [
    { id: d.progettoVisibile.sezione, progetto_id: d.progettoVisibile.id, nome: "Lavoro", bloccante: false, ordine: 0 },
    { id: d.progettoAltrui.sezione, progetto_id: d.progettoAltrui.id, nome: "Lavoro", bloccante: false, ordine: 0 },
    { id: d.progettoCapo.sezione, progetto_id: d.progettoCapo.id, nome: "Lavoro", bloccante: false, ordine: 0 },
    { id: d.progettoFiglia.sezione, progetto_id: d.progettoFiglia.id, nome: "Lavoro", bloccante: false, ordine: 0 },
  ]);
  const step = (id: string, sezione: string, ordine: number) => ({
    id,
    sezione_id: sezione,
    testo: `E2E · Passo ${ordine + 1}`,
    ordine,
    fatto: false,
  });
  await scrivi("progetto_step", [
    ...d.progettoVisibile.step.map((id, i) => step(id, d.progettoVisibile.sezione, i)),
    ...d.progettoAltrui.step.map((id, i) => step(id, d.progettoAltrui.sezione, i)),
    step(d.progettoCapo.step, d.progettoCapo.sezione, 0),
    step(d.progettoFiglia.step, d.progettoFiglia.sezione, 0),
  ]);

  // ── Compiti ──
  const compito = (id: string, titolo: string, chi: ChiaveUtente) => ({
    id,
    titolo,
    entro_data: soloData(traGiorni(3)),
    assegnato_a: UTENTI[chi].id,
    assegnato_nome: UTENTI[chi].nome,
    fatto: false,
    in_corso_dal: null,
    anche_a: [],
    anche_nomi: [],
    ...firma,
    ...timbro,
  });
  await scrivi("compiti", [
    compito(d.compitoMio.id, d.compitoMio.titolo, "operativo"),
    compito(d.compitoAltrui.id, d.compitoAltrui.titolo, "venditore"),
  ]);

  // ── Comunicazioni ──
  const ticket = (id: string, titolo: string, azienda?: { id: string; nome: string }) => ({
    id,
    titolo,
    stato: "aperto",
    priorita: "media",
    ambito: "generica",
    azienda_id: azienda?.id ?? null,
    azienda_nome: azienda?.nome ?? null,
    assegnati_a: [],
    agenda_ids: [],
    chiuso_at: null,
    creato_da_id: firma.creato_da_id,
    creato_da_nome: firma.creato_da_nome,
    creato_at: firma.creato_at,
  });
  await scrivi("ticket", [
    ticket(d.comunicazione.id, d.comunicazione.titolo),
    ticket(d.ticketCapo[0], "E2E · Richiesta capogruppo 1", d.capogruppo),
    ticket(d.ticketCapo[1], "E2E · Richiesta capogruppo 2", d.capogruppo),
    ticket(d.ticketFiglia, "E2E · Richiesta figlia", d.figlia),
  ]);

  // ── Preventivi, contratto, piano, report ──
  const preventivo = (id: string, azienda: { id: string; nome: string }, stato: string) => ({
    id,
    cliente: azienda.nome,
    azienda_id: azienda.id,
    stato,
    data: soloData(new Date()),
    ...firma,
    ...timbro,
  });
  await scrivi("preventivi", [
    preventivo(d.preventiviCapo[0], d.capogruppo, "accettato"),
    preventivo(d.preventiviCapo[1], d.capogruppo, "inviato"),
    preventivo(d.preventivoFiglia, d.figlia, "inviato"),
  ]);
  await scrivi("contratti", [
    {
      id: d.contrattoCapo,
      azienda_id: d.capogruppo.id,
      cliente_nome: d.capogruppo.nome,
      oggetto: "E2E · Contratto annuale",
      data_inizio: soloData(new Date()),
      durata_mesi: 12,
      data_scadenza: soloData(traGiorni(365)),
      stato: "attivo",
      creato_at: firma.creato_at,
      ...timbro,
    },
  ]);
  const mese = soloData(new Date()).slice(0, 7);
  await scrivi("piani", [
    // ogni piano appartiene a un giro (progetto_id obbligatorio)
    { id: d.pianoCapo, progetto_id: d.progettoCapo.id, azienda_id: d.capogruppo.id, cliente_nome: d.capogruppo.nome, servizio_nome: "E2E · Social", mese, stato: "bozza", ...firma, ...timbro },
  ]);
  await scrivi("report_mensili", [
    { id: d.reportCapo, azienda_id: d.capogruppo.id, azienda_nome: d.capogruppo.nome, mese, stato: "bozza", ...firma, ...timbro },
  ]);

  // ── La notifica con il vecchio link /vendita/<id> ──
  await scrivi("notifiche", [
    {
      id: d.notifica,
      tipo: "nota",
      testo: "E2E · Aperta la scheda della capogruppo",
      da_nome: "Test automatici",
      per_ids: Object.values(UTENTI).map((u) => u.id),
      letto_da: [],
      href: `/vendita/${d.capogruppo.id}`,
      creato_at: adesso(),
    },
  ]);
}
