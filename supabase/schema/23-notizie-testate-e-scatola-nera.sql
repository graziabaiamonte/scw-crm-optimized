-- ═══════════════════════════════════════════════════════════════════════
-- BLOCCO 23 — RASSEGNA: TESTATE DI PARTENZA, PAROLE DA EVITARE E
--             SCATOLA NERA (01/09/2026)
--
-- Tre cose, dopo il primo giro vero sul database.
--
-- ① LE TESTATE DI PARTENZA. Scalaweb non ha una lista di riferimento, e
--    l'ha chiesta. Non e' un vincolo: sono 22 riviste di settore a cui e'
--    stato VERIFICATO il canale RSS una per una (su 37 provate: Engage,
--    DailyOnline, Primaonline, Altalex e altre 11 bloccano i robot e
--    restano sulla ricerca per argomento). Da qui il CRM le legge per
--    intero, ma una loro notizia entra in rassegna SOLO se il titolo
--    risponde a un argomento nostro: non e' un canale privilegiato, e' un
--    punto di partenza. Si tolgono con `bloccata = true`, e chiunque altro
--    puo' superarle guadagnandosi il peso.
--
-- ② LE PAROLE DA EVITARE. Nel primo giro e' entrato «Basket, la nuova
--    brand identity di Derthona» da sport.sky.it: la ricerca era «brand
--    identity» e il titolo la centrava in pieno. Nessun punteggio puo'
--    capire da solo che parliamo di aziende e non di pallacanestro. Qui
--    stanno le parole che buttano fuori una notizia: si aggiungono e si
--    tolgono quando volete, senza toccare il programma.
--
-- ③ LA SCATOLA NERA. Il primo giro ha portato 30 notizie e ZERO dalle
--    ricerche in inglese, che pure sono nel database e attive. Senza
--    numeri si tira a indovinare: ora ogni giro scrive quante ricerche
--    hanno risposto, quante voci ha dato ogni canale e quante ne sono
--    state scartate e perche'.
-- ═══════════════════════════════════════════════════════════════════════

-- ── ③ LA SCATOLA NERA DEL GIRO ─────────────────────────────────────────
alter table public.notizie_raccolte
  add column if not exists dettaglio jsonb;

-- ── ② LE PAROLE CHE BUTTANO FUORI UNA NOTIZIA ──────────────────────────
create table if not exists public.notizie_esclusioni (
  parola text primary key,
  nota   text
);

alter table public.notizie_esclusioni enable row level security;
drop policy if exists "notizie_esclusioni_lettura" on public.notizie_esclusioni;
create policy "notizie_esclusioni_lettura" on public.notizie_esclusioni
  for select to authenticated using (true);
drop policy if exists "notizie_esclusioni_scrittura" on public.notizie_esclusioni;
create policy "notizie_esclusioni_scrittura" on public.notizie_esclusioni
  for all to authenticated
  using (public.e_amministratore()) with check (public.e_amministratore());

insert into public.notizie_esclusioni (parola, nota) values
  ('basket',      'sport: «brand identity di Derthona» nel primo giro'),
  ('pallacanestro','sport'),
  ('calcio',      'sport'),
  ('serie a',     'sport'),
  ('campionato',  'sport'),
  ('pallavolo',   'sport'),
  ('tennis',      'sport'),
  ('motogp',      'sport'),
  ('formula 1',   'sport'),
  ('juventus',    'sport'),
  ('oroscopo',    'intrattenimento'),
  ('meteo',       'cronaca'),
  ('incidente',   'cronaca'),
  ('arrestato',   'cronaca'),
  ('rapina',      'cronaca'),
  ('omicidio',    'cronaca'),
  ('funerali',    'cronaca'),
  ('sanremo',     'intrattenimento'),
  ('grande fratello', 'intrattenimento'),
  ('scommesse',   'fuori tema'),
  -- il giro in inglese pesca anche la cronaca locale americana: cercando
  -- «social media trends» e' arrivata in cima una notizia scolastica del
  -- Texas, ripresa da quattro siti perche' distribuita in sindacazione
  ('school district', 'cronaca locale americana'),
  ('isd',          'sigla delle scuole americane: «Mathis ISD» in cima al collaudo'),
  ('high school',  'cronaca locale americana'),
  ('obituary',     'cronaca locale americana'),
  ('football',     'sport'),
  ('nfl',          'sport'),
  ('nba',          'sport'),
  ('super bowl',   'sport')
on conflict (parola) do nothing;

-- ── ① LE 22 TESTATE DI PARTENZA (canale RSS verificato il 01/09/2026) ──
-- `peso = 4` le fa entrare nel canale «feed della testata»; da li' in poi
-- il peso se lo gestiscono da sole come tutte le altre.
insert into public.notizie_fonti (dominio, nome, peso, feed, feed_cercato_at, apparizioni)
values
  -- marketing, comunicazione e social
  ('ninja.it',                'Ninja',                4, 'https://www.ninja.it/feed/', now(), 0),
  ('insidemarketing.it',      'Inside Marketing',     4, 'https://www.insidemarketing.it/feed/', now(), 0),
  ('brand-news.it',           'Brand News',           4, 'https://brand-news.it/feed/', now(), 0),

  -- siti, e-commerce e tecnologia
  ('ecommerceguru.it',        'E-commerce Guru',      4, 'https://www.ecommerceguru.it/feed/', now(), 0),
  ('html.it',                 'HTML.it',              4, 'https://html.it/feed', now(), 0),
  ('mrw.it',                  'Mr. Webmaster',        4, 'https://mrw.it/feed', now(), 0),
  ('dday.it',                 'DDAY.it',              4, 'https://dday.it/feed', now(), 0),
  ('wired.it',                'Wired Italia',         4, 'https://www.wired.it/feed/rss', now(), 0),
  ('hdblog.it',               'HDblog',               4, 'https://www.hdblog.it/feed/', now(), 0),
  ('punto-informatico.it',    'Punto Informatico',    4, 'https://www.punto-informatico.it/feed/', now(), 0),

  -- grafica, design e immagine
  ('frizzifrizzi.it',         'Frizzifrizzi',         4, 'https://www.frizzifrizzi.it/feed/', now(), 0),
  ('artribune.com',           'Artribune',            4, 'https://artribune.com/feed', now(), 0),
  ('abitare.it',              'Abitare',              4, 'https://www.abitare.it/it/feed/', now(), 0),
  ('designplayground.it',     'Design Playground',    4, 'https://www.designplayground.it/feed/', now(), 0),
  ('aiap.it',                 'AIAP',                 4, 'https://aiap.it/feed/', now(), 0),

  -- privacy e sicurezza informatica
  ('cybersecurity360.it',     'Cybersecurity 360',    4, 'https://www.cybersecurity360.it/feed/', now(), 0),
  ('agendadigitale.eu',       'Agenda Digitale',      4, 'https://www.agendadigitale.eu/feed/', now(), 0),
  ('ictsecuritymagazine.com', 'ICT Security Magazine',4, 'https://www.ictsecuritymagazine.com/feed/', now(), 0),

  -- dati, intelligenza artificiale e software
  ('ai4business.it',          'AI4Business',          4, 'https://www.ai4business.it/feed/', now(), 0),
  ('zerounoweb.it',           'ZeroUno',              4, 'https://www.zerounoweb.it/feed/', now(), 0),
  ('digital4.biz',            'Digital4',             4, 'https://www.digital4.biz/feed/', now(), 0)
on conflict (dominio) do update
  set feed            = coalesce(public.notizie_fonti.feed, excluded.feed),
      nome            = coalesce(public.notizie_fonti.nome, excluded.nome),
      feed_cercato_at = now(),
      -- chi era gia' conosciuta tiene il peso che si e' guadagnata
      peso            = greatest(public.notizie_fonti.peso, excluded.peso);

-- ── I DISTRIBUTORI DI COMUNICATI STAMPA, BLOCCATI DI PARTENZA ──────────
-- Non sono redazioni: sono servizi a pagamento dove chiunque pubblica il
-- proprio annuncio. Nel collaudo del giro in inglese uno di questi
-- (einnews) usciva in cima. Si sbloccano da soli mettendo `bloccata` a
-- false, se un domani servissero.
insert into public.notizie_fonti (dominio, nome, peso, bloccata, apparizioni)
values
  ('einnews.com',       'EIN Presswire',  3, true, 0),
  ('prnewswire.com',    'PR Newswire',    3, true, 0),
  ('businesswire.com',  'Business Wire',  3, true, 0),
  ('globenewswire.com', 'GlobeNewswire',  3, true, 0),
  ('accesswire.com',    'ACCESSWIRE',     3, true, 0),
  ('openpr.com',        'openPR',         3, true, 0)
on conflict (dominio) do update set bloccata = true;

-- ── controlli ──────────────────────────────────────────────────────────
select 'testate col feed' as cosa, count(*) as quante
  from public.notizie_fonti where feed is not null and feed <> ''
union all
select 'parole da evitare', count(*) from public.notizie_esclusioni
union all
select 'ricerche attive', count(*) from public.notizie_ricerche where attiva
union all
select 'fonti bloccate', count(*) from public.notizie_fonti where bloccata;
