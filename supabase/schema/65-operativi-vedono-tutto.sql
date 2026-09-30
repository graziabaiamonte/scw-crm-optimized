-- ═══════════════════════════════════════════════════════════════════════
-- BLOCCO 65 — DILETTA E KRISTAL VEDONO TUTTI I PROGETTI (01/10/2026)
--
-- Richiesta dell'utente: le due Operative devono vedere tutto quello che
-- c'è da fare nei progetti approvati e smistarselo da sole — tranne la
-- PRIVACY, che segue la Proprietà.
-- Un progetto lo vede chi ha almeno una delle sue specializzazioni: fino a
-- oggi Diletta aveva Grafica e Sviluppo (213 progetti aperti su 260),
-- Kristal solo Marketing (205 su 260). Qui ricevono tutte e due Grafica,
-- Marketing, Sviluppo e Progetti interni. Privacy NO.
-- Non si toglie niente: si aggiungono solo le specializzazioni mancanti.
-- ⚠️ Dopo averlo lanciato, ricaricate il CRM (Ctrl+F5) prima di modificare
-- le schede di Diletta o Kristal in Super Admin.
-- ═══════════════════════════════════════════════════════════════════════

insert into public.utente_specializzazioni (utente_id, specializzazione_id) values ('diletta', 'grafica'), ('diletta', 'marketing'), ('diletta', 'sviluppo'), ('diletta', 'interni'), ('kristal', 'grafica'), ('kristal', 'marketing'), ('kristal', 'sviluppo'), ('kristal', 'interni') on conflict do nothing;

-- controllo: 4 specializzazioni a testa, nessuna Privacy
select utente_id, string_agg(specializzazione_id, ', ' order by specializzazione_id) as specializzazioni from public.utente_specializzazioni where utente_id in ('diletta', 'kristal') group by utente_id order by utente_id;
