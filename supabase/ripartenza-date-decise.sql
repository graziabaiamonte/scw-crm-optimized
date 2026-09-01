-- ═══════════════════════════════════════════════════════════════════════
-- RIPARTENZA DELLE DATE — 01/09/2026
--
-- COSA CAMBIA. Fino a ieri, accettando un preventivo, il CRM decideva da
-- solo il mese di ogni giro e la sua consegna (giro 1 a settembre, giro 2 a
-- ottobre, consegna a fine mese...). Da oggi i progetti nascono NUMERATI e
-- SENZA DATA — «1 di 12 ... 12 di 12» — e quando farli lo decide chi
-- lavora, mettendo la data dalla Sveglia. L'unica data che il CRM
-- calendarizza da solo e' la CONSEGNA DEL PREVENTIVO, una per preventivo,
-- che vale per tutto quello che contiene.
--
-- PERCHE' SI BUTTA QUELLO CHE C'E'. I 24 giri gia' nati si porterebbero in
-- giro mesi e consegne che nessuno ha pattuito, e il ricalcolo a posteriori
-- non esiste. Erano prove: si azzerano e si riaccetta il preventivo.
--
-- ⚠️ PRIMA DI LANCIARE: chiudere il CRM su TUTTI i computer. Una pagina
-- aperta rispinge su la sua copia in pochi secondi e la cancellazione si
-- disfa (successo il 23/08 con la Spatium doppia e il 31/08 coi 134
-- progetti). Nel codice i 24 giri e i 2 piani sono gia' nel registro delle
-- «cancellate per sempre», e ogni browser li butta da se' al primo accesso:
-- ma il registro protegge DOPO, non durante.
--
-- DOPO: riaprire il CRM, ricaricare (F5) e premere «Accetta» sul preventivo
-- Spatium. I 12 giri rinasceranno numerati e senza data, pronti perche' gli
-- operativi decidano quando farli.
-- ═══════════════════════════════════════════════════════════════════════

-- ── quello che c'e' adesso (da confrontare col dopo) ───────────────────
select 'PRIMA' as quando, 'progetti' as cosa, count(*) as righe from public.progetti
union all select 'PRIMA', 'sezioni',     count(*) from public.progetto_sezioni
union all select 'PRIMA', 'step',        count(*) from public.progetto_step
union all select 'PRIMA', 'piani',       count(*) from public.piani
union all select 'PRIMA', 'piano_righe', count(*) from public.piano_righe
union all select 'PRIMA', 'preventivi accettati', count(*)
  from public.preventivi where stato = 'accettato';

-- ── si butta: step e sezioni cadono per cascata, ma si e' espliciti ────
delete from public.piano_righe;
delete from public.piani;
delete from public.progetto_step;
delete from public.progetto_sezioni;
delete from public.progetti;

-- ── il preventivo torna «pronto», da riaccettare col calcolo nuovo ─────
-- (la sua data «Scadenza esecuzione lavori» resta: da oggi e' l'UNICA che
-- il CRM mette a calendario)
update public.preventivi
   set stato = 'pronto'
 where stato = 'accettato';

-- ── controllo finale: devono essere tutti zero, tranne i preventivi ────
select 'DOPO' as quando, 'progetti' as cosa, count(*) as righe from public.progetti
union all select 'DOPO', 'sezioni',     count(*) from public.progetto_sezioni
union all select 'DOPO', 'step',        count(*) from public.progetto_step
union all select 'DOPO', 'piani',       count(*) from public.piani
union all select 'DOPO', 'piano_righe', count(*) from public.piano_righe
union all select 'DOPO', 'preventivi accettati', count(*)
  from public.preventivi where stato = 'accettato'
union all select 'DOPO', 'preventivi in tutto', count(*) from public.preventivi
union all select 'DOPO', 'aziende (intatte)',   count(*) from public.aziende
union all select 'DOPO', 'servizi (intatti)',   count(*) from public.servizi;
