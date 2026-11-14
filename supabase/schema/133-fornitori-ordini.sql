-- ═══════════════════════════════════════════════════════════════════════
-- BLOCCO 133 — I FORNITORI DEGLI ORDINI (14/11/2026)
--
-- Le anagrafiche dei fornitori prese dai vecchi ordini cartacei «FSW»
-- (0028, 0032, 0034, 0044) e dai dati mandati dall'utente, controllate da
-- lui prima di caricarle. Vanno in Aziende con la zona «Fornitore».
--   · 6 fornitori nuovi
--   · Zapinformatica c'era già (creata da Simone il 23/09): si riempiono
--     SOLO i campi vuoti, niente di quello che c'è viene cambiato
-- Partite IVA scritte senza «IT» davanti (la nazione è in sede_nazione).
--
-- Si può lanciare due volte: non raddoppia niente.
-- Scritto senza $$ e senza ; dentro i testi.
-- ═══════════════════════════════════════════════════════════════════════

-- 1. Gabriele Gerbo (ordine FSW 0032 del 31/07/2025)
insert into public.aziende (id, nome, azienda, email, tipo, relazione, stage, partita_iva, codice_fiscale, sede_via, sede_citta, sede_provincia, sede_nazione, creato_da_id, creato_da_nome, assegnati_a, creato_at, aggiornato_at)
values ('d737f200-3caa-42d2-8257-d482725a1574', '', 'Gabriele Gerbo', 'info@gabrielegerbo.it', 'lead', 'fornitore', 'nuovo', '01718680059', 'GRBGRL91L16A479G', 'Via J. Vercellone 1, int. 2', 'San Damiano d''Asti', 'AT', 'IT', 'ad042d22-211b-441a-830a-eeb24688daf0', 'Stefano Salerno', '{ad042d22-211b-441a-830a-eeb24688daf0}', now(), now())
on conflict (id) do nothing;

-- 2. Emanuele Francati (ordine FSW 0034 del 04/02/2025)
insert into public.aziende (id, nome, azienda, email, tipo, relazione, stage, partita_iva, codice_fiscale, codice_sdi, sede_via, sede_cap, sede_citta, sede_provincia, sede_nazione, creato_da_id, creato_da_nome, assegnati_a, creato_at, aggiornato_at)
values ('60f19153-055d-4c8b-8857-23026fde972c', '', 'Emanuele Francati', 'emanuele.francati@gmail.com', 'lead', 'fornitore', 'nuovo', '16471611000', 'FRNMNL92B13H501O', 'T9K4ZHO', 'Via Francesco Donati 169, Sc. UN, int. 4', '00126', 'Roma', 'RM', 'IT', 'ad042d22-211b-441a-830a-eeb24688daf0', 'Stefano Salerno', '{ad042d22-211b-441a-830a-eeb24688daf0}', now(), now())
on conflict (id) do nothing;

-- 3. Francesco Delio (ordine FSW 0028 del 03/03/2025)
insert into public.aziende (id, nome, azienda, tipo, relazione, stage, partita_iva, codice_fiscale, pec_fatturazione, sede_via, sede_citta, sede_provincia, sede_nazione, creato_da_id, creato_da_nome, assegnati_a, creato_at, aggiornato_at)
values ('475c5a0d-f87c-4977-9d68-8a4dc5d87563', '', 'Francesco Delio', 'lead', 'fornitore', 'nuovo', '12184820012', 'DLEFNC62C11D086A', 'francescodelio@pec.it', 'Via Fratelli Macario 62/3', 'Rivoli', 'TO', 'IT', 'ad042d22-211b-441a-830a-eeb24688daf0', 'Stefano Salerno', '{ad042d22-211b-441a-830a-eeb24688daf0}', now(), now())
on conflict (id) do nothing;

-- 4. Lucio Laugelli (ordine FSW 0044 del 21/07/2026)
insert into public.aziende (id, nome, azienda, tipo, relazione, stage, partita_iva, codice_fiscale, sede_via, sede_nazione, creato_da_id, creato_da_nome, assegnati_a, creato_at, aggiornato_at)
values ('ae52f798-78bc-42c9-81f7-0abdff0279ba', '', 'Lucio Laugelli', 'lead', 'fornitore', 'nuovo', '02434410060', 'LGLLCU87P26A182F', 'Via Legnano 2', 'IT', 'ad042d22-211b-441a-830a-eeb24688daf0', 'Stefano Salerno', '{ad042d22-211b-441a-830a-eeb24688daf0}', now(), now())
on conflict (id) do nothing;

-- 5. Doc Servizi Soc. Coop. (ordine FSW 0034 del 04/02/2025)
insert into public.aziende (id, nome, azienda, tipo, relazione, stage, partita_iva, codice_fiscale, sede_via, sede_cap, sede_citta, sede_provincia, sede_nazione, iban, creato_da_id, creato_da_nome, assegnati_a, creato_at, aggiornato_at)
values ('b570c041-4c13-42df-857b-f64bace0b9f1', '', 'Doc Servizi Soc. Coop.', 'lead', 'fornitore', 'nuovo', '02198100238', '02198100238', 'Via L. Pirandello 317B', '37138', 'Verona', 'VR', 'IT', 'IT14U0503411751000000080253', 'ad042d22-211b-441a-830a-eeb24688daf0', 'Stefano Salerno', '{ad042d22-211b-441a-830a-eeb24688daf0}', now(), now())
on conflict (id) do nothing;

-- 6. Lingam di Marco Romano (il codice fiscale era coperto da asterischi: resta vuoto)
insert into public.aziende (id, nome, azienda, tipo, relazione, stage, partita_iva, pec_fatturazione, sede_via, sede_cap, sede_citta, sede_provincia, sede_nazione, note, creato_da_id, creato_da_nome, assegnati_a, creato_at, aggiornato_at)
values ('63b431aa-b4fc-4a0f-bc41-7edfb24e51c6', 'Marco Romano', 'Lingam di Marco Romano', 'lead', 'fornitore', 'nuovo', '02589670047', 'marco.romano@archiworldpec.it', 'Frazione Fornaci Vallera 117', '12023', 'Caraglio', 'CN', 'IT', 'REA 271397', 'ad042d22-211b-441a-830a-eeb24688daf0', 'Stefano Salerno', '{ad042d22-211b-441a-830a-eeb24688daf0}', now(), now())
on conflict (id) do nothing;

-- 7. Zapinformatica (c'era già): solo i campi vuoti
update public.aziende set
  partita_iva = coalesce(partita_iva, '02658150061'),
  codice_fiscale = coalesce(codice_fiscale, 'MRTGRL95L06A479A'),
  email = coalesce(email, 'info@zapinformatica.it'),
  sede_via = coalesce(sede_via, 'Via Don Giovanni Minzoni 12'),
  sede_cap = coalesce(sede_cap, '15121'),
  sede_citta = coalesce(sede_citta, 'Alessandria'),
  sede_provincia = coalesce(sede_provincia, 'AL'),
  sede_nazione = coalesce(sede_nazione, 'IT'),
  note = coalesce(note, 'Ragione sociale: Zapi Informatica di Mortara Gabriele. Regime fiscale RF01 ordinario.'),
  aggiornato_at = now()
where id = '1394807e-740c-4cf3-8672-f0d9301e73e8';

-- Controllo: 7 fornitori con la partita IVA
select azienda, relazione, partita_iva, sede_citta
from public.aziende
where id in ('d737f200-3caa-42d2-8257-d482725a1574', '60f19153-055d-4c8b-8857-23026fde972c', '475c5a0d-f87c-4977-9d68-8a4dc5d87563', 'ae52f798-78bc-42c9-81f7-0abdff0279ba', 'b570c041-4c13-42df-857b-f64bace0b9f1', '63b431aa-b4fc-4a0f-bc41-7edfb24e51c6', '1394807e-740c-4cf3-8672-f0d9301e73e8')
order by azienda;
