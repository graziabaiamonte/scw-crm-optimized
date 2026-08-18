-- ═══════════════════════════════════════════════════════════════════════
-- BLOCCO 9 — CHI È ATTIVO PUÒ SCRIVERE (i dati operativi)
--
-- Finora scriveva solo la Proprietà: giusto per costruire, ma nel lavoro
-- vero Diletta che spunta uno step deve poterlo salvare. Da qui in poi:
--   · dati OPERATIVI (aziende, progetti, piani, preventivi…): scrive
--     chiunque sia ENTRATO e ATTIVO (utente_corrente() risponde solo per
--     gli attivi: chi è in attesa o sospeso resta fuori);
--   · dati di GOVERNO (utenti, gruppi, catalogo, sconti, impostazioni):
--     restano della Proprietà.
-- Le regole fini per ruolo (prezzi, fornitori, ognuno i suoi) verranno
-- dopo, tutte insieme.
-- ═══════════════════════════════════════════════════════════════════════

do $$
declare t text;
begin
  foreach t in array array[
    'aziende','contatti','assegnati','interazioni','note','documenti',
    'progetti','progetto_sezioni','progetto_step',
    'eventi','evento_partecipanti','compiti','compito_checklist',
    'piani','piano_righe',
    'preventivi','preventivo_righe','contratti','contratto_righe',
    'ticket','ticket_commenti','notifiche','cassaforte','progressivi']
  loop
    execute format('drop policy if exists "%s_scrittura" on public.%I', t, t);
    execute format(
      'create policy "%s_scrittura" on public.%I for all to authenticated
         using (public.utente_corrente() is not null)
         with check (public.utente_corrente() is not null)', t, t);
  end loop;
end;
$$;

-- controllo: per ogni tabella operativa la regola di scrittura è "attivi"
select tablename as tabella,
       count(*) filter (where policyname like '%_scrittura') as regole_scrittura
from pg_policies
where schemaname = 'public'
group by tablename
order by tablename;
