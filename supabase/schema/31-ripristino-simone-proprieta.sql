-- ═══════════════════════════════════════════════════════════════════════
-- BLOCCO 31 — RIPRISTINO DI SIMONE IN PROPRIETÀ (10/09/2026)
--
-- Alle 10:47 la scheda persona di Super Admin, partendo dal gruppo
-- sbagliato (Amministrazione invece di Proprietà), ha riscritto il ruolo
-- di Simone a «responsabile» e gli ha tolto il passepartout mentre lui
-- salvava la specializzazione «Privacy». Il difetto è corretto nel
-- codice (commit ce1b58c); qui si rimette a posto la riga nel database.
-- Da lanciare DOPO che Simone ha ricaricato il CRM con il codice nuovo.
-- ═══════════════════════════════════════════════════════════════════════

-- ruolo e passepartout come gli altri membri di Proprietà
update public.utenti
   set ruolo = 'admin', accesso_totale = true
 where id = 'simone';

-- la specializzazione che voleva collegarsi (esiste già, id 'privacy')
insert into public.utente_specializzazioni (utente_id, specializzazione_id)
values ('simone', 'privacy')
on conflict do nothing;

-- nel gruppo Proprietà (c'è già: per sicurezza)
insert into public.gruppo_membri (gruppo_id, utente_id)
select g.id, 'simone' from public.gruppi g where g.nome = 'Proprietà'
on conflict do nothing;

-- controllo: deve dire admin / true / privacy / Proprietà
select u.id, u.ruolo, u.accesso_totale,
       (select array_agg(specializzazione_id) from public.utente_specializzazioni where utente_id = u.id) as specializzazioni,
       (select array_agg(g.nome) from public.gruppo_membri gm join public.gruppi g on g.id = gm.gruppo_id where gm.utente_id = u.id) as gruppi
  from public.utenti u where u.id = 'simone';
