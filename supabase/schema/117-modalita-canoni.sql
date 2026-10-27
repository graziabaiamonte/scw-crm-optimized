-- BLOCCO 117 — MODALITÀ DI PAGAMENTO: I CANONI UNO PER TIPO (27/10/2026)
--
-- Richiesta dell utente: dividere i pagamenti in una tantum, mensili,
-- trimestrali, semestrali e annuali. Le rate del modello restano quelle
-- delle voci una tantum (es. 50% a inizio lavori, saldo a fine lavori);
-- questa colonna dice, per ogni tipo di canone, quando si paga (anticipato,
-- a vista fattura, a fine periodo, a 30 giorni) e con cosa (Ri.Ba., SDD...).
-- Nel testo del preventivo finiscono solo i tipi che il preventivo ha.
-- Solo una colonna nuova, vuota: nessun dato esistente cambia.
--
-- ⚠️ Lanciarlo PRIMA di pubblicare il codice.

alter table public.modalita_pagamento add column if not exists canoni jsonb;
