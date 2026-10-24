-- BLOCCO 111 — LE SCADENZE TECNICHE (24/10/2026)
--
-- Fase 5 del checkup, passo 1 (decisione dell utente): nella pagina
-- Scadenze la Proprietà vede tutto; le scadenze TECNICHE (hosting, dominio,
-- email, licenze, PrivacyLab...) le vedono anche gli operativi, così si
-- ricordano di rinnovare. Tecnico = la spunta «Scadenza tecnica» nella
-- scheda del prodotto.
--  · la colonna nuova, spenta per tutti
--  · accesa su: Hosting e dominio, Servizio email, Licenze e canoni
--    ricorrenti, tutti i prodotti Privacy
-- Si cambia poi a mano dalla scheda di ogni prodotto.
--
-- ⚠️ Lanciarlo PRIMA di pubblicare il codice.

alter table public.servizi add column if not exists scadenza_tecnica boolean not null default false;

update public.servizi set scadenza_tecnica = true
where codice like 'SWHDS%'
   or codice like 'SWEMS%'
   or codice = 'SWGWSLIC'
   or categoria = 'Privacy';

-- controllo: i prodotti con la spunta
select categoria, count(*) as prodotti
from public.servizi
where scadenza_tecnica
group by categoria
order by categoria;
