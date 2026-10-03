-- BLOCCO 70 — VIA LE VOCI «REPORT» DALLE CHECK-LIST (03/10/2026)
--
-- Richiesta dell'utente: togliere da tutte le check-list le voci che
-- parlano di report (come gestirli lo deciderà a parte). Al 03/10/2026:
--   - catalogo: 43 voci in 26 servizi (social, email marketing, SEO, blog,
--     campagne Google/Meta/LinkedIn, community Telegram)
--   - progetti già nati: 277 step su 152 progetti, NESSUNO spuntato
--     (si tolgono solo quelli non fatti: uno spuntato resta, è lavoro fatto)
-- Nessuna sezione resta vuota.
--
-- Perché si «ritoccano» servizi e progetti: quelle voci stanno DENTRO un
-- servizio o un progetto, e un browser rimasto aperto con la copia vecchia
-- potrebbe rimandarle su. Col timbro di adesso la copia del database è la
-- più recente e vince alla prossima ricarica.
-- ⚠️ PRIMA DI LANCIARLO: fate ricaricare (o chiudere) il CRM su ogni computer.
-- Scritto senza $$ e senza ; dentro i testi.

update public.servizi set aggiornato_at = now()
where id in (select s.servizio_id from public.servizio_sezioni s join public.servizio_step st on st.sezione_id = s.id where st.testo ilike '%report%');

delete from public.servizio_step where testo ilike '%report%';

update public.progetti set aggiornato_at = now()
where id in (select ps.progetto_id from public.progetto_sezioni ps join public.progetto_step st on st.sezione_id = ps.id where st.testo ilike '%report%' and st.fatto = false);

delete from public.progetto_step where testo ilike '%report%' and fatto = false;

-- controllo: devono essere zero tutte e due
select (select count(*) from public.servizio_step where testo ilike '%report%') as voci_report_catalogo,
       (select count(*) from public.progetto_step where testo ilike '%report%' and fatto = false) as step_report_da_fare;
