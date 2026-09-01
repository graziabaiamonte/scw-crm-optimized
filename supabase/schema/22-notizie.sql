-- ═══════════════════════════════════════════════════════════════════════
-- BLOCCO 22 — LA RASSEGNA DEL GIORNO (31/08/2026)
--
-- Un'icona in alto, accanto alla sveglia e alla campanella: le notizie
-- fresche del settore, aggiornate tre volte al giorno (9, 13, 16), da cui
-- gli operativi pescano contenuti per le newsletter e per i post social
-- di Scalaweb.
--
-- LE FONTI NON SI SCRIVONO A MANO. Si cerca per ARGOMENTO — le parole
-- chiave delle Aree Operative — e le testate escono da sole: chi copre
-- quel tema oggi. Il CRM tiene il conto di chi ricorre e di chi viene
-- RIPRESO da altri, e con quello si costruisce la reputazione. L'unico
-- comando manuale è il veto: una testata che non convince si blocca.
-- ═══════════════════════════════════════════════════════════════════════

-- ── LE RICERCHE: gli argomenti di ogni area ────────────────────────────
create table if not exists public.notizie_ricerche (
  id      text primary key,
  area_id text not null references public.aree_operative(id) on delete cascade,
  testo   text not null,
  attiva  boolean not null default true
);
create unique index if not exists notizie_ricerche_unica
  on public.notizie_ricerche (area_id, testo);

-- IL GIRO IN INGLESE (01/09/2026): su intelligenza artificiale e marketing
-- le notizie arrivano in Italia con qualche giorno di ritardo. Le ricerche
-- con lingua = 'en' si fanno sul mercato americano e servono ad ARRIVARE
-- PRIMA; l'adattamento in italiano lo fa chi scrive il post.
alter table public.notizie_ricerche
  add column if not exists lingua text not null default 'it';

-- ── LE FONTI: non si inseriscono, si SCOPRONO ──────────────────────────
-- Il peso parte da 3 e sale per chi ricorre e viene ripreso; `bloccata`
-- è il veto di casa: quella testata non compare più.
create table if not exists public.notizie_fonti (
  dominio     text primary key,
  nome        text,
  peso        numeric not null default 3 check (peso >= 1 and peso <= 5),
  apparizioni integer not null default 0,
  bloccata    boolean not null default false,
  vista_at    timestamptz
);

-- IL FEED DELLA TESTATA (01/09/2026): quando una fonte si e' guadagnata il
-- peso, il CRM le cerca da solo il canale RSS sul sito e da li' in poi la
-- legge PER INTERO, non solo quel che passa dai motori di ricerca. Nessuno
-- incolla indirizzi: `feed` lo trova la macchina. Stringa vuota = cercato e
-- non trovato (certe testate bloccano i robot), cosi' non si ritenta a ogni
-- giro; `feed_cercato_at` dice quando riprovare.
alter table public.notizie_fonti
  add column if not exists feed            text;
alter table public.notizie_fonti
  add column if not exists feed_cercato_at timestamptz;

-- ── LE NOTIZIE ─────────────────────────────────────────────────────────
-- L'id è l'impronta del TITOLO ripulito: la stessa notizia raccontata da
-- più testate resta UNA riga, con `riprese` che dice da quante.
create table if not exists public.notizie (
  id            text primary key,
  titolo        text not null,
  link          text not null,
  dominio       text,
  fonte_nome    text,
  area_id       text references public.aree_operative(id) on delete cascade,
  pubblicata_at timestamptz,
  raccolta_at   timestamptz not null default now(),
  punteggio     numeric not null default 0,
  motivo        text,
  riprese       integer not null default 1,
  aperta_da     text[] not null default '{}'
);

-- TIENILA DA PARTE (01/09/2026): la rassegna si ripulisce dopo una
-- settimana, ma quello che qualcuno ha messo da parte NON si cancella —
-- serve il venerdi', quando si costruisce la newsletter con la roba di
-- tutti i giorni precedenti.
alter table public.notizie
  add column if not exists tenuta_da text[] not null default '{}';
-- da quale giro in lingua arriva (vedi notizie_ricerche.lingua)
alter table public.notizie
  add column if not exists lingua    text not null default 'it';
create index if not exists notizie_area on public.notizie (area_id, punteggio desc);
create index if not exists notizie_quando on public.notizie (raccolta_at desc);

-- ── LE RACCOLTE FATTE: le finestre 9 / 13 / 16 ─────────────────────────
-- L'id è "2026-08-31-09": così la finestra si fa UNA volta sola, anche se
-- entrano dieci persone insieme (la chiave primaria fa da lucchetto).
create table if not exists public.notizie_raccolte (
  id       text primary key,
  fatta_at timestamptz not null default now(),
  quante   integer not null default 0
);

-- ── REGOLE DI ACCESSO ──────────────────────────────────────────────────
-- Legge chi è entrato; a scrivere è solo il motore del CRM, che usa la
-- chiave di servizio e non passa da queste regole.
do $$
declare t text;
begin
  foreach t in array array['notizie', 'notizie_fonti', 'notizie_ricerche',
                           'notizie_raccolte']
  loop
    execute format('alter table public.%I enable row level security', t);
    execute format('drop policy if exists "%s_lettura" on public.%I', t, t);
    execute format(
      'create policy "%s_lettura" on public.%I for select to authenticated using (true)',
      t, t);
    -- il veto sulle fonti e la modifica delle ricerche: solo amministrazione
    execute format('drop policy if exists "%s_scrittura" on public.%I', t, t);
    execute format(
      'create policy "%s_scrittura" on public.%I for all to authenticated
         using (public.e_amministratore()) with check (public.e_amministratore())',
      t, t);
  end loop;
end;
$$;

-- ── LE RICERCHE DI PARTENZA, area per area ─────────────────────────────
-- Ricavate dai servizi che Scalaweb vende davvero (documento delle aree).
-- Si aggiungono e si tolgono quando volete: qui c'è solo il primo giro.
insert into public.notizie_ricerche (id, area_id, testo)
select md5(a.id || ':' || r.testo), a.id, r.testo
  from public.aree_operative a
  join (values
    ('Grafica e Immagine Aziendale', 'brand identity'),
    ('Grafica e Immagine Aziendale', 'rebranding aziendale'),
    ('Grafica e Immagine Aziendale', 'logo design'),
    ('Grafica e Immagine Aziendale', 'tendenze grafiche'),

    ('Siti Web ed E-Commerce', 'e-commerce Italia'),
    ('Siti Web ed E-Commerce', 'accessibilita siti web'),
    ('Siti Web ed E-Commerce', 'sicurezza WordPress'),
    ('Siti Web ed E-Commerce', 'web design tendenze'),

    ('Marketing e Social Media', 'Meta Ads novita'),
    ('Marketing e Social Media', 'Google Ads aggiornamenti'),
    ('Marketing e Social Media', 'algoritmo Instagram'),
    ('Marketing e Social Media', 'LinkedIn marketing B2B'),

    ('Foto, Video ed Eventi', 'video marketing aziende'),
    ('Foto, Video ed Eventi', 'reels e short video'),
    ('Foto, Video ed Eventi', 'eventi aziendali'),

    ('Strategia ed Analisi', 'trasformazione digitale PMI'),
    ('Strategia ed Analisi', 'KPI marketing'),
    ('Strategia ed Analisi', 'Google Analytics novita'),

    ('Privacy e Sicurezza Informatica', 'GDPR aziende'),
    ('Privacy e Sicurezza Informatica', 'Garante privacy provvedimento'),
    ('Privacy e Sicurezza Informatica', 'NIS2'),
    ('Privacy e Sicurezza Informatica', 'ransomware PMI'),
    ('Privacy e Sicurezza Informatica', 'whistleblowing aziende'),
    ('Privacy e Sicurezza Informatica', 'videosorveglianza privacy'),

    ('Dati e Intelligenza Artificiale', 'intelligenza artificiale aziende'),
    ('Dati e Intelligenza Artificiale', 'AI Act'),
    ('Dati e Intelligenza Artificiale', 'automazione processi aziendali'),
    ('Dati e Intelligenza Artificiale', 'business intelligence PMI'),

    ('Software e Soluzioni Digitali', 'software gestionale PMI'),
    ('Software e Soluzioni Digitali', 'CRM aziende'),
    ('Software e Soluzioni Digitali', 'integrazione gestionale e-commerce'),
    ('Software e Soluzioni Digitali', 'app aziendali')
  ) as r(area, testo) on r.area = a.nome
on conflict (area_id, testo) do nothing;

-- ── LA LINGUA DEL SETTORE (01/09/2026) ─────────────────────────────────
-- Le testate escono da sole, ma rispondono alle PAROLE che usiamo: con
-- termini generici ("logo design") risponde la stampa economica, non i
-- magazine di grafica, che parlano di packaging, identita' visiva, caratteri
-- tipografici. Quindi per le aree visive si cerca con il vocabolario del
-- mestiere. Restano parole, non indirizzi: nessuna testata e' scritta qui.
insert into public.notizie_ricerche (id, area_id, testo)
select md5(a.id || ':' || r.testo), a.id, r.testo
  from public.aree_operative a
  join (values
    ('Grafica e Immagine Aziendale', 'packaging design'),
    ('Grafica e Immagine Aziendale', 'identita visiva aziendale'),
    ('Grafica e Immagine Aziendale', 'restyling logo azienda'),
    ('Grafica e Immagine Aziendale', 'caratteri tipografici'),
    ('Grafica e Immagine Aziendale', 'premi design'),

    ('Foto, Video ed Eventi', 'fotografia di prodotto'),
    ('Foto, Video ed Eventi', 'produzione video aziendale'),
    ('Foto, Video ed Eventi', 'live streaming eventi'),
    -- il mondo eventi ha una stampa sua (fiere, congressi, allestimenti):
    -- con «eventi aziendali» risponde la cronaca, con queste risponde il
    -- settore. Le ultime due servono anche ai venditori: sapere che fiera
    -- arriva vuol dire sapere a chi proporre lo stand e il video.
    ('Foto, Video ed Eventi', 'organizzazione congressi'),
    ('Foto, Video ed Eventi', 'allestimenti fieristici'),
    ('Foto, Video ed Eventi', 'event marketing aziende'),
    ('Foto, Video ed Eventi', 'fiere di settore Italia'),
    ('Foto, Video ed Eventi', 'calendario fiere'),

    ('Marketing e Social Media', 'influencer marketing'),
    ('Marketing e Social Media', 'social commerce'),
    ('Marketing e Social Media', 'comunicazione brand moda'),

    ('Siti Web ed E-Commerce', 'UX design siti'),
    ('Siti Web ed E-Commerce', 'velocita sito Core Web Vitals')
  ) as r(area, testo) on r.area = a.nome
on conflict (area_id, testo) do nothing;

-- ── IL GIRO IN INGLESE: arrivare prima ─────────────────────────────────
-- Su AI e marketing le notizie arrivano in Italia con qualche giorno di
-- ritardo. Queste ricerche girano sul mercato americano: servono per i post
-- e i reel, dove pubblicare per primi conta. Vanno ADATTATE in italiano da
-- chi scrive — in rassegna hanno la targhetta EN.
insert into public.notizie_ricerche (id, area_id, testo, lingua)
select md5(a.id || ':' || r.testo), a.id, r.testo, 'en'
  from public.aree_operative a
  join (values
    ('Dati e Intelligenza Artificiale', 'AI marketing'),
    ('Dati e Intelligenza Artificiale', 'generative AI business'),
    ('Marketing e Social Media', 'social media trends'),
    ('Marketing e Social Media', 'Instagram algorithm update'),
    ('Siti Web ed E-Commerce', 'ecommerce trends'),
    ('Grafica e Immagine Aziendale', 'design trends'),
    ('Foto, Video ed Eventi', 'short video marketing'),
    ('Privacy e Sicurezza Informatica', 'data privacy regulation')
  ) as r(area, testo) on r.area = a.nome
on conflict (area_id, testo) do nothing;

-- controllo: quante ricerche per area (le aree senza ricerche non compaiono)
select a.nome as area, count(r.id) as ricerche
  from public.aree_operative a
  left join public.notizie_ricerche r on r.area_id = a.id
 group by a.nome
 order by a.nome;
