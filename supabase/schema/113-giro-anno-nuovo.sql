-- BLOCCO 113 — IL GIRO DELL ANNO NUOVO (24/10/2026)
--
-- Fase 5 del checkup, passo 3 (deciso dall utente): quando una voce annuale
-- si rinnova, nasce da solo il suo lavoro di rinnovo, con gli «step del
-- rinnovo» scritti nella scheda del prodotto, nella sveglia di chi lavora
-- quella voce.
--  · servizi.step_rinnovo: gli step del rinnovo (uno per riga nella scheda)
--  · progetti.rinnovo_del: il lavoro di rinnovo, legato al suo anniversario
-- Gli step di partenza (si cambiano dalla scheda di ogni prodotto):
--  · licenze PrivacyLab: rinnovo sul portale, verifica annuale, documenti
--  · tool PrivacyLab: rinnovo del tool sul portale
--  · aggiornamenti e verifica annuale privacy: verifica e documenti
--  · hosting e dominio, email, licenze e canoni: rinnovo dal fornitore
-- Solo prodotti: nessun progetto o preventivo esistente cambia.
--
-- ⚠️ Lanciarlo PRIMA di pubblicare il codice.

alter table public.servizi add column if not exists step_rinnovo jsonb not null default '[]'::jsonb;
alter table public.progetti add column if not exists rinnovo_del text;

update public.servizi set step_rinnovo = '["Rinnovo della licenza sul portale PrivacyLab", "Verifica annuale col cliente", "Aggiornamento dei documenti privacy"]'::jsonb
where codice like 'SWPCYGDPR%' or codice in ('SWPCYVERS1', 'SWPCYVERS2', 'SWPCYMED', 'SWPCYMEDLINC');

update public.servizi set step_rinnovo = '["Verifica annuale col cliente", "Aggiornamento dei documenti privacy"]'::jsonb
where codice = 'SWPCYAGGVER1';

update public.servizi set step_rinnovo = '["Rinnovo del tool sul portale PrivacyLab"]'::jsonb
where categoria = 'Privacy' and step_rinnovo = '[]'::jsonb;

update public.servizi set step_rinnovo = '["Rinnovo di hosting e dominio presso il fornitore", "Controllo che sito e caselle email funzionino"]'::jsonb
where codice like 'SWHDS%';

update public.servizi set step_rinnovo = '["Rinnovo del servizio email presso il fornitore"]'::jsonb
where codice like 'SWEMS%';

update public.servizi set step_rinnovo = '["Rinnovo delle licenze presso il fornitore"]'::jsonb
where codice = 'SWGWSLIC';

-- controllo: quanti prodotti hanno gli step del rinnovo (Privacy 39, gli altri 7)
select coalesce(categoria, '(senza categoria)') as categoria, count(*) as prodotti
from public.servizi
where step_rinnovo <> '[]'::jsonb
group by categoria
order by categoria;
