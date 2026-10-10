-- BLOCCO 82 — LE SCADENZE DI BASE DI UNA SRL (10/10/2026)
--
-- Richiesta dell'utente: caricare nello scadenziario le scadenze contabili
-- di una SRL (IVA trimestrale, 3 dipendenti, commercialista e affitto a
-- trimestre, assicurazione annuale) «per ora senza date e assegna tutto a
-- me, poi modifico io le date».
-- Quindi: frequenza 'da_definire' (stanno in «Da completare» finché non si
-- mette la regola), intestate a Stefano, con il periodo indicativo nelle note.
-- Id fissi: rilanciarlo non crea doppioni.
--
-- Scritto senza $$ e senza ; dentro i testi.

insert into public.scadenze_attivita
  (id, titolo, area, frequenza, responsabile_id, responsabile_nome, prova_richiesta, note, creato_da_id, creato_da_nome)
values
  ('base-srl-01', 'F24 ritenute IRPEF dipendenti e addizionali', 'Fisco e tasse', 'da_definire', 'ad042d22-211b-441a-830a-eeb24688daf0', 'Stefano Salerno', true, 'Ogni mese il 16 (agosto il 20) · cod. 1001 più addizionali regionali e comunali', 'ad042d22-211b-441a-830a-eeb24688daf0', 'Stefano Salerno'),
  ('base-srl-02', 'F24 contributi INPS dipendenti', 'Team', 'da_definire', 'ad042d22-211b-441a-830a-eeb24688daf0', 'Stefano Salerno', true, 'Ogni mese il 16 (agosto il 20)', 'ad042d22-211b-441a-830a-eeb24688daf0', 'Stefano Salerno'),
  ('base-srl-03', 'F24 ritenuta d''acconto professionisti', 'Commercialista', 'da_definire', 'ad042d22-211b-441a-830a-eeb24688daf0', 'Stefano Salerno', true, 'Il 16 del mese dopo il pagamento della fattura (commercialista e altri professionisti) · 20% · cod. 1040', 'ad042d22-211b-441a-830a-eeb24688daf0', 'Stefano Salerno'),
  ('base-srl-04', 'Ritenute e INPS Gestione Separata compenso amministratore', 'Fisco e tasse', 'da_definire', 'ad042d22-211b-441a-830a-eeb24688daf0', 'Stefano Salerno', true, 'Ogni mese il 16, solo se l''amministratore ha un compenso', 'ad042d22-211b-441a-830a-eeb24688daf0', 'Stefano Salerno'),
  ('base-srl-05', 'Stipendi e cedolini dipendenti', 'Team', 'da_definire', 'ad042d22-211b-441a-830a-eeb24688daf0', 'Stefano Salerno', true, 'Ogni mese, secondo il contratto (di solito entro il 27)', 'ad042d22-211b-441a-830a-eeb24688daf0', 'Stefano Salerno'),
  ('base-srl-06', 'UniEmens e Libro Unico', 'Team', 'da_definire', 'ad042d22-211b-441a-830a-eeb24688daf0', 'Stefano Salerno', false, 'Ogni mese, entro la fine del mese successivo · li prepara il consulente del lavoro', 'ad042d22-211b-441a-830a-eeb24688daf0', 'Stefano Salerno'),
  ('base-srl-07', 'IVA trimestrale', 'Fisco e tasse', 'da_definire', 'ad042d22-211b-441a-830a-eeb24688daf0', 'Stefano Salerno', true, '16 maggio, 20 agosto, 16 novembre, maggiorata dell''1% · il 4° trimestre va col saldo IVA di marzo', 'ad042d22-211b-441a-830a-eeb24688daf0', 'Stefano Salerno'),
  ('base-srl-08', 'LIPE comunicazione liquidazioni IVA', 'Commercialista', 'da_definire', 'ad042d22-211b-441a-830a-eeb24688daf0', 'Stefano Salerno', false, '31 maggio, 30 settembre, 30 novembre, fine febbraio · confermare le date col commercialista', 'ad042d22-211b-441a-830a-eeb24688daf0', 'Stefano Salerno'),
  ('base-srl-09', 'Imposta di bollo fatture elettroniche', 'Fisco e tasse', 'da_definire', 'ad042d22-211b-441a-830a-eeb24688daf0', 'Stefano Salerno', true, '31 maggio, 30 settembre, 30 novembre, 28 febbraio · sotto 5.000 euro si può rimandare al trimestre dopo', 'ad042d22-211b-441a-830a-eeb24688daf0', 'Stefano Salerno'),
  ('base-srl-10', 'Affitto ufficio', 'Fornitori', 'da_definire', 'ad042d22-211b-441a-830a-eeb24688daf0', 'Stefano Salerno', true, 'A trimestre, secondo il contratto (spesso anticipato: 1° gennaio, aprile, luglio, ottobre)', 'ad042d22-211b-441a-830a-eeb24688daf0', 'Stefano Salerno'),
  ('base-srl-11', 'Fattura commercialista', 'Commercialista', 'da_definire', 'ad042d22-211b-441a-830a-eeb24688daf0', 'Stefano Salerno', true, 'A trimestre · poi la sua ritenuta il 16 del mese dopo', 'ad042d22-211b-441a-830a-eeb24688daf0', 'Stefano Salerno'),
  ('base-srl-12', 'Rate INAIL', 'Team', 'da_definire', 'ad042d22-211b-441a-830a-eeb24688daf0', 'Stefano Salerno', true, '16 febbraio, 16 maggio, 20 agosto, 16 novembre · solo se il premio è pagato a rate', 'ad042d22-211b-441a-830a-eeb24688daf0', 'Stefano Salerno'),
  ('base-srl-13', 'INAIL autoliquidazione premio', 'Team', 'da_definire', 'ad042d22-211b-441a-830a-eeb24688daf0', 'Stefano Salerno', true, 'Ogni anno, 16 febbraio', 'ad042d22-211b-441a-830a-eeb24688daf0', 'Stefano Salerno'),
  ('base-srl-14', 'Saldo imposta sostitutiva rivalutazione TFR', 'Team', 'da_definire', 'ad042d22-211b-441a-830a-eeb24688daf0', 'Stefano Salerno', true, 'Ogni anno, 16 febbraio', 'ad042d22-211b-441a-830a-eeb24688daf0', 'Stefano Salerno'),
  ('base-srl-15', 'INAIL dichiarazione retribuzioni', 'Team', 'da_definire', 'ad042d22-211b-441a-830a-eeb24688daf0', 'Stefano Salerno', false, 'Ogni anno, 28 febbraio', 'ad042d22-211b-441a-830a-eeb24688daf0', 'Stefano Salerno'),
  ('base-srl-16', 'Saldo IVA annuale', 'Fisco e tasse', 'da_definire', 'ad042d22-211b-441a-830a-eeb24688daf0', 'Stefano Salerno', true, 'Ogni anno, 16 marzo (o 30 giugno con la maggiorazione)', 'ad042d22-211b-441a-830a-eeb24688daf0', 'Stefano Salerno'),
  ('base-srl-17', 'CU dipendenti e professionisti', 'Commercialista', 'da_definire', 'ad042d22-211b-441a-830a-eeb24688daf0', 'Stefano Salerno', false, 'Ogni anno, 16 marzo: consegna e invio CU dipendenti, consegna CU professionisti (invio entro il 31 ottobre)', 'ad042d22-211b-441a-830a-eeb24688daf0', 'Stefano Salerno'),
  ('base-srl-18', 'Tassa annuale libri sociali', 'Fisco e tasse', 'da_definire', 'ad042d22-211b-441a-830a-eeb24688daf0', 'Stefano Salerno', true, 'Ogni anno, 16 marzo · 309,87 euro · cod. 7085', 'ad042d22-211b-441a-830a-eeb24688daf0', 'Stefano Salerno'),
  ('base-srl-19', 'Dichiarazione IVA', 'Commercialista', 'da_definire', 'ad042d22-211b-441a-830a-eeb24688daf0', 'Stefano Salerno', false, 'Ogni anno, entro il 30 aprile', 'ad042d22-211b-441a-830a-eeb24688daf0', 'Stefano Salerno'),
  ('base-srl-20', 'Approvazione bilancio e deposito', 'Commercialista', 'da_definire', 'ad042d22-211b-441a-830a-eeb24688daf0', 'Stefano Salerno', false, 'Ogni anno, entro il 30 aprile (o 29 giugno se lo statuto lo prevede) · deposito al Registro Imprese entro 30 giorni', 'ad042d22-211b-441a-830a-eeb24688daf0', 'Stefano Salerno'),
  ('base-srl-21', 'IRES e IRAP saldo e 1° acconto, diritto camerale', 'Fisco e tasse', 'da_definire', 'ad042d22-211b-441a-830a-eeb24688daf0', 'Stefano Salerno', true, 'Ogni anno, 30 giugno (o 30 luglio con +0,4%)', 'ad042d22-211b-441a-830a-eeb24688daf0', 'Stefano Salerno'),
  ('base-srl-22', 'Conguagli 730 dipendenti', 'Team', 'da_definire', 'ad042d22-211b-441a-830a-eeb24688daf0', 'Stefano Salerno', false, 'Ogni anno, luglio e agosto, in busta paga', 'ad042d22-211b-441a-830a-eeb24688daf0', 'Stefano Salerno'),
  ('base-srl-23', 'Dichiarazione Redditi SC, IRAP e 770', 'Commercialista', 'da_definire', 'ad042d22-211b-441a-830a-eeb24688daf0', 'Stefano Salerno', false, 'Ogni anno, 31 ottobre', 'ad042d22-211b-441a-830a-eeb24688daf0', 'Stefano Salerno'),
  ('base-srl-24', 'IRES e IRAP 2° acconto', 'Fisco e tasse', 'da_definire', 'ad042d22-211b-441a-830a-eeb24688daf0', 'Stefano Salerno', true, 'Ogni anno, 30 novembre', 'ad042d22-211b-441a-830a-eeb24688daf0', 'Stefano Salerno'),
  ('base-srl-25', 'Acconto imposta sostitutiva TFR', 'Team', 'da_definire', 'ad042d22-211b-441a-830a-eeb24688daf0', 'Stefano Salerno', true, 'Ogni anno, 16 dicembre', 'ad042d22-211b-441a-830a-eeb24688daf0', 'Stefano Salerno'),
  ('base-srl-26', 'Acconto IVA', 'Fisco e tasse', 'da_definire', 'ad042d22-211b-441a-830a-eeb24688daf0', 'Stefano Salerno', true, 'Ogni anno, 27 dicembre', 'ad042d22-211b-441a-830a-eeb24688daf0', 'Stefano Salerno'),
  ('base-srl-27', 'Tredicesima dipendenti', 'Team', 'da_definire', 'ad042d22-211b-441a-830a-eeb24688daf0', 'Stefano Salerno', true, 'Ogni anno, dicembre · la 14ª a luglio se il contratto collettivo la prevede', 'ad042d22-211b-441a-830a-eeb24688daf0', 'Stefano Salerno'),
  ('base-srl-28', 'Assicurazione annuale', 'Assicurazioni e contratti', 'da_definire', 'ad042d22-211b-441a-830a-eeb24688daf0', 'Stefano Salerno', true, 'Ogni anno, alla scadenza della polizza · più l''RC auto se c''è un''auto aziendale', 'ad042d22-211b-441a-830a-eeb24688daf0', 'Stefano Salerno'),
  ('base-srl-29', 'Affitto: aggiornamento ISTAT e imposta di registro', 'Assicurazioni e contratti', 'da_definire', 'ad042d22-211b-441a-830a-eeb24688daf0', 'Stefano Salerno', true, 'Ogni anno, entro 30 giorni dalla ricorrenza del contratto · di solito divisa a metà col proprietario', 'ad042d22-211b-441a-830a-eeb24688daf0', 'Stefano Salerno'),
  ('base-srl-30', 'Sicurezza sul lavoro: medico competente, formazione, DVR', 'Team', 'da_definire', 'ad042d22-211b-441a-830a-eeb24688daf0', 'Stefano Salerno', false, 'Ogni anno', 'ad042d22-211b-441a-830a-eeb24688daf0', 'Stefano Salerno'),
  ('base-srl-31', 'Rinnovo firma digitale amministratore', 'Altro', 'da_definire', 'ad042d22-211b-441a-830a-eeb24688daf0', 'Stefano Salerno', false, 'Ogni 3 anni, alla scadenza del certificato', 'ad042d22-211b-441a-830a-eeb24688daf0', 'Stefano Salerno')
on conflict (id) do nothing;

-- controllo: devono essere 31
select count(*) as scadenze_base
from public.scadenze_attivita
where id like 'base-srl-%';
