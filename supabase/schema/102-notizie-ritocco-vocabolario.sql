-- BLOCCO 102 — RASSEGNA: RITOCCO DEL VOCABOLARIO (20/10/2026)
--
-- Guardando le notizie col blocco 101 le operative hanno trovato ancora:
--  · fiere che col digitale non hanno a che fare (tartufo, Fiera di San Luca,
--    birrificio, sport locale): fra gli Eventi le parole generiche
--    («fiera», «evento», «video»…) lasciano il posto a quelle del mestiere
--    (event marketing, eventi aziendali e B2B, fiere di settore, MICE…)
--  · il bambino ustionato fra i Social: «burn» era corta e voleva la parola
--    intera, «burns» passava. Più le parole di cronaca su bambini e ragazzi.
-- Solo parole: non serve pubblicare niente, vale subito anche per le
-- notizie già raccolte.
-- Scritto senza $$ e senza ; dentro i testi.

delete from public.notizie_parole_area where tipo = 'serve' and area_id = (select id from public.aree_operative where nome = 'Foto, Video ed Eventi') and parola in ('evento', 'eventi', 'event', 'fiera', 'fiere', '=stand', 'video', 'reel', 'short', 'fotograf', 'photograph', 'shooting', 'streaming', 'meeting');
insert into public.notizie_parole_area (area_id, parola, tipo) select a.id, x.parola, x.tipo from public.aree_operative a join (values ('event marketing', 'serve'), ('eventi aziendal', 'serve'), ('evento aziendal', 'serve'), ('eventi corporate', 'serve'), ('evento corporate', 'serve'), ('eventi b2b', 'serve'), ('evento b2b', 'serve'), ('fiera b2b', 'serve'), ('fiere b2b', 'serve'), ('fiere di settore', 'serve'), ('fieristic', 'serve'), ('brand experience', 'serve'), ('video marketing', 'serve'), ('video aziendal', 'serve'), ('videomaking', 'serve'), ('produzione video', 'serve'), ('short video', 'serve'), ('short-form', 'serve'), ('reels', 'serve'), ('fotografia aziendal', 'serve'), ('fotografia di prodotto', 'serve'), ('live streaming', 'serve'), ('eventi digital', 'serve'), ('marketing', 'serve'), ('tartufo', 'evita'), ('birr', 'evita'), ('degust', 'evita'), ('borgo', 'evita'), ('sport', 'evita'), ('smartphone', 'evita'), ('oppo', 'evita'), ('enogastronom', 'evita'), ('weekend', 'evita')) as x(parola, tipo) on true where a.nome = 'Foto, Video ed Eventi' on conflict do nothing;
delete from public.notizie_parole_area where tipo = 'evita' and area_id = (select id from public.aree_operative where nome = 'Marketing e Social Media') and parola in ('burn');
insert into public.notizie_parole_area (area_id, parola, tipo) select a.id, x.parola, x.tipo from public.aree_operative a join (values ('burns', 'evita'), ('burned', 'evita'), ('year-old', 'evita'), ('bambin', 'evita'), ('ragazz', 'evita'), ('minorenn', 'evita'), ('genitori', 'evita'), ('parents', 'evita'), ('kids', 'evita'), ('children', 'evita'), ('teen', 'evita'), ('injured', 'evita'), ('investor', 'evita'), ('revenue', 'evita'), ('gioco', 'evita'), ('cake', 'evita'), ('bakery', 'evita'), ('suicid', 'evita'), ('rivolta', 'evita'), ('gioventu', 'evita'), ('disagi', 'evita'), ('fitness', 'evita'), ('trump', 'evita'), ('fans', 'evita'), ('hair', 'evita'), ('contest', 'evita'), ('adolescent', 'evita'), ('14enne', 'evita'), ('15enne', 'evita'), ('16enne', 'evita'), ('13enne', 'evita'), ('12enne', 'evita')) as x(parola, tipo) on true where a.nome = 'Marketing e Social Media' on conflict do nothing;

-- controllo: 15 parole tolte, 65 aggiunte
select
  (select count(*) from public.notizie_parole_area where tipo = 'serve') as parole_serve,
  (select count(*) from public.notizie_parole_area where tipo = 'evita') as parole_evita;
