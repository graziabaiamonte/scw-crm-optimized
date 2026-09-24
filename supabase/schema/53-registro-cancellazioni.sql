-- ═══════════════════════════════════════════════════════════════════════
-- BLOCCO 53 — IL REGISTRO DELLE COSE CANCELLATE
-- (24/09/2026, richiesta dell utente: «se uno cancella qualcosa e perche
-- si cancelli definitivamente, senza piu riesumarsi»)
--
-- IL PROBLEMA. Il CRM capiva che avevi cancellato qualcosa confrontando
-- l elenco di adesso con quello visto un attimo prima, e quel confronto
-- viveva SOLO nella memoria della pagina aperta: chiudi o ricarica, e se
-- ne dimenticava. Cosi una riga tolta poteva tornare — bastava un altro
-- computer, o una scheda rimasta aperta, che l avesse ancora in casa.
-- Era gia successo: in `riparazioni.ts` c e una lista di id scritta a
-- mano, usata due volte proprio per fermare righe che risorgevano.
--
-- LA CURA. Quando una cancellazione va a buon fine sul database, il CRM
-- scrive qui una LAPIDE: «questa riga e morta». Le lapidi viaggiano come
-- tutto il resto, quindi ogni computer le impara, e da quel momento la
-- riga non entra piu ne nella copia locale ne in quella che scende dal
-- database. Se qualcuno l avesse fatta risorgere, la prima spinta la
-- ricancella da sola.
--
-- ⚠️ UNA LAPIDE SI SCRIVE SOLO DOPO CHE IL DATABASE HA CONFERMATO la
-- cancellazione, e mai per una sparizione sospetta: il freno che ferma le
-- cancellazioni di massa viene prima. Una lapide sbagliata si toglie a
-- mano con `riesuma()` dalla console.
--
-- La tabella e minuscola: una riga per ogni cosa cancellata, cinque
-- colonne. Non si tocca nessun dato esistente.
--
-- ⚠️ PRIMA DI LANCIARLO: chiudere o ricaricare il CRM su OGNI computer.
-- ═══════════════════════════════════════════════════════════════════════

-- ── 1. LA TABELLA ─────────────────────────────────────────────────────
-- id = "<chiave dello store>|<id della riga>", cosi e una riga con un id
-- suo e si sincronizza con la stessa macchina di tutte le altre.
create table if not exists public.cancellati (
  id       text primary key,
  chiave   text not null,
  riga_id  text not null,
  quando   timestamptz not null default now(),
  chi_id   text,
  chi_nome text
);

create index if not exists cancellati_chiave on public.cancellati (chiave);

-- ── 2. CHI PUO LEGGERLA E SCRIVERLA ───────────────────────────────────
-- La legge chiunque sia entrato: se non la leggi, non sai che quella riga
-- e morta e la rimandi su. La scrive chi puo cancellare, cioe le stesse
-- regole delle tabelle da cui le righe vengono tolte.
alter table public.cancellati enable row level security;

drop policy if exists "cancellati_lettura" on public.cancellati;
create policy "cancellati_lettura" on public.cancellati
  for select to authenticated
  using (true);

drop policy if exists "cancellati_scrittura" on public.cancellati;
create policy "cancellati_scrittura" on public.cancellati
  for all to authenticated
  using (public.e_amministratore())
  with check (public.e_amministratore());

-- ── 3. IL CANALE LIVE ─────────────────────────────────────────────────
-- Cosi una cancellazione fatta da un collega arriva subito agli altri,
-- invece di aspettare il giro di sincronizzazione.
-- ⚠️ Se un giorno si rilancia il blocco, QUESTA RIGA dara errore
-- («gia presente»): si salta, non serve altro.
alter publication supabase_realtime add table public.cancellati;

-- ── 4. CONTROLLO ──────────────────────────────────────────────────────
select count(*) as lapidi from public.cancellati;
