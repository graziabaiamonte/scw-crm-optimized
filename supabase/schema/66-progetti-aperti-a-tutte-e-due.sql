-- ═══════════════════════════════════════════════════════════════════════
-- BLOCCO 66 (FACOLTATIVO) — I PROGETTI APERTI ASSEGNATI A TUTTE E DUE
-- LE OPERATIVE (01/10/2026)
--
-- Da oggi i progetti nuovi nascono assegnati a Diletta E a Kristal (tranne
-- la Privacy). Qui si fa lo stesso sui progetti già aperti: al 01/10 erano
-- 86 su 249 quelli assegnati a una sola delle due o a nessuna.
-- Si toccano SOLO i progetti non conclusi e senza la specializzazione
-- Privacy; chi era già assegnato resta assegnato.
-- ⚠️ Lanciarlo quando le Operative non stanno lavorando sui progetti, e far
-- ricaricare i CRM aperti (Ctrl+F5) subito dopo.
-- ═══════════════════════════════════════════════════════════════════════

update public.progetti set assegnati_a = array['diletta', 'kristal'], assegnati_nomi = array['Diletta', 'Kristal'], aggiornato_at = now() where coalesce(stato, '') <> 'completato' and coalesce(fatto, false) = false and not ('privacy' = any(coalesce(specializzazioni, '{}'))) and not (coalesce(assegnati_a, '{}') @> array['diletta', 'kristal']);

-- controllo: sui progetti aperti non Privacy deve restare una riga sola, con tutte e due
select assegnati_a, count(*) from public.progetti where coalesce(stato, '') <> 'completato' and coalesce(fatto, false) = false and not ('privacy' = any(coalesce(specializzazioni, '{}'))) group by assegnati_a;
