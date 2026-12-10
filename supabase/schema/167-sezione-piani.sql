-- BLOCCO 167 — LA VOCE «PIANI MENSILI» NEL MENU DEI GRUPPI (10/12/2026)
--
-- Piano «stile Jira», task D2. Ai piani mensili si arrivava solo dal giro
-- mensile della sveglia o dalla ricerca: ora sono una sezione dei gruppi,
-- come Preventivi o Report, e compaiono nel menu di chi ha la sezione.
--  · la sezione diventa lecita in gruppo_sezioni;
--  · si accende subito ai gruppi principali di operativi, Amministrazione
--    e Proprietà (non ai venditori: dal gruppo si accende a mano se serve).
-- La sezione decide solo la voce di menu: la pagina /piani resta aperta a
-- chi ci arriva dalla sveglia. Nessun dato esistente cambia.
--
-- ⚠️ Lanciarlo PRIMA di pubblicare il codice: senza, salvare in Super Admin
-- un gruppo con la voce «Piani mensili» accesa viene rifiutato.

alter table public.gruppo_sezioni drop constraint if exists gruppo_sezioni_sezione_check;

alter table public.gruppo_sezioni add constraint gruppo_sezioni_sezione_check check (sezione in ('oggi','calendario','contatti','aziende','prodotti','preventivi','piani','report','assistenza','newsletter','vendite','bandi','ordini','super-admin'));

insert into public.gruppo_sezioni (gruppo_id, sezione)
select g.id, 'piani'
from public.gruppi g
where g.padre_id is null and g.livello in ('operativo','responsabile','admin')
on conflict do nothing;

-- controllo: quanti gruppi hanno ora la voce
select count(*) as gruppi_con_la_voce_piani
from public.gruppo_sezioni
where sezione = 'piani';
