-- 153 · Aggancio delle pagine Meta e degli account pubblicitari alle aziende (28/11/2026)
-- Per il report mensile automatico: le pagine e gli account che il gettone
-- Meta del CRM vede già (utente di sistema crm-insightsanalisi), collegati
-- alle aziende giuste. Gallia, Spatium e Scalaweb erano già collegate.
-- Blue Synt: account pubblicitario chiuso, non collegato. Il Mulino: non è
-- un'azienda del CRM.

update public.aziende set meta_pagina_id = '1125866353934054', meta_pagina_nome = 'Decam Meccanica', meta_instagram = 'decam_meccanica', aggiornato_at = now() where id = 'bf67c938-28be-4156-9abd-549ec24980d1';

update public.aziende set meta_pagina_id = '100170403112744', meta_pagina_nome = 'Hats Fai da Te', meta_instagram = 'hatsfaidate', meta_ad_account = 'act_1750918395563461', aggiornato_at = now() where id = 'd4f9c7c6-4253-415c-8012-8440dcb7f919';

update public.aziende set meta_pagina_id = '1517721065123624', meta_pagina_nome = 'IL PATIO - Cabella', meta_instagram = 'ilpatio_cabella', aggiornato_at = now() where id = '9b9f9cb4-c5cc-4b62-9091-439a49798c06';

update public.aziende set meta_ad_account = 'act_2483804305394784', aggiornato_at = now() where id = 'ed4d8bb1-4a72-415d-8a09-3831e4446bea';

update public.aziende set meta_pagina_id = '538958599301889', meta_pagina_nome = 'noicompriamometalli.it', meta_instagram = 'noicompriamometalli.it', aggiornato_at = now() where id = 'e9e0c5fb-4e97-4ebe-a0d4-f65ff0fdda90';

update public.aziende set meta_pagina_id = '570220646184839', meta_pagina_nome = 'NotApp', meta_instagram = 'notapp_official', meta_ad_account = 'act_1541246434346138', aggiornato_at = now() where id = 'ce59c3e2-0e1a-4a92-b353-cc8ee34e3bf4';

update public.aziende set meta_pagina_id = '101628212495590', meta_pagina_nome = '__sweetycakes__', meta_instagram = '__sweetycakes__', meta_ad_account = 'act_1030647439665219', aggiornato_at = now() where id = '8e0c45b7-8ae7-4e49-8c98-f663e515907d';

update public.aziende set meta_pagina_id = '1679143739033884', meta_pagina_nome = 'VE.CO Spa', meta_instagram = 'veco.spa', meta_ad_account = 'act_588815150925818', aggiornato_at = now() where id = 'fb5b5c5e-e1a2-4aef-9595-e59ec48ca98f';

-- Controllo: attese 10 aziende con la pagina Meta (le 3 di prima + 7; Monolab ha solo l'account pubblicitario)
select count(*) as con_pagina_meta from public.aziende where meta_pagina_id is not null;
