-- ═══════════════════════════════════════════════════════════════════════
-- BLOCCO 8 — IL LIVELLO DEI GRUPPI
--
-- Nel CRM è IL GRUPPO che comanda: decide cosa si vede (le sezioni) e che
-- tipo di utenti sono i suoi membri (il livello). I 4 gruppi ripresi dal
-- backup erano senza livello (configurazione persa con la ripulita del
-- browser): qui si rimette, ricavandolo dal nome.
-- ═══════════════════════════════════════════════════════════════════════

update public.gruppi set livello = 'operativo'     where nome = 'Operativi'       and livello is null;
update public.gruppi set livello = 'admin'         where nome = 'Proprietà'       and livello is null;
update public.gruppi set livello = 'responsabile'  where nome = 'Amministrazione' and livello is null;
update public.gruppi set livello = 'venditore'     where nome = 'Venditori'       and livello is null;

-- controllo
select id, nome, livello from public.gruppi where padre_id is null order by nome;
