-- ═══════════════════════════════════════════════════════════════════════
-- TRAVASO DEI DATI VERI — blocchi 1 e 2
-- Fonte: dati-backup/crm-backup-2026-08-18.json (il browser dell'utente)
-- Si può rilanciare: le righe già presenti non vengono raddoppiate.
-- ═══════════════════════════════════════════════════════════════════════

-- ── UTENTI (4) ──
insert into public.utenti (id, nome, email, ruolo, accesso_totale, colore, creato_at) values ('diletta', 'Diletta', null, 'operativo', false, '#db2777', '2026-08-11T20:20:50.071Z') on conflict (id) do nothing;
insert into public.utenti (id, nome, email, ruolo, accesso_totale, colore, creato_at) values ('kristal', 'Kristal', null, 'operativo', false, '#7c3aed', '2026-08-11T20:20:50.071Z') on conflict (id) do nothing;
insert into public.utenti (id, nome, email, ruolo, accesso_totale, colore, creato_at) values ('simone', 'Simone', null, 'responsabile', false, '#2563eb', '2026-08-11T20:20:50.071Z') on conflict (id) do nothing;
insert into public.utenti (id, nome, email, ruolo, accesso_totale, colore, creato_at) values ('ceo', 'CEO', null, 'admin', false, '#d97706', '2026-08-11T20:20:50.071Z') on conflict (id) do nothing;

-- ── SPECIALIZZAZIONI (5) ──
insert into public.specializzazioni (id, nome, creato_at) values ('grafica', 'Grafica', '2026-08-13T14:57:24.025Z') on conflict (id) do nothing;
insert into public.specializzazioni (id, nome, creato_at) values ('marketing', 'Marketing', '2026-08-13T14:57:24.025Z') on conflict (id) do nothing;
insert into public.specializzazioni (id, nome, creato_at) values ('sviluppo', 'Sviluppo', '2026-08-13T14:57:24.025Z') on conflict (id) do nothing;
insert into public.specializzazioni (id, nome, creato_at) values ('interni', 'Progetti interni', '2026-08-13T14:57:24.025Z') on conflict (id) do nothing;
insert into public.specializzazioni (id, nome, creato_at) values ('preventivista', 'Preventivista', '2026-08-13T14:57:24.025Z') on conflict (id) do nothing;

-- ── CHI HA QUALI SPECIALIZZAZIONI (3) ──
insert into public.utente_specializzazioni (utente_id, specializzazione_id) values ('diletta', 'grafica') on conflict do nothing;
insert into public.utente_specializzazioni (utente_id, specializzazione_id) values ('diletta', 'sviluppo') on conflict do nothing;
insert into public.utente_specializzazioni (utente_id, specializzazione_id) values ('kristal', 'marketing') on conflict do nothing;

-- ── GRUPPI (4) ──
insert into public.gruppi (id, nome, padre_id, livello, creato_at) values ('81e53c32-8082-4cc5-99f0-626b50a53af7', 'Operativi', null, null, '2026-08-12T13:42:41.340Z') on conflict (id) do nothing;
insert into public.gruppi (id, nome, padre_id, livello, creato_at) values ('d56ed4ed-8a8b-4109-b2e0-1202d74b776b', 'Proprietà', null, null, '2026-08-12T13:42:53.956Z') on conflict (id) do nothing;
insert into public.gruppi (id, nome, padre_id, livello, creato_at) values ('114d8c6f-525a-4200-996d-c756782dfc62', 'Amministrazione', null, null, '2026-08-12T13:43:10.395Z') on conflict (id) do nothing;
insert into public.gruppi (id, nome, padre_id, livello, creato_at) values ('deaf0279-abcd-40eb-92bc-a95d274514c9', 'Venditori', null, null, '2026-08-12T13:43:20.739Z') on conflict (id) do nothing;

-- ── CHI STA IN QUALE GRUPPO (4) ──
insert into public.gruppo_membri (gruppo_id, utente_id) values ('81e53c32-8082-4cc5-99f0-626b50a53af7', 'diletta') on conflict do nothing;
insert into public.gruppo_membri (gruppo_id, utente_id) values ('81e53c32-8082-4cc5-99f0-626b50a53af7', 'kristal') on conflict do nothing;
insert into public.gruppo_membri (gruppo_id, utente_id) values ('d56ed4ed-8a8b-4109-b2e0-1202d74b776b', 'ceo') on conflict do nothing;
insert into public.gruppo_membri (gruppo_id, utente_id) values ('114d8c6f-525a-4200-996d-c756782dfc62', 'simone') on conflict do nothing;

-- ── VOCI DI MENÙ PER GRUPPO (0) ──
-- nessuna: gli accessi per gruppo vanno rifatti in Super Admin (il browser
-- si era ripulito e quella parte non era ancora stata risalvata).

-- ── AZIENDE (2) ──
insert into public.aziende (id, nome, azienda, telefono, email, settori, settore, indirizzo, via, citta, provincia, cap, lat, lng, tipo, relazione, stage, venditore_id, quando, note, fonte, temperatura, valore_potenziale, motivo_perdita, tags, cliente_dal, giorni_preparazione, giorni_ok_cliente, membro_di_id, fatto, creato_da_id, creato_da_nome, creato_at) values ('9650e20e-fd69-4f42-b991-5a6ec8db787d', 'test2', 'test2', 'test2', null, '{}', 'test2', 'test2, test2 test2 (TEST)', 'test2', 'test2', 'TEST', 'test2', null, null, 'lead', 'cliente', 'vinto', null, null, 'test2', 'import', 'freddo', null, null, array['test2'], '2026-08-10T08:31:23.723Z', null, null, null, false, null, null, '2026-08-10T08:26:07.443Z') on conflict (id) do nothing;
insert into public.aziende (id, nome, azienda, telefono, email, settori, settore, indirizzo, via, citta, provincia, cap, lat, lng, tipo, relazione, stage, venditore_id, quando, note, fonte, temperatura, valore_potenziale, motivo_perdita, tags, cliente_dal, giorni_preparazione, giorni_ok_cliente, membro_di_id, fatto, creato_da_id, creato_da_nome, creato_at) values ('a0d90e6f-b99f-4407-814f-460d39ae1826', 'test mario', 'test srl', '123123123', null, '{}', 'Industria tessile', null, null, null, null, null, null, null, 'lead', 'contatto', 'appuntamento', null, null, 'Importante asdasdqweqew', 'sito', 'tiepido', 1000, null, array['Test1'], '2026-07-15T19:27:28.874Z', null, null, null, true, null, null, '2026-07-15T19:27:20.010Z') on conflict (id) do nothing;

-- ── CONTATTI, cioè le persone dentro l'azienda (2) ──
insert into public.contatti (id, nome, azienda_id, azienda_nome, ruolo, telefono, email, note, assegnato_a, creato_da_id, creato_da_nome, creato_at) values ('24241e20-e8d3-45ee-a10a-20ccb9392e45', 'Test di contatto 2', null, null, null, null, null, null, null, null, null, '2026-08-13T15:04:15.227Z') on conflict (id) do nothing;
insert into public.contatti (id, nome, azienda_id, azienda_nome, ruolo, telefono, email, note, assegnato_a, creato_da_id, creato_da_nome, creato_at) values ('4124fa05-2235-4448-95af-3e421ff7a395', 'Test di contatto 1', null, null, null, null, null, null, null, null, null, '2026-08-13T15:04:05.755Z') on conflict (id) do nothing;

-- ── INTERAZIONI (2 su 2) ──
insert into public.interazioni (id, azienda_id, tipo, testo, data) values ('cda0c5fb-b832-454d-950b-090cc74f8c4f', 'a0d90e6f-b99f-4407-814f-460d39ae1826', 'chiamata', 'Chiamata con appuntamento preso domani', '2026-07-15T19:37:16.088Z') on conflict (id) do nothing;
insert into public.interazioni (id, azienda_id, tipo, testo, data) values ('24209f0c-2336-4d93-83f3-902a433e472a', 'a0d90e6f-b99f-4407-814f-460d39ae1826', 'chiamata', null, '2026-07-15T19:37:06.277Z') on conflict (id) do nothing;

-- ── CHI SEGUE LE AZIENDE (0) ──

-- ── CONTROLLO FINALE ──
select 'utenti' as tabella, count(*) from public.utenti
union all select 'specializzazioni', count(*) from public.specializzazioni
union all select 'utente_specializzazioni', count(*) from public.utente_specializzazioni
union all select 'gruppi', count(*) from public.gruppi
union all select 'gruppo_membri', count(*) from public.gruppo_membri
union all select 'gruppo_sezioni', count(*) from public.gruppo_sezioni
union all select 'aziende', count(*) from public.aziende
union all select 'contatti', count(*) from public.contatti
union all select 'interazioni', count(*) from public.interazioni
union all select 'assegnati', count(*) from public.assegnati
order by 1;
