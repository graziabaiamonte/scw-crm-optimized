-- BLOCCO 164 — VIA LO STORICO «VECO - HATS» DAL RENDICONTO (05/12/2026)
--
-- Nel vecchio Excel Hats e Veco stavano in un foglio solo («Veco - Hats»):
-- il blocco 163 l'aveva messo tutto su Hats. Decisione della Proprietà:
-- quei mesi restano in bianco, Hats e Veco li divide lei a mano.
-- Si tolgono SOLO le 15 righe importate dall'Excel su Hats e mai toccate
-- (origine excel, scritte dal blocco 163). Il codice del Rendiconto non è
-- ancora pubblicato: nessun browser ne ha una copia da rimandare su.
-- Scritto senza doppio dollaro e senza punto e virgola dentro i testi.

delete from public.rendiconto_mesi
where azienda_id = 'd4f9c7c6-4253-415c-8012-8440dcb7f919'
  and origine = 'excel'
  and creato_da_nome = 'Excel Rendiconto';

-- controllo: Hats 0 righe, in tutto 270 righe excel di 28 clienti
select
  (select count(*) from public.rendiconto_mesi where azienda_id = 'd4f9c7c6-4253-415c-8012-8440dcb7f919') as hats,
  (select count(*) from public.rendiconto_mesi where origine = 'excel') as righe_excel,
  (select count(distinct azienda_id) from public.rendiconto_mesi where origine = 'excel') as clienti;
