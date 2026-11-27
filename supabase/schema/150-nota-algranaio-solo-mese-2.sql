-- BLOCCO 150 — LA NOTA DI ALGRANAIO SOLO SUL MESE 2 (27/11/2026)
--
-- La nota viola scritta oggi da Simone dalla sveglia su «Gestione Social
-- Meta e Tiktok Stage 2 · 2 di 12» era finita su TUTTI i mesi del canone.
-- Col codice nuovo la nota scritta dalla sveglia vale solo per quel
-- progetto: qui si sposta quella già scritta sul solo mese 2
-- (progetto 214609f3-…). Il testo non cambia, non si tocca nient'altro.
-- Si lancia DOPO aver pubblicato il codice nuovo (prima, la nota sparirebbe
-- dalla sveglia finché non si pubblica).

update public.preventivi set note_step = jsonb_set(note_step #- '{SWGSMTS2,@progetto}', '{SWGSMTS2,@progetto:214609f3-f14d-4ba1-ae42-39d53bb9b15d}', note_step -> 'SWGSMTS2' -> '@progetto'), aggiornato_at = now() where id = '3bdfaba7-6363-4e85-b3f2-696de6134b87' and note_step -> 'SWGSMTS2' ? '@progetto';

-- controllo: deve uscire una sola chiave, «@progetto:214609f3-…»
select jsonb_object_keys(note_step -> 'SWGSMTS2') as chiave from public.preventivi where id = '3bdfaba7-6363-4e85-b3f2-696de6134b87';
