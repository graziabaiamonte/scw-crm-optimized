-- ═══════════════════════════════════════════════════════════════════════
-- BLOCCO 39 — DIAGNOSI, SOLA LETTURA: PERCHE KRISTAL VEDE ANCORA
-- «ANALISI 360°» DI MG CAR TRUCK (18/09/2026)
--
-- Non cambia niente. UNA query sola: esce una riga con quattro colonne
-- (il progetto, Kristal, le sue specializzazioni, i suoi gruppi), perche
-- l editor di Supabase mostra solo il risultato dell ultima istruzione.
-- ═══════════════════════════════════════════════════════════════════════
select
  (select row_to_json(p)
     from (select titolo, capability, gruppo_id, gruppo_nome,
                  specializzazioni, assegnati_a, assegnati_nomi,
                  creato_da_id, creato_da_nome, aggiornato_at
             from public.progetti
            where id = 'c56f2ce7-5fc8-4243-bce5-d63e3b48c521') p)
    as progetto,
  (select json_agg(u)
     from (select id, nome, ruolo, accesso_totale
             from public.utenti
            where lower(nome) like '%kristal%') u)
    as kristal,
  (select json_agg(s.specializzazione_id)
     from public.utente_specializzazioni s
     join public.utenti u on u.id = s.utente_id
    where lower(u.nome) like '%kristal%')
    as specializzazioni_kristal,
  (select json_agg(json_build_object(
            'gruppo', g.nome, 'gruppo_id', g.id, 'livello', g.livello,
            'padre', p.nome))
     from public.gruppo_membri m
     join public.utenti u on u.id = m.utente_id
     join public.gruppi g on g.id = m.gruppo_id
     left join public.gruppi p on p.id = g.padre_id
    where lower(u.nome) like '%kristal%')
    as gruppi_kristal;
