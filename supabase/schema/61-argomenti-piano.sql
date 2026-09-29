-- ═══════════════════════════════════════════════════════════════════════
-- BLOCCO 61 — GLI ARGOMENTI DEL PIANO EDITORIALE (29/09/2026)
--
-- La tendina «Argomento» delle righe dei piani mensili non è più un elenco
-- fisso scritto nel codice: si governa da Super Admin › Argomenti piano,
-- come le aree operative. Nasce già piena con le cinque voci usate finora;
-- le nuove si aggiungono da lì.
-- Le righe dei piani continuano a portare il NOME dell'argomento (lo leggono
-- anche il modulo online del cliente e la stampa): nessuna colonna nuova.
-- ⚠️ Da lanciare PRIMA della pubblicazione: senza, la spinta degli argomenti
-- va in spia rossa.
-- ═══════════════════════════════════════════════════════════════════════

create table if not exists public.argomenti_piano (id text primary key, nome text not null, creato_at timestamptz not null default now());

-- regole di accesso: le stesse delle aree operative (anagrafica di GOVERNO:
-- tutti leggono e scelgono, scrive solo l'amministratore)
alter table public.argomenti_piano enable row level security;

drop policy if exists "argomenti_piano_lettura" on public.argomenti_piano;

create policy "argomenti_piano_lettura" on public.argomenti_piano for select to authenticated using (true);

drop policy if exists "argomenti_piano_scrittura" on public.argomenti_piano;

create policy "argomenti_piano_scrittura" on public.argomenti_piano for all to authenticated using (public.e_amministratore()) with check (public.e_amministratore());

-- il canale live avvisa anche per gli argomenti
alter publication supabase_realtime add table public.argomenti_piano;

-- le voci usate finora
insert into public.argomenti_piano (id, nome) values ('arg-tecnico', 'Tecnico'), ('arg-educativo', 'Educativo'), ('arg-trend', 'Trend di settore'), ('arg-prodotti', 'Prodotti/Servizi'), ('arg-valori', 'Valori') on conflict (id) do nothing;

-- controllo: devono comparire le cinque voci
select id, nome from public.argomenti_piano order by nome;
