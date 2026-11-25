-- BLOCCO 147 — NEWSLETTER: TUTTI «ISCRITTO» (25/11/2026)
--
-- Richiesta dell utente: in aziende e contatti il campo Newsletter su
-- «Iscritto» per tutti, così dal CRM si vedono già tutti nelle newsletter,
-- e ogni scheda nuova nasce già iscritta.
-- Si toccano SOLO le schede senza nessuna scelta (campo vuoto): chi è
-- «Non iscritto» o «Disiscritto» resta com è. Origine «import», data oggi.
-- In più il valore di partenza della colonna diventa «si».
-- Scritto senza $$ e senza ; dentro i testi.

update public.aziende set consenso_newsletter = 'si', consenso_data = now(), consenso_origine = 'import', aggiornato_at = now() where consenso_newsletter is null;
update public.contatti set consenso_newsletter = 'si', consenso_data = now(), consenso_origine = 'import', aggiornato_at = now() where consenso_newsletter is null;

alter table public.aziende alter column consenso_newsletter set default 'si';
alter table public.contatti alter column consenso_newsletter set default 'si';

-- controllo: quante schede senza scelta restano (deve uscire 0)
select count(*) as aziende_senza_scelta from public.aziende where consenso_newsletter is null;
select count(*) as contatti_senza_scelta from public.contatti where consenso_newsletter is null;
