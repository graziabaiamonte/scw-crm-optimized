-- 154 · Aggancio delle ultime cartelle SharePoint alle aziende (28/11/2026)
-- In «Progetti Attivi» (sito Dati Clienti) tre cartelle di clienti non erano
-- collegate alla loro azienda nel CRM. Il CRM trova le cartelle col CODICE
-- (cartella_sp_id), non col nome: una volta collegate, i percorsi (Brief e
-- Report, Documenti, contenuti dei piani) si trovano sempre.

update public.aziende set cartella_sp_id = '014UHEA2NEXE2KPYTQB5D3FD2VSV5357FC', cartella_sp_nome = 'Studio Lalibela', cartella_sp_url = 'https://scalaweborg.sharepoint.com/sites/DatiClienti/Progetti%20Attivi/Studio%20Lalibela', aggiornato_at = now() where id = '33f7806b-6923-4125-bf69-a15903c0af8b';

update public.aziende set cartella_sp_id = '014UHEA2OCAHZIVUA6RJEYNSSDIDU6UOTY', cartella_sp_nome = 'TUNON', cartella_sp_url = 'https://scalaweborg.sharepoint.com/sites/DatiClienti/Progetti%20Attivi/TUNON', aggiornato_at = now() where id = 'd648ccee-a636-432e-b8d2-1a459f99bb3f';

update public.aziende set cartella_sp_id = '014UHEA2LPQKZCIIT5VFCL4CVIHCBFDMAM', cartella_sp_nome = 'Alba', cartella_sp_url = 'https://scalaweborg.sharepoint.com/sites/DatiClienti/Progetti%20Attivi/Alba', aggiornato_at = now() where id = '1b368644-dd11-42dc-9bda-7707706778da';

-- Controllo: attese 3 righe con la cartella
select azienda, cartella_sp_nome from public.aziende where id in ('33f7806b-6923-4125-bf69-a15903c0af8b', 'd648ccee-a636-432e-b8d2-1a459f99bb3f', '1b368644-dd11-42dc-9bda-7707706778da');
