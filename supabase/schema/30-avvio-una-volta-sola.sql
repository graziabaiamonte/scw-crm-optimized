-- ═══════════════════════════════════════════════════════════════════════
-- BLOCCO 30 — LA CHECK-LIST DI AVVIO UNA VOLTA SOLA (09/09/2026)
--
-- Richiesta dell'utente: nei giri mensili la check-list di avvio e' la
-- stessa ogni mese, ma l'avvio di un cliente si fa una volta. Finita
-- quella del primo mese lavorato, il CRM chiede all'operativo:
-- «Confermi che questa check-list di avvio non vada rifatta per gli altri
-- mesi?». Se dice si', negli altri mesi le voci risultano SALTATE (fatte,
-- zero minuti, non contate fra gli step fatti) e gli step si sbloccano.
-- Se dice no, resta tutto com'e'. In ogni caso la domanda non torna.
-- ═══════════════════════════════════════════════════════════════════════

-- la risposta e' stata data (si' o no) per questo giro
alter table public.progetti add column if not exists avvio_deciso boolean not null default false;

-- la voce e' saltata perche' fatta il primo mese
alter table public.progetto_step add column if not exists saltato boolean not null default false;

-- ── controllo ──────────────────────────────────────────────────────────
select 'progetti con risposta data' as cosa, count(*) as righe
  from public.progetti where avvio_deciso
union all
select 'step saltati', count(*) from public.progetto_step where saltato;
