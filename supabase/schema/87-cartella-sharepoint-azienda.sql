-- BLOCCO 87 — LA CARTELLA SHAREPOINT LEGATA ALL'AZIENDA (13/10/2026)
--
-- Richiesta dell'utente: rinominare un'azienda non deve più far perdere i
-- collegamenti con SharePoint (il caso Canobbio: due cartelle, file divisi).
-- Prima la cartella del cliente si ritrovava SOLO dal nome. Da ora
-- l'azienda si ricorda il CODICE della sua cartella su «Progetti Attivi»:
-- preventivo accettato, scheda d'ordine, contratto e «scegli» nei PED la
-- ritrovano qualunque nome abbiano l'azienda o la cartella.
--  · cartella_sp_id: il codice della cartella (quello che conta)
--  · cartella_sp_nome, cartella_sp_url: da mostrare nella scheda azienda
-- In fondo: il collegamento delle 38 cartelle trovate oggi col nome
-- (letto da SharePoint il 13/10/2026). Le altre aziende si collegano da
-- sole al primo preventivo accettato o dalla scheda azienda.
--
-- ⚠️ Va lanciato PRIMA di pubblicare il codice nuovo.
-- Scritto senza $$ e senza ; dentro i testi.

alter table public.aziende add column if not exists cartella_sp_id text;
alter table public.aziende add column if not exists cartella_sp_nome text;
alter table public.aziende add column if not exists cartella_sp_url text;

-- ── i collegamenti (solo dove non ce n'è già uno) ──────────────────────
-- Antico Molino  →  Antico Molino
update public.aziende set cartella_sp_id = '014UHEA2IK4SZFXXXOMZBZQFHEJZSIMKPA', cartella_sp_nome = 'Antico Molino', cartella_sp_url = 'https://scalaweborg.sharepoint.com/sites/DatiClienti/Progetti%20Attivi/Antico%20Molino' where id = '7250683f-b297-463a-91e2-3b9e40deb4df' and cartella_sp_id is null;
-- Bluesynt  →  Bluesynt
update public.aziende set cartella_sp_id = '014UHEA2L2FK6HLLT5CVAYYNDNZNSTYGIV', cartella_sp_nome = 'Bluesynt', cartella_sp_url = 'https://scalaweborg.sharepoint.com/sites/DatiClienti/Progetti%20Attivi/Bluesynt' where id = 'a3e4362b-2a35-46b6-849f-b4ee5a057bd6' and cartella_sp_id is null;
-- CANOBBIO TEXTILE ENGINEERING S.R.L.  →  CANOBBIO TEXTILE ENGINEERING S.R.L
update public.aziende set cartella_sp_id = '014UHEA2OZC7EOX23YFRBLYVXH3SEUBNEI', cartella_sp_nome = 'CANOBBIO TEXTILE ENGINEERING S.R.L', cartella_sp_url = 'https://scalaweborg.sharepoint.com/sites/DatiClienti/Progetti%20Attivi/CANOBBIO%20TEXTILE%20ENGINEERING%20S.R.L' where id = '0ebbac79-5a6a-43b5-9008-400ef4eec89d' and cartella_sp_id is null;
-- Cooperativa Mitilicoltori  →  Cooperativa Mitilicoltori
update public.aziende set cartella_sp_id = '014UHEA2NKZ7Z4LVK6LNDY6YDMLS5H3L4Z', cartella_sp_nome = 'Cooperativa Mitilicoltori', cartella_sp_url = 'https://scalaweborg.sharepoint.com/sites/DatiClienti/Progetti%20Attivi/Cooperativa%20Mitilicoltori' where id = 'f2b190ae-c382-402b-ada5-7e831195734c' and cartella_sp_id is null;
-- Creattiva SRL  →  Creattiva SRL
update public.aziende set cartella_sp_id = '014UHEA2OTPY2LCOSU3RHYI3XXQPPKV3UI', cartella_sp_nome = 'Creattiva SRL', cartella_sp_url = 'https://scalaweborg.sharepoint.com/sites/DatiClienti/Progetti%20Attivi/Creattiva%20SRL' where id = '481be9a2-48ec-4604-b19c-915428ab1590' and cartella_sp_id is null;
-- Decam  →  Decam
update public.aziende set cartella_sp_id = '014UHEA2OWR3I5XEZATBGZYV4ZIK2WHBNL', cartella_sp_nome = 'Decam', cartella_sp_url = 'https://scalaweborg.sharepoint.com/sites/DatiClienti/Progetti%20Attivi/Decam' where id = 'bf67c938-28be-4156-9abd-549ec24980d1' and cartella_sp_id is null;
-- Dione Community  →  Dione Community
update public.aziende set cartella_sp_id = '014UHEA2IJ5D7MSEKMKREZP7SQUKMCTUX7', cartella_sp_nome = 'Dione Community', cartella_sp_url = 'https://scalaweborg.sharepoint.com/sites/DatiClienti/Progetti%20Attivi/Dione%20Community' where id = 'd2f6fa98-5978-4e90-9741-19a477ee58ff' and cartella_sp_id is null;
-- DOLCERIA DEL MORO  →  DOLCERIA DEL MORO
update public.aziende set cartella_sp_id = '014UHEA2JADVZOMKVRDBGYIJFGNJJ26JCE', cartella_sp_nome = 'DOLCERIA DEL MORO', cartella_sp_url = 'https://scalaweborg.sharepoint.com/sites/DatiClienti/Progetti%20Attivi/DOLCERIA%20DEL%20MORO' where id = '6928eb63-ddb0-4344-abd3-11f66e90a4a7' and cartella_sp_id is null;
-- EKY  →  Eky
update public.aziende set cartella_sp_id = '014UHEA2KHBADPF4DNYVF32KUM7DD5DNWJ', cartella_sp_nome = 'Eky', cartella_sp_url = 'https://scalaweborg.sharepoint.com/sites/DatiClienti/Progetti%20Attivi/Eky' where id = '153543f8-8088-48f4-b408-6dd57b5858f7' and cartella_sp_id is null;
-- Elena Kolt  →  Elena Kolt
update public.aziende set cartella_sp_id = '014UHEA2P5QVYBYLUTOVB2RQZKTEVYSCWW', cartella_sp_nome = 'Elena Kolt', cartella_sp_url = 'https://scalaweborg.sharepoint.com/sites/DatiClienti/Progetti%20Attivi/Elena%20Kolt' where id = '01b37911-6737-43c6-bdf6-f4a5e91c7357' and cartella_sp_id is null;
-- Eplastic  →  Eplastic
update public.aziende set cartella_sp_id = '014UHEA2PENNHSZ7WJEVCIPR7UXBLBCDP3', cartella_sp_nome = 'Eplastic', cartella_sp_url = 'https://scalaweborg.sharepoint.com/sites/DatiClienti/Progetti%20Attivi/Eplastic' where id = 'c5ac6c4c-677a-4119-b139-6cd52e146518' and cartella_sp_id is null;
-- Esseci Tecnica  →  Esseci tecnica
update public.aziende set cartella_sp_id = '014UHEA2N7W5ROF57NTBHL5FZ2AWK64PXQ', cartella_sp_nome = 'Esseci tecnica', cartella_sp_url = 'https://scalaweborg.sharepoint.com/sites/DatiClienti/Progetti%20Attivi/Esseci%20tecnica' where id = '9f12d39f-d01f-49b1-a75b-9a2bb95b148a' and cartella_sp_id is null;
-- Estremidiluce  →  Estremidiluce
update public.aziende set cartella_sp_id = '014UHEA2N4PEHPAEONAVGYX5CUZZIGRRJG', cartella_sp_nome = 'Estremidiluce', cartella_sp_url = 'https://scalaweborg.sharepoint.com/sites/DatiClienti/Progetti%20Attivi/Estremidiluce' where id = '793f8bdb-e723-4f7c-ba0f-8a4f09e7d573' and cartella_sp_id is null;
-- Foundry shell casting  →  Foundry Shell casting
update public.aziende set cartella_sp_id = '014UHEA2KSYLHAE6NT7FFL44FLX6U64VQZ', cartella_sp_nome = 'Foundry Shell casting', cartella_sp_url = 'https://scalaweborg.sharepoint.com/sites/DatiClienti/Progetti%20Attivi/Foundry%20Shell%20casting' where id = '2fd5c58b-1d4a-4fa5-8b1e-ab798653ae89' and cartella_sp_id is null;
-- Gallia  →  Gallia
update public.aziende set cartella_sp_id = '014UHEA2K5BZUK4OJM3RHIKSYQ4FHVXY6K', cartella_sp_nome = 'Gallia', cartella_sp_url = 'https://scalaweborg.sharepoint.com/sites/DatiClienti/Progetti%20Attivi/Gallia' where id = '0ed845b8-aa84-48cd-a767-53568d4cc248' and cartella_sp_id is null;
-- Habitarea Partecipazioni S.p.a.  →  Habitarea Partecipazioni S.p.a
update public.aziende set cartella_sp_id = '014UHEA2LX47NHPMCLMRAJD7JXAG4K627V', cartella_sp_nome = 'Habitarea Partecipazioni S.p.a', cartella_sp_url = 'https://scalaweborg.sharepoint.com/sites/DatiClienti/Progetti%20Attivi/Habitarea%20Partecipazioni%20S.p.a' where id = 'c2b3b4dd-39a8-4882-8563-02696a5dcc54' and cartella_sp_id is null;
-- Hats  →  Hats
update public.aziende set cartella_sp_id = '014UHEA2K7MKABTC54Z5FYR7YWSPFNCGHG', cartella_sp_nome = 'Hats', cartella_sp_url = 'https://scalaweborg.sharepoint.com/sites/DatiClienti/Progetti%20Attivi/Hats' where id = 'd4f9c7c6-4253-415c-8012-8440dcb7f919' and cartella_sp_id is null;
-- Il Patio  →  Il Patio
update public.aziende set cartella_sp_id = '014UHEA2JT3XECKMUIPRCL5Y53DZK5ODFO', cartella_sp_nome = 'Il Patio', cartella_sp_url = 'https://scalaweborg.sharepoint.com/sites/DatiClienti/Progetti%20Attivi/Il%20Patio' where id = '9b9f9cb4-c5cc-4b62-9091-439a49798c06' and cartella_sp_id is null;
-- Leo Mec  →  Leo Mec
update public.aziende set cartella_sp_id = '014UHEA2PI3JHTHVE6SFBZNTICBJEFXQ77', cartella_sp_nome = 'Leo Mec', cartella_sp_url = 'https://scalaweborg.sharepoint.com/sites/DatiClienti/Progetti%20Attivi/Leo%20Mec' where id = '32a60115-2329-41a6-9903-d937164709bd' and cartella_sp_id is null;
-- Luisi SRL  →  Luisi SRL
update public.aziende set cartella_sp_id = '014UHEA2NR4ISYPAZ2NNHZEV7YTUN42DJT', cartella_sp_nome = 'Luisi SRL', cartella_sp_url = 'https://scalaweborg.sharepoint.com/sites/DatiClienti/Progetti%20Attivi/Luisi%20SRL' where id = '990a2a29-7fc3-490c-961f-22f7678ad9e7' and cartella_sp_id is null;
-- Matteo Pastore  →  Matteo Pastore
update public.aziende set cartella_sp_id = '014UHEA2NCWGJF7A6OZZD2ABQLWIH6RBJP', cartella_sp_nome = 'Matteo Pastore', cartella_sp_url = 'https://scalaweborg.sharepoint.com/sites/DatiClienti/Progetti%20Attivi/Matteo%20Pastore' where id = '2787f8ef-91c7-483f-a40f-af85c13a387a' and cartella_sp_id is null;
-- Meccanica Vera  →  Meccanica vera
update public.aziende set cartella_sp_id = '014UHEA2MAVG6PWCWWNZHLDG2RYYXG5QFS', cartella_sp_nome = 'Meccanica vera', cartella_sp_url = 'https://scalaweborg.sharepoint.com/sites/DatiClienti/Progetti%20Attivi/Meccanica%20vera' where id = '839bc1f4-81e6-40de-b2f0-4a533ac4ada6' and cartella_sp_id is null;
-- Mg Car Truck  →  Mg Car Truck
update public.aziende set cartella_sp_id = '014UHEA2MMAKKX42XZVZHZWHRZDVAH52HE', cartella_sp_nome = 'Mg Car Truck', cartella_sp_url = 'https://scalaweborg.sharepoint.com/sites/DatiClienti/Progetti%20Attivi/Mg%20Car%20Truck' where id = '1e4234ed-f4e1-4153-a307-6260fecc9f52' and cartella_sp_id is null;
-- Mil. Soc. a.r.l.  →  Mil. Soc. a.r.l
update public.aziende set cartella_sp_id = '014UHEA2OL7JYTFOCXQ5D3RIS265H7F3OY', cartella_sp_nome = 'Mil. Soc. a.r.l', cartella_sp_url = 'https://scalaweborg.sharepoint.com/sites/DatiClienti/Progetti%20Attivi/Mil.%20Soc.%20a.r.l' where id = 'e4c4b548-1f71-45c5-bc21-8e907653ec1f' and cartella_sp_id is null;
-- Mista  →  Mista
update public.aziende set cartella_sp_id = '014UHEA2LV27EHTSHDLFA3WORS244BIE2B', cartella_sp_nome = 'Mista', cartella_sp_url = 'https://scalaweborg.sharepoint.com/sites/DatiClienti/Progetti%20Attivi/Mista' where id = 'e3ea0e55-4a46-4558-bc50-156f22cc841b' and cartella_sp_id is null;
-- Mondo del ricambio  →  Mondo del ricambio
update public.aziende set cartella_sp_id = '014UHEA2OCHDL3PZHTDBH3JTFOO24OTPGO', cartella_sp_nome = 'Mondo del ricambio', cartella_sp_url = 'https://scalaweborg.sharepoint.com/sites/DatiClienti/Progetti%20Attivi/Mondo%20del%20ricambio' where id = '0ee9f36e-51fa-4967-bcd8-87a302686b7a' and cartella_sp_id is null;
-- Monolab  →  Monolab
update public.aziende set cartella_sp_id = '014UHEA2PFODOMND5SLNGYWC4DQYQOMMVT', cartella_sp_nome = 'Monolab', cartella_sp_url = 'https://scalaweborg.sharepoint.com/sites/DatiClienti/Progetti%20Attivi/Monolab' where id = 'ed4d8bb1-4a72-415d-8a09-3831e4446bea' and cartella_sp_id is null;
-- noicompriamometalli.it  →  noicompriamometalli.it
update public.aziende set cartella_sp_id = '014UHEA2NSVYLA3CIHQBBIDSG3ROJQ7LGX', cartella_sp_nome = 'noicompriamometalli.it', cartella_sp_url = 'https://scalaweborg.sharepoint.com/sites/DatiClienti/Progetti%20Attivi/noicompriamometalli.it' where id = 'e9e0c5fb-4e97-4ebe-a0d4-f65ff0fdda90' and cartella_sp_id is null;
-- NotApp  →  Notapp
update public.aziende set cartella_sp_id = '014UHEA2IWKCR7YQBDDVCYQUDNA7OMMSRQ', cartella_sp_nome = 'Notapp', cartella_sp_url = 'https://scalaweborg.sharepoint.com/sites/DatiClienti/Progetti%20Attivi/Notapp' where id = 'ce59c3e2-0e1a-4a92-b353-cc8ee34e3bf4' and cartella_sp_id is null;
-- Orital  →  Orital
update public.aziende set cartella_sp_id = '014UHEA2PYN4TQVUCJJFF2KLEV3EFFQQMI', cartella_sp_nome = 'Orital', cartella_sp_url = 'https://scalaweborg.sharepoint.com/sites/DatiClienti/Progetti%20Attivi/Orital' where id = '3fce416f-03d3-4650-ab90-f12ce4518e54' and cartella_sp_id is null;
-- Passione Emergenza  →  Passione Emergenza
update public.aziende set cartella_sp_id = '014UHEA2LVXFLU4W4GSZDKKU6ZG32F6AUL', cartella_sp_nome = 'Passione Emergenza', cartella_sp_url = 'https://scalaweborg.sharepoint.com/sites/DatiClienti/Progetti%20Attivi/Passione%20Emergenza' where id = 'cb7ef7f0-3913-4ecd-a45d-eb49a73f61fc' and cartella_sp_id is null;
-- S.S.D. CENTOGRIGIO a r.l.  →  S.S.D. CENTOGRIGIO a r.l
update public.aziende set cartella_sp_id = '014UHEA2LWRZKZURYP4NEKQCMN2SXP6UBU', cartella_sp_nome = 'S.S.D. CENTOGRIGIO a r.l', cartella_sp_url = 'https://scalaweborg.sharepoint.com/sites/DatiClienti/Progetti%20Attivi/S.S.D.%20CENTOGRIGIO%20a%20r.l' where id = 'b22d8d5b-5427-428d-85ca-e866aa0b2c0e' and cartella_sp_id is null;
-- Sinergia  →  Sinergia
update public.aziende set cartella_sp_id = '014UHEA2JNT7J5Y6U4F5HLJLCTKWIPIA2O', cartella_sp_nome = 'Sinergia', cartella_sp_url = 'https://scalaweborg.sharepoint.com/sites/DatiClienti/Progetti%20Attivi/Sinergia' where id = '3147d0e7-70f9-4b0b-9e67-638cf84a0dbc' and cartella_sp_id is null;
-- Spatium  →  Spatium
update public.aziende set cartella_sp_id = '014UHEA2NBXOCUDW2H7FB2KVT5IIMUCBIR', cartella_sp_nome = 'Spatium', cartella_sp_url = 'https://scalaweborg.sharepoint.com/sites/DatiClienti/Progetti%20Attivi/Spatium' where id = 'fca17731-b171-48b0-a9ee-9970fd2b5e07' and cartella_sp_id is null;
-- Sweety Cakes  →  Sweety Cakes
update public.aziende set cartella_sp_id = '014UHEA2ITMGRQ4LG7XRAKJ7WJGO5KMZKS', cartella_sp_nome = 'Sweety Cakes', cartella_sp_url = 'https://scalaweborg.sharepoint.com/sites/DatiClienti/Progetti%20Attivi/Sweety%20Cakes' where id = '8e0c45b7-8ae7-4e49-8c98-f663e515907d' and cartella_sp_id is null;
-- Unione Sportiva Novese  →  Unione Sportiva Novese
update public.aziende set cartella_sp_id = '014UHEA2KZX5SEFIDNRNFZZYICILQZBC3U', cartella_sp_nome = 'Unione Sportiva Novese', cartella_sp_url = 'https://scalaweborg.sharepoint.com/sites/DatiClienti/Progetti%20Attivi/Unione%20Sportiva%20Novese' where id = '49d1511a-db99-4993-8628-2f40177eb57b' and cartella_sp_id is null;
-- Veco  →  Veco
update public.aziende set cartella_sp_id = '014UHEA2NEIGXCSHB4BFGI7XF4DRONVKYX', cartella_sp_nome = 'Veco', cartella_sp_url = 'https://scalaweborg.sharepoint.com/sites/DatiClienti/Progetti%20Attivi/Veco' where id = 'fb5b5c5e-e1a2-4aef-9595-e59ec48ca98f' and cartella_sp_id is null;
-- WallBang  →  Wallbang
update public.aziende set cartella_sp_id = '014UHEA2PZAVP4BVOE5NDYM2CKIYC6ZAQ5', cartella_sp_nome = 'Wallbang', cartella_sp_url = 'https://scalaweborg.sharepoint.com/sites/DatiClienti/Progetti%20Attivi/Wallbang' where id = 'b8fe62a8-07c9-407d-a085-52ea589627e5' and cartella_sp_id is null;

-- controllo: quante aziende hanno la cartella collegata (devono essere 38)
select count(*) as aziende_con_cartella
from public.aziende
where cartella_sp_id is not null;
