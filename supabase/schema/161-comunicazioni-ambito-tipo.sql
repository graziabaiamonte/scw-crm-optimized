-- BLOCCO 161 — COMUNICAZIONI: AMBITO, TIPO, COLLEGAMENTO AL LAVORO E VENDITE RISERVATE (05/12/2026)
--
-- Richiesta della Proprietà: ogni comunicazione dice
--  · l'AMBITO, che decide a chi va e dove esce: Vendite, Produzione, Generica
--    (quelle che ci sono già diventano Generica, niente si perde);
--  · il TIPO: telefonata, mail del cliente, decisione presa, richiesta, altro;
--  · per la Produzione, il lavoro a cui si riferisce: preventivo, voce
--    (il progetto) ed eventualmente lo step (chiave sezione::testo, come le note).
-- Le comunicazioni di VENDITE le leggono solo il gruppo Venditori, la
-- Proprietà (amministratori) e chi le ha scritte: la regola sta qui nel
-- database, non solo a video. Per questo la vecchia regola «chi è attivo
-- scrive» (blocco 9, che valeva anche per leggere) si divide in
-- nuova / modifica / togli.
-- ⚠️ Rilanciando il blocco 9 queste regole tornerebbero quelle di prima.
-- ⚠️ Va lanciato PRIMA di pubblicare il codice nuovo.
-- Scritto senza doppio dollaro e senza punto e virgola dentro i testi.

-- 1. le colonne nuove
alter table public.ticket add column if not exists ambito text not null default 'generica';
alter table public.ticket add column if not exists tipologia text;
alter table public.ticket add column if not exists preventivo_id text;
alter table public.ticket add column if not exists riga_id text;
alter table public.ticket add column if not exists step_chiave text;
alter table public.ticket add column if not exists step_testo text;
alter table public.ticket drop constraint if exists ticket_ambito_check;
alter table public.ticket add constraint ticket_ambito_check check (ambito in ('vendite', 'produzione', 'generica'));
alter table public.ticket drop constraint if exists ticket_tipologia_check;
alter table public.ticket add constraint ticket_tipologia_check check (tipologia is null or tipologia in ('telefonata', 'mail', 'decisione', 'richiesta', 'altro'));
create index if not exists ticket_preventivo on public.ticket (preventivo_id);

-- 2. chi vede le Vendite: amministratori e membri del gruppo Venditori
create or replace function public.vede_vendite()
returns boolean
language sql
stable
security definer
set search_path = public
as 'select public.e_amministratore() or exists (select 1 from public.gruppo_membri m join public.gruppi g on g.id = m.gruppo_id where lower(g.nome) = ''venditori'' and m.utente_id = public.utente_corrente())';

-- 3. le regole delle comunicazioni
drop policy if exists "ticket_lettura" on public.ticket;
drop policy if exists "ticket_scrittura" on public.ticket;
drop policy if exists "ticket_nuova" on public.ticket;
drop policy if exists "ticket_modifica" on public.ticket;
drop policy if exists "ticket_togli" on public.ticket;
create policy "ticket_lettura" on public.ticket for select to authenticated using (ambito <> 'vendite' or public.vede_vendite() or creato_da_id = public.utente_corrente());
create policy "ticket_nuova" on public.ticket for insert to authenticated with check (public.utente_corrente() is not null);
create policy "ticket_modifica" on public.ticket for update to authenticated using (public.utente_corrente() is not null and (ambito <> 'vendite' or public.vede_vendite() or creato_da_id = public.utente_corrente())) with check (public.utente_corrente() is not null);
create policy "ticket_togli" on public.ticket for delete to authenticated using (public.utente_corrente() is not null and (ambito <> 'vendite' or public.vede_vendite() or creato_da_id = public.utente_corrente()));

-- 4. i commenti seguono la loro comunicazione (chi non la vede non vede i commenti)
drop policy if exists "ticket_commenti_lettura" on public.ticket_commenti;
drop policy if exists "ticket_commenti_scrittura" on public.ticket_commenti;
drop policy if exists "ticket_commenti_nuovo" on public.ticket_commenti;
drop policy if exists "ticket_commenti_modifica" on public.ticket_commenti;
drop policy if exists "ticket_commenti_togli" on public.ticket_commenti;
create policy "ticket_commenti_lettura" on public.ticket_commenti for select to authenticated using (exists (select 1 from public.ticket t where t.id = ticket_commenti.ticket_id));
create policy "ticket_commenti_nuovo" on public.ticket_commenti for insert to authenticated with check (public.utente_corrente() is not null and exists (select 1 from public.ticket t where t.id = ticket_commenti.ticket_id));
create policy "ticket_commenti_modifica" on public.ticket_commenti for update to authenticated using (public.utente_corrente() is not null and exists (select 1 from public.ticket t where t.id = ticket_commenti.ticket_id)) with check (public.utente_corrente() is not null);
create policy "ticket_commenti_togli" on public.ticket_commenti for delete to authenticated using (public.utente_corrente() is not null and exists (select 1 from public.ticket t where t.id = ticket_commenti.ticket_id));

-- controllo 1: le comunicazioni per ambito (oggi tutte Generica)
select ambito, count(*) as comunicazioni from public.ticket group by ambito;

-- controllo 2: le regole (attese: ticket 4, ticket_commenti 4)
select tablename as tabella, policyname as regola, cmd as azione from pg_policies where tablename in ('ticket', 'ticket_commenti') order by tablename, cmd;
