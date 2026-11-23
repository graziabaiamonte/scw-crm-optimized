-- BLOCCO 146 — QUATTRO REPORT «CHI HA FATTO COSA» (24/11/2026)
--
-- Richiesta dell utente: per valutare il lavoro, un report per Kristal, uno
-- per Diletta, uno per Simone e uno di tutti insieme, con azienda, chi ha
-- fatto cosa, progetto, ore, quando e tipo di lavoro.
-- Fonte «Step fatti (chi e quanto)»: step conclusi e tempi del timer,
-- appuntamenti e compiti. Quelli di una persona sono divisi per azienda
-- (con le ore di ciascuna), quello generale per persona e poi per azienda.
-- Solo righe nuove nella tabella dei report: niente altro cambia.
-- Scritto senza $ e senza ; dentro i testi.
-- (24/11: corretto, colonne, forme e condivisioni sono elenchi di testo)

insert into public.report (id, nome, tipologia, fonte, filtri, raggruppa, metrica, campo_somma, colonne, forme, condiviso_con, proprietario, creato_at, con_agenda, raggruppa2) values
('09f27d42-6e27-4d09-86c9-bd3f87f5e7b0', 'Ore di Kristal: chi ha fatto cosa', 'Ore per operatore', 'step_fatti', '[{"campo":"operatore","operatore":"contiene","valore":"Kristal"}]'::jsonb, 'cliente', 'somma', 'minuti', array['cliente','operatore','progetto','step','minuti','quando','tipo'], array['tabella'], '{}'::text[], 'simone', now(), true, null),
('e3469f65-cade-4812-8de3-93a21aed1c98', 'Ore di Diletta: chi ha fatto cosa', 'Ore per operatore', 'step_fatti', '[{"campo":"operatore","operatore":"contiene","valore":"Diletta"}]'::jsonb, 'cliente', 'somma', 'minuti', array['cliente','operatore','progetto','step','minuti','quando','tipo'], array['tabella'], '{}'::text[], 'simone', now(), true, null),
('a343cbc4-41cd-4ab3-8119-2b9ab947c611', 'Ore di Simone: chi ha fatto cosa', 'Ore per operatore', 'step_fatti', '[{"campo":"operatore","operatore":"contiene","valore":"Simone"}]'::jsonb, 'cliente', 'somma', 'minuti', array['cliente','operatore','progetto','step','minuti','quando','tipo'], array['tabella'], '{}'::text[], 'simone', now(), true, null),
('b97daf04-2411-4def-8bc2-fbf68250c3d4', 'Ore di tutti: chi ha fatto cosa', 'Ore per operatore', 'step_fatti', '[]'::jsonb, 'operatore', 'somma', 'minuti', array['cliente','operatore','progetto','step','minuti','quando','tipo'], array['tabella'], '{}'::text[], 'simone', now(), true, 'cliente')
on conflict (id) do nothing;

-- controllo: devono uscire 4 righe
select nome, fonte, raggruppa, raggruppa2 from public.report where tipologia = 'Ore per operatore' order by nome;
