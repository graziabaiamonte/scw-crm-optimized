-- ═══════════════════════════════════════════════════════════════════════
-- BLOCCO 37 — «ANALISI 360°» DI MG CAR TRUCK: VIA GLI ASSEGNATARI SBAGLIATI
-- (18/09/2026)
--
-- Cosa si e visto. Kristal (operativa) trova questo progetto nella
-- Sveglia, ma il prodotto e di Proprieta + specializzazione Privacy e
-- lei non c entra.
--
-- Perche succede. Quando l 11/09 il preventivo e stato accettato, il
-- prodotto «Analisi 360°» nel catalogo non c era piu. Senza scheda del
-- prodotto il CRM ha dedotto l area dal nome (per «Analisi 360°» esce
-- «marketing») e ha AUTO-ASSEGNATO il progetto al primo operativo con
-- quell area: e finita Kristal in «Assegnato a». Il blocco 36 ha rimesso
-- prodotto, gruppo e specializzazione, ma non ha toccato gli assegnatari
-- — e la regola di visibilita dice, giustamente, che chi sta in
-- «Assegnato a» il progetto lo vede sempre.
--
-- Qui si svuota «Assegnato a» su quel progetto: da li in poi lo vedono
-- solo Proprieta e chi ha la specializzazione Privacy, come sul prodotto.
-- Chi lo lavora si decide dagli step («Chi lo lavora»), non da qui.
--
-- ⚠️ DOPO AVERLO LANCIATO, far RICARICARE il CRM a chi ce l ha aperto
-- (Kristal compresa): un browser con la copia vecchia rimanderebbe su gli
-- assegnatari di prima.
-- ═══════════════════════════════════════════════════════════════════════

-- ── 1. PRIMA: com e messo adesso (deve comparire Kristal in assegnati_nomi)
select titolo, capability, gruppo_nome, specializzazioni, assegnati_a, assegnati_nomi
  from public.progetti
 where id = 'c56f2ce7-5fc8-4243-bce5-d63e3b48c521';

-- ── 2. VIA GLI ASSEGNATARI NATI DALL AREA SBAGLIATA ─────────────────────
update public.progetti
   set assegnati_a    = '{}',
       assegnati_nomi = '{}'
 where id = 'c56f2ce7-5fc8-4243-bce5-d63e3b48c521';

-- ── 3. DOPO: assegnati_a e assegnati_nomi devono essere vuoti ───────────
select titolo, capability, gruppo_nome, specializzazioni, assegnati_a, assegnati_nomi
  from public.progetti
 where id = 'c56f2ce7-5fc8-4243-bce5-d63e3b48c521';
