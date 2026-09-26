-- ═══════════════════════════════════════════════════════════════════════
-- BLOCCO 59 — IL PERMESSO DELL'ACCOUNT GOOGLE CENTRALE (26/09/2026)
--
-- Per i report il CRM legge in sola lettura Google Analytics, Search
-- Console, Google Ads e Business Profile dei clienti, con UN account Google
-- centrale dell'agenzia. Il suo permesso duraturo (refresh token) si salva
-- qui, CIFRATO dal server (AES-256-GCM): la chiave per aprirlo non sta nel
-- database ma solo fra le variabili del server.
--
-- Regole di accesso ACCESE e nessuna regola che apra: la tabella la leggono
-- e la scrivono solo le funzioni del server, con la chiave di servizio.
-- Nessun browser, nessun utente, nemmeno la Proprietà.
-- ═══════════════════════════════════════════════════════════════════════

create table if not exists public.google_oauth_tokens (id text primary key default 'central', scopes text[] not null, refresh_token_enc text not null, updated_at timestamptz not null default now());

alter table public.google_oauth_tokens enable row level security;

revoke all on public.google_oauth_tokens from anon, authenticated;
