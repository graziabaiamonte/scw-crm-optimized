-- ═══════════════════════════════════════════════════════════════════════
-- BLOCCO 63 — I MOTIVI DELLE DUPLICHE E IL LEGAME DELLE COPIE (01/10/2026)
--
-- 1) L'anagrafica dei MOTIVI per cui si duplica uno step (Super Admin ›
--    Motivi duplica): nel modulo «Duplica» si sceglie da qui, più una nota
--    libera. Nasce con quattro voci, le altre le aggiungete voi.
-- 2) Tre colonne nuove sugli step dei progetti, per tenere LEGATE le copie:
--    duplicato_da       = lo step originale (sempre il primo della catena)
--    riga_piano_origine = la riga del piano da cui veniva l'originale
--    motivo_tipo        = la voce scelta dall'elenco dei motivi
--    Nascono vuote: gli step di oggi non cambiano.
-- ⚠️ Da lanciare PRIMA della pubblicazione, e pubblicare quando nessuno ha
-- la fascia rossa (con colonne nuove, alla prima apertura vince il DB).
-- ═══════════════════════════════════════════════════════════════════════

create table if not exists public.motivi_duplica (id text primary key, nome text not null, creato_at timestamptz not null default now());

-- regole di accesso: come gli argomenti del piano (anagrafica di GOVERNO:
-- tutti leggono e scelgono, scrive solo l'amministratore)
alter table public.motivi_duplica enable row level security;

drop policy if exists "motivi_duplica_lettura" on public.motivi_duplica;

create policy "motivi_duplica_lettura" on public.motivi_duplica for select to authenticated using (true);

drop policy if exists "motivi_duplica_scrittura" on public.motivi_duplica;

create policy "motivi_duplica_scrittura" on public.motivi_duplica for all to authenticated using (public.e_amministratore()) with check (public.e_amministratore());

alter publication supabase_realtime add table public.motivi_duplica;

insert into public.motivi_duplica (id, nome) values ('mot-cliente-dopo-ok', 'Modifica chiesta dal cliente dopo l''approvazione'), ('mot-errore-nostro', 'Errore nostro da correggere'), ('mot-aggiornamento', 'Aggiornamento o nuova versione'), ('mot-lavoro-in-piu', 'Lavoro in più non previsto') on conflict (id) do nothing;

-- le tre colonne del legame sugli step
alter table public.progetto_step add column if not exists duplicato_da text;

alter table public.progetto_step add column if not exists riga_piano_origine text;

alter table public.progetto_step add column if not exists motivo_tipo text;

-- controllo: le quattro voci e le tre colonne nuove
select id, nome from public.motivi_duplica order by nome;

select column_name from information_schema.columns where table_schema = 'public' and table_name = 'progetto_step' and column_name in ('duplicato_da', 'riga_piano_origine', 'motivo_tipo');
