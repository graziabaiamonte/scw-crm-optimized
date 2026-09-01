"use client";

// 🩹 RIPARAZIONI DEI DATI LOCALI — girano PRIMA della sincronizzazione.
// Il database cancella a cascata (utente eliminato → via i suoi report →
// via i loro widget), ma i dati rimasti nel browser da PRIMA di una cascata
// non li ripulisce nessuno: restano orfani invisibili che il database
// rifiuta a ogni spinta (violazione di chiave esterna, spia rossa fissa —
// successo il 19/08/2026 col primo utente eliminato).
// Qui si legge il localStorage nudo, senza passare dagli store: così questo
// modulo non importa nessuno e non crea giri di dipendenze.
import { leggiLocale, salvaLocale } from "@/lib/storage-sicuro";

type Record_ = Record<string, unknown>;

function leggi(chiave: string): Record_[] {
  try {
    const v = JSON.parse(leggiLocale(chiave) || "[]");
    return Array.isArray(v) ? (v as Record_[]) : [];
  } catch {
    return [];
  }
}

/**
 * 🧹 BONIFICA DI FINE COLLAUDO (~20/08/2026, una volta sola per browser).
 * L'utente ha chiuso il collaudo: aziende e preventivi di prova cancellati
 * a mano, e il database viene svuotato di progetti, piani, compiti,
 * contratti, comunicazioni, eventi, costi, interazioni, notifiche e
 * documenti (blocco SQL di pulizia). MA ogni browser tiene una copia
 * locale, e la fusione della sincronizzazione RISPINGEREBBE SU tutto
 * (l'unione non conosce le cancellazioni fatte altrove). Perciò qui,
 * PRIMA della sincronizzazione, la copia locale di quegli archivi si
 * svuota una volta: poi la fusione riscarica dal database solo ciò che
 * esiste davvero (le aziende nuove importate dalla Check-list comprese).
 * NON si toccano: team, gruppi, catalogo, sconti, report, widget,
 * newsletter, contatti-persone (coi consensi), impostazioni, cassaforte.
 */
export function bonificaFineCollaudo(): boolean {
  const FLAG = "crm-bonifica-cantiere-20260823";
  if (leggiLocale(FLAG)) return false;
  const CHIAVI = [
    "crm-lavori",
    "crm-piani",
    "crm-compiti",
    "crm-contratti",
    "crm-tickets",
    "crm-eventi",
    "crm-costi",
    "crm-interazioni",
    "crm-notifiche",
    "crm-documenti",
    "crm-contatti", // le AZIENDE di prova (le persone stanno in crm-persone)
    "crm-archivio-preventivi",
  ];
  for (const k of CHIAVI) salvaLocale(k, "[]");
  salvaLocale(FLAG, new Date().toISOString());
  return true;
}

/**
 * 🧹 BONIFICA DEI CONTATTI DI PROVA (23/08/2026, una volta sola per browser).
 * Dalla pulizia di fine collaudo erano rimasti fuori i contatti-persone:
 * nel database e nei browser c'erano ancora solo quelli di prova (PROVA
 * Giulia/Marco, test, sim…), e TRE puntavano ad aziende di prova ormai
 * cancellate — la spinta violava la chiave esterna e, siccome l'upsert va
 * in blocco, l'intera tabella contatti restava in spia rossa. Qui la copia
 * locale si svuota una volta: la fusione poi riscarica dal database solo i
 * contatti che esistono davvero (quelli di prova vengono cancellati a mano
 * dalla pagina Contatti, e la cancellazione arriva al database).
 */
export function bonificaContattiProva(): boolean {
  const FLAG = "crm-bonifica-contatti-20260823";
  if (leggiLocale(FLAG)) return false;
  salvaLocale("crm-persone", "[]");
  salvaLocale(FLAG, new Date().toISOString());
  return true;
}

/**
 * 🧹 RIPARTENZA DEL CALCOLO SCADENZE (28/08/2026, una volta per browser).
 * È cambiata la regola con cui nascono i giri mensili: via il «15 + 5»,
 * via le date sulle singole voci del preventivo, e il primo piano nel mese
 * della «Scadenza esecuzione lavori». I progetti e i piani nati con le
 * regole vecchie porterebbero date che non vogliono più dire niente:
 * l'utente ha chiesto di buttarli (erano ancora prove) e di rimettere i
 * preventivi come NON accettati, così si riaccettano col calcolo nuovo.
 * Qui si svuota la copia locale; il database lo pulisce il blocco SQL
 * `supabase/ripartenza-scadenze.sql`.
 */
export function ripartenzaScadenze(): boolean {
  const FLAG = "crm-ripartenza-scadenze-20260828";
  if (leggiLocale(FLAG)) return false;
  salvaLocale("crm-lavori", "[]");
  salvaLocale("crm-piani", "[]");
  // i preventivi restano, ma tornano «Pronto»: nessuno è più accettato
  const prev = leggi("crm-archivio-preventivi").map((p) =>
    p.stato === "accettato" ? { ...p, stato: "pronto" } : p,
  );
  salvaLocale("crm-archivio-preventivi", JSON.stringify(prev));
  salvaLocale(FLAG, new Date().toISOString());
  return true;
}

/**
 * 🧹 TAVOLA PULITA PER LE PROVE VERE (31/08/2026, una volta per browser).
 * L'utente vuole ripartire dal foglio bianco per provare il giro completo
 * col calcolo nuovo: via i PREVENTIVI e tutto quello che ne era nato
 * (progetti con step, piani, la bozza in composizione). RESTANO aziende,
 * contatti e catalogo servizi — quelli sono dati veri.
 *
 * ⚠️ Serve un flag NUOVO: chi aveva già fatto girare `ripartenzaScadenze`
 * non lo rifarebbe, e la sua copia locale di preventivi tornerebbe su.
 * Questa bonifica gira PRIMA della sincronizzazione, così la fusione non
 * ha niente di vecchio da rispingere: è la lezione del 31/08, quando i
 * progetti cancellati sul database sono risorti dalla copia di un browser.
 * Il database lo pulisce il blocco `supabase/tavola-pulita-prove.sql`.
 */
export function azzeraPerLeProve(): boolean {
  const FLAG = "crm-azzera-prove-20260831";
  if (leggiLocale(FLAG)) return false;
  for (const k of ["crm-lavori", "crm-piani", "crm-archivio-preventivi"])
    salvaLocale(k, "[]");
  salvaLocale("crm-preventivo-draft", "{}"); // anche la bozza in composizione
  salvaLocale(FLAG, new Date().toISOString());
  return true;
}

/**
 * 🔁 RIPARTENZA DELLE DATE (01/09/2026). I progetti nascevano già assegnati
 * a un mese, con la consegna calcolata dal programma; da oggi nascono
 * NUMERATI e senza data, e quando farli lo decide chi lavora. I giri nati
 * con la regola vecchia porterebbero in giro date che nessuno ha pattuito,
 * quindi si buttano: erano ancora prove, e il preventivo si riaccetta.
 *
 * Gira una volta sola per browser (la data del giorno fa da segno).
 */
export function ripartenzaDateDecise(): boolean {
  const FLAG = "crm-ripartenza-date-20260901";
  if (leggiLocale(FLAG)) return false;
  for (const k of ["crm-lavori", "crm-piani"]) salvaLocale(k, "[]");
  salvaLocale(FLAG, new Date().toISOString());
  return true;
}

/**
 * ⚰️ LE CANCELLATE PER SEMPRE (23/08/2026): la fusione della
 * sincronizzazione è un'UNIONE — una riga eliminata in un browser può
 * risorgere dalla copia locale di un altro. Per le cancellazioni volute e
 * definitive, l'id finisce qui: ogni browser la toglie dalla propria copia
 * a ogni accesso (qui sotto), e la sincronizzazione la ignora anche se
 * arrivasse dal database (ricancellandola da lì, vedi sincronizzazione.ts).
 */
export const CANCELLATE_PER_SEMPRE: Record<string, string[]> = {
  "crm-contatti": [
    // la scheda «Spatium» doppia (creata due volte agganciando Meta il
    // 23/08; resta la gemella fca17731…, che ha anche la spunta Brevo)
    "c57f040c-78df-4350-b857-84c4f5d7aad6",
    // «test 1 azienda» — pulizia demo di fine collaudo (27/08)
    "cf0f57e9-7fc1-4c32-953b-889b3b13f7d8",
  ],
  "crm-lavori": [
    // RIPARTENZA DELLE DATE (01/09/2026): i 24 giri del preventivo Spatium,
    // nati con mese e consegna decisi dal programma. Da oggi la data la
    // mette l'operativo, quindi si riparte: erano prove, e il preventivo si
    // riaccetta.
    "13dc7d6a-bda5-422c-afc4-f67bd1d143ec",
    "18d147bb-23d5-4b9d-a0c4-632e8561a8c4",
    "36870ac7-6b81-4396-901f-c7d3d698f4f0",
    "37ffcc9e-86ea-47ce-aeba-57bfdf2721c6",
    "38805848-1107-43a2-8a4e-ab1a82985f98",
    "460ff918-d1d7-4534-880b-d9c6268db187",
    "4902596f-371f-4e68-8fa0-177e25e51b0f",
    "50dd33f1-905a-4e9e-b94c-1ed340f08804",
    "5654ed36-7f13-482e-8b0c-8faa353ee862",
    "66f71b5e-39fb-4c55-9214-03dcd9aa39b0",
    "6f28503c-0e4b-4916-bdc7-f32e4ccf3f8b",
    "7c52810c-1661-4696-9eac-c29c0c7c0c7d",
    "7f3f8045-ed2f-46d4-ab5f-92b19a4262f6",
    "80da619c-abb3-4813-b15a-f6a39c1dcfd5",
    "8892a2be-241f-4580-a34a-1e545374aa10",
    "9b52a75f-fdd0-4e25-8cc1-994234ef0e63",
    "acccc1ce-30e4-4992-99be-e9c1ff036948",
    "b0537267-1b09-418e-955b-c692601dde57",
    "c2166b82-b8ab-41b2-8d32-e820859497e6",
    "d28fc05e-77fc-489b-ae7a-01a9af705112",
    "dd403e36-ea5d-49ff-86a0-2e609a19d662",
    "e41404ea-ab88-41d6-8b93-dd19639865de",
    "f507d56a-43d7-460f-a176-87d77d06c4ee",
    "f92a62d7-d63b-4baa-8ed4-18e682045580",
    // TAVOLA PULITA PER LE PROVE (31/08/2026): i 134 progetti rimasti,
    // che risorgevano dalla copia locale a ogni cancellazione
    "00365fc1-b850-413d-83fe-fea62ab5ad6f",
    "0059e9a4-e2a5-49b9-aee8-d5c64af0bf1b",
    "01eceab4-bd99-4a09-8863-997a66f807a0",
    "02047378-27cc-4f1d-a9f2-e8e561e4ce52",
    "05fa5804-0646-4817-91fb-1b642fc2ba50",
    "07adfded-7e05-4388-bb51-917ec21706d0",
    "081fd715-42ca-4058-9e82-7a26355a81bb",
    "0923d89c-e7bc-4d37-9c3b-9e415d98039a",
    "0d34750c-8d08-425e-8292-e67d2df2d0a3",
    "0e4a365e-e0b4-4428-9dcb-9c92b7471fd6",
    "1089832e-e612-484c-8f68-c23de6b95088",
    "10aeb282-9be9-431e-96fe-c8d52dd9c7f6",
    "1401651d-5154-4f60-b291-f38ab1670a78",
    "146ee55a-6151-4121-8135-f740d4d09fa2",
    "14720665-f883-43cf-9494-322222206407",
    "186b3375-af35-417e-9b53-f9c8da8a69c9",
    "190f51e3-7b3f-400e-a75d-040c0e70ef0d",
    "19775f78-71bb-4e5f-bd03-9110e225a513",
    "2b8533f4-cada-4c2d-86c1-779cb23d03b5",
    "2c01f561-8ac4-4e89-8f27-20e7ac9f21b7",
    "32fe2fbd-173e-4a29-99c7-84f6b47d836a",
    "33501d58-ff30-4bb1-aeb8-523158687956",
    "34826b4b-1edd-4a39-80a3-11981c661913",
    "34b6dea8-9dfb-4e2a-b8fa-bbfba515e369",
    "35ddb740-3834-40b9-9cc1-fe17a5cb351e",
    "35deaa98-323a-4ac2-802a-27ceaa4de1b2",
    "35f0d6ac-142f-4988-bad5-5f499d607d28",
    "36661bee-1bdc-46b1-9b54-ee612b4f276f",
    "37780812-4fce-47da-a838-30a02e9334ed",
    "378076fd-ad64-4ff0-a602-1d079c8bcd53",
    "38cf2020-363e-49bf-a453-1c78c6f3af34",
    "38f84496-637a-436b-b19d-02d017185c54",
    "3bbbb50a-01a3-4c8c-90b8-1e6a7e9bdfeb",
    "3cf841b0-94f7-4094-a9b3-0d7a2afbffdd",
    "3cf981b3-b260-4d49-956b-8b91663f7698",
    "4358ca32-0d13-4a47-9d4e-10449dd88212",
    "4547d9d2-93a8-4a24-8785-6960c22e9221",
    "46827343-3d4a-417e-8761-44bc46c9b919",
    "480f92db-500b-4daa-89e8-5308be5f0738",
    "4907f4ce-8410-45d5-8cab-e592c045d6d1",
    "4a59e5e3-a731-4f79-b39e-8e224d031799",
    "4b095ae3-47a2-433d-aae1-d8cdb996b2c7",
    "4ba3f8ad-780a-4126-8ea2-c29bc2dcbf27",
    "4c781f40-09c2-4413-addd-5f21e55c7ba6",
    "4c867d39-fb30-4574-bf47-35eecaf7c3a7",
    "4e03e14a-d7ad-46ad-887d-3c06d1ccc0ac",
    "515fb390-2829-4ab6-9fcb-2d922e82b103",
    "56324b88-333c-40c5-b4db-3930e6736765",
    "579d56e2-3501-4850-a3d3-9020f0fc440f",
    "57d05833-fff9-4352-bcd9-f5883bcd7d60",
    "59749bd8-daad-4dc6-b17c-69adcee8bf60",
    "5ccfe602-a16e-4cd1-92d2-c636236df9c9",
    "5fd6d287-952d-474d-b59a-80f97bc88018",
    "607d0e12-5927-44be-8c7c-aca88d56f84e",
    "642d3d9b-a513-49e5-953a-0480903f858e",
    "67c347ae-2897-42b8-a89c-96fa9189cfb1",
    "682eb23b-403f-4820-8726-cd7fc75e12e6",
    "6b2a1efb-edbc-4509-946f-7e0f73f73cb1",
    "6dae5337-37c8-432a-8169-42284caef7d2",
    "6e114ab4-a05c-49f2-b6c9-bd7925a2d559",
    "6efc7f5b-190f-40e9-b3c0-3a8a514d779e",
    "7011f85e-ea3b-4714-8821-142621890a4e",
    "70c15687-7a64-4fd9-b594-66b64d4ee310",
    "7371abe8-ff2a-4c2e-9400-4f3b60d49ed8",
    "758ed4d6-01eb-4c55-b78c-f6a8ff9438e1",
    "783ea6f3-ea5a-4318-9cbb-63190b232e08",
    "7bd17be4-b189-4eb6-bea5-62eafcb53ca3",
    "7d109e34-c915-4530-ac71-afabe4100ad5",
    "8155399c-489b-4583-8172-bd37e0264fd5",
    "8315b0e8-33ef-42c3-b9f3-0a52de374a65",
    "841e03f5-182d-45ef-a63e-1f52ac63b1b3",
    "87016e8f-6cc1-417c-a404-c59557138528",
    "8718ed07-7a47-4f6d-a799-10ff77753dfc",
    "890ac3e1-b72b-4e42-9567-2c350d41a950",
    "8ab1bbc9-fd68-4a48-9964-028c280f1560",
    "8ad75fbe-ee38-4428-a4ed-b272ceda9086",
    "8bc5148c-ec52-40b7-ab62-a391cbf580cf",
    "8dcc0732-4290-4efa-955e-69f0c0758921",
    "8f34ade3-d460-459c-857a-55e12d78345a",
    "8fb83be3-9359-444e-b633-aa793e74f86a",
    "8fe64fc4-04e6-4b1f-9935-16e37c12d195",
    "91698223-c0d0-4f64-b008-a1c1cc1e658a",
    "96b44511-a987-4491-9f55-80ff88a014ef",
    "9829743e-8930-4070-be06-f93004473645",
    "99513c29-94be-4615-87c2-58ac3937f1b4",
    "998620ec-8b15-4fd2-885e-3aea1f501a3f",
    "9c86b778-3983-4a6d-9772-3fad6223b567",
    "9caa7879-3047-4289-b352-3579fb9f42e8",
    "9caf2f4a-bb33-49ad-89e9-f5ba40bf0e82",
    "9cc9d1c0-0f94-4475-b5ae-223606a9aab7",
    "9d5db980-e8c3-4942-8a3e-686461fcde3f",
    "9ee6b22b-1fd1-4d81-a845-2737d09106ac",
    "a1bdd8e2-f57e-4826-80a1-dccaf775c492",
    "a5aebbc4-6cf6-491f-87cd-4c91240d160e",
    "a6475220-de23-492a-afc3-221e9afb38fb",
    "a669c5fe-cb9f-4bd3-87ec-b8711d166dde",
    "a71c44cb-e576-4e8a-b91c-39de5368398a",
    "a7e3a73a-9bf1-4805-98df-08a32986eb9d",
    "ab7d5741-113f-4dc1-8638-ba65c06cfb60",
    "afebb1a4-895e-4df4-8edb-8fac2a62b613",
    "b090e1e7-55bc-42e6-900b-7183d8fbdf6e",
    "b168e50c-739d-4912-8822-adbaac0b190e",
    "b1a89b6d-3462-47c6-ac3a-49dee9f2c74f",
    "b41e6f35-b5ca-4664-92ca-243271d1db62",
    "b4831419-2469-470d-b063-30d67c3697d9",
    "b5290483-936f-4143-9c40-7ae472762ea4",
    "b5aa16d5-cc35-43ea-af53-533e9dea41e1",
    "b681a19f-e20b-4fc9-bb44-0d40383bbeb0",
    "bb5d7da7-0713-41c0-8b52-58239b959bdd",
    "bd537fbc-dda7-44bd-b233-49e9a0be00a4",
    "bdd9bf22-fdca-4fa1-b64b-ca51dfefad1e",
    "be0b3d7a-7534-4580-80ed-897352af0f00",
    "c4242823-dffd-462d-88ed-3dff47c0447d",
    "c7fab0ab-f962-4c0e-83eb-8bbbc1ca12cb",
    "c85decee-7722-4808-a2ed-9057395c4129",
    "caf7175d-0e8b-436e-90de-39f496eac101",
    "cc3f12dd-a42e-40ef-9a60-64467bbe473a",
    "cc990a7c-d55e-46d7-9f51-f2447c4de6a4",
    "cfdb93d7-f8c2-44ae-8445-11fcf1810a20",
    "d225e480-afc2-4f2c-bdc2-69a2b9fe3bda",
    "ddfeddca-13e4-475d-a80b-f257a3633d6a",
    "def1fc42-eb0a-4986-b2a9-d46db4274f53",
    "e2122022-2e89-4069-a987-e1ec35bb3456",
    "e3744e12-f5ef-421a-8d33-a16cbdd263a2",
    "e8ecb617-af57-4714-b4a7-d1d06d191374",
    "e9163884-4897-4af6-9c64-05d79c2b8c09",
    "e9eef220-f627-4c54-b634-affa4ae6b8e2",
    "ec1d0824-7b93-425b-baeb-650d696d19ca",
    "ee007e38-1f72-4a73-989a-57f0e05ccfe2",
    "f232d72c-3d10-4430-8e2b-a1301587b009",
    "f2b888da-0a8a-4b0e-a8bc-9c95e00d7509",
    "f606dbe5-76a8-49d8-8a4f-a9c40becae46",
    "f6a0b570-dc34-449a-9170-118d1ff78261",
    "fe978d10-d761-4ffb-bc3c-139a5197ec90",
    // il piano di PROVA del collaudo del modulo online (24/08), col suo giro
    "collaudo-piano-cliente-prog",
    // i progetti-giro dei piani DEMO seminati per i report (27/08)
    "demo-piano-cliente-prog",
    "demo2-veco-prog",
    // gli 85 progetti di «test 1 azienda» (collaudo campagne in catena)
    "00b183ad-a74f-4a98-afff-9399f781861c",
    "7308fb59-c3ad-4c68-82f6-a768c08620c8",
    "4e737614-a9c2-495b-a389-e73d37cba9f7",
    "2caec2c7-5496-49eb-9c19-d028cb1fd58a",
    "b82c9305-4bcf-47a7-a156-5e870c4f4b6a",
    "f6c78434-cb32-49c6-afe0-7185a13f73cc",
    "9dc54280-39e3-47dd-b1c0-ed7256981264",
    "91c5d332-4264-4c6e-b238-80f3e3c888e8",
    "6e856ecc-de06-4f9c-9d99-f5264c873f34",
    "422036fa-350a-4335-a939-03d229d5b875",
    "7bdd38a8-c9df-42e0-ace3-c8e3a4032835",
    "3c22ab71-1438-444d-8b28-7a7f86581527",
    "a4371f17-c37e-4998-89f5-901447b59aaf",
    "34ee5290-317d-4173-9a81-55191eeb557f",
    "74619233-d416-4649-bb87-a3ebb7596bfc",
    "7a75c8ac-0050-497a-9afe-0177f1d07fa8",
    "2bb9b4c6-fdfa-4be3-b5e4-9aec0f0ee944",
    "d8258158-5080-46f9-904b-f77730e538de",
    "bdb76678-e5a7-45c3-a9fd-ec3155593734",
    "2b55d364-314b-4f75-b133-1ac4e14ac679",
    "3f9043e7-a9ca-4f81-9121-2d5a7c09e52e",
    "703414c1-fb7e-4c4f-8e81-596134c8768f",
    "26ddf258-1aab-400b-ab27-a0e9f36fabcc",
    "8561416c-e33f-442c-9272-8738a9c6eb51",
    "9e2355f5-c99f-4568-8cc5-490866a09de5",
    "f691033d-a48e-42ba-a338-24a385d9b755",
    "f9ed7c1a-923b-4c61-bc49-92f848d4bd67",
    "0d8eca33-b128-48e1-a2c7-a7cff88c1ac4",
    "25d4ac9e-cf7d-447e-82ac-2bd045c512ce",
    "aefc1e98-abb7-4fc3-9b45-b41d44de4d36",
    "66de7395-9c5d-498d-b667-f1988d0fb931",
    "a07748b3-94bd-43bd-8c56-0cee8ba8f538",
    "97c1e707-af9d-4b12-bc83-1ac253a52bf3",
    "361f1801-9242-4901-9696-ba88a0d921c4",
    "7f653790-58c4-48cd-9b05-a714c9ced88a",
    "ab93bd64-6269-4f84-888c-2ff6c1a85c87",
    "ecf8365f-5d5e-484c-b984-a523f2e4f6aa",
    "018d7efa-8217-4bba-bead-27cd0a217874",
    "8e344bf7-08c8-4a0e-a6b7-d6c8cfcb1b70",
    "b4e87a8d-b1ed-4f51-9255-c54e28c6903d",
    "e1d6cb1a-9d5c-45c8-9c06-226f1508df28",
    "6478cc84-aeee-4525-a637-157333c57b62",
    "65ce8c6c-06f3-4140-9b41-07ba4cb09f6c",
    "e93c4ed5-1ca8-4af9-9616-1c7eaf44359b",
    "b34c9095-ffd0-4aa1-8326-7ecd9a6b3396",
    "3ec063f6-e874-44b7-b14d-8930bcca9045",
    "0eee2b39-5f9c-42c3-9eb7-b4b219ff087a",
    "34f4710b-d7cf-4071-9d60-d331099c9133",
    "b2c2d510-74d9-4dcd-b14f-217bda74c191",
    "7343842f-a8b2-4a22-ad5d-d7221bba4108",
    "2cb85d6d-dccf-42a2-bc3b-29a5cc5b6ddc",
    "8da138c4-fcdf-4f46-a047-e0c021437c03",
    "f0115263-ae86-47a7-a7f6-a8509cb7fff4",
    "4a4bd54a-f030-4b7b-adda-2a9fc237f6ae",
    "e26a145f-40cf-4e86-84f3-619a25e45ef0",
    "b5eecc75-c22a-445e-bbab-413620eea91e",
    "a925e27c-f773-4a4a-a8d1-2262b1539069",
    "42e12ece-5032-480b-a74f-ac06deec60b7",
    "8465ae74-a5ec-4a28-b857-c74d51fd3bcd",
    "474c5f08-086f-4acf-aa86-a1ed996f292e",
    "1914aec8-0989-443f-b3ef-e2185d80f8eb",
    "fb2233cd-4442-4bad-85da-b052e510a888",
    "e9415b36-77f1-4aba-bba4-8a2e867c8e32",
    "3a4a5a7e-5ac9-461a-914c-20354160523d",
    "f071c558-06c2-48f4-b754-b2c3a3383edf",
    "a3c1b84e-f090-4bd5-b9df-f10224d71935",
    "d6fa3f93-fdbd-41ce-9883-2430260f4609",
    "5cf0d8e9-a48e-498d-9d4f-2a13e6644c00",
    "2f5cf0ce-cd4c-4fa4-8671-7a13026a633e",
    "51f03cee-b6f2-4065-ba47-9c5ce647dbe0",
    "504b3f82-851b-402b-9204-c562d56c6177",
    "4377aac8-466b-4795-a8aa-3a7e8ab3209b",
    "cc2e839e-bd34-4a5d-8622-427af2508821",
    "cb64c811-f3fa-4c10-bd56-36f7ee3875da",
    "af8f141a-8437-4c31-a35e-e94b8e653a22",
    "5859f273-7c55-4bee-ae65-725d43fd1803",
    "57d5ecd4-d962-49d5-9f9e-2985134e4560",
    "d8132fc8-e47a-43d8-8b9e-72c2579443fb",
    "a566a7b2-eb09-434e-bb01-07b6e237fde4",
    "016a2e17-232c-4d58-97bf-10a84bbd397f",
    "99411280-cfb5-4f87-92bf-0c194287ec28",
    "14a9fdd8-b4e9-4796-9d61-7406dba8d620",
    "a7fe60f4-c1a3-4b76-8244-84b10a57a723",
    "6bbd303e-a3aa-4b5e-b5c0-3f7ceb3f74a2",
    "4733cfcd-ebce-48f2-9174-efd55727ff1b",
  ],
  "crm-piani": [
    // i 2 piani dei giri Spatium, che cadono con loro (01/09/2026)
    "cb9bd678-f382-4d72-b39f-e448618f7b72",
    "242879de-b524-4d13-aa50-81e1bfbc6cfc",
    // TAVOLA PULITA PER LE PROVE (31/08/2026)
    "91ff3858-675a-451e-9bbf-cb37d00a6efb",
    // il piano di PROVA del collaudo del modulo online (24/08)
    "collaudo-piano-cliente-piano",
    // i piani DEMO dei report e i 3 piani in bozza di «test 1 azienda»
    "demo-piano-cliente-piano",
    "demo2-veco-piano",
    "9e7cb5ee-374e-4609-8180-e948c02f1377",
    "1db2b5d6-a5e5-4d39-81d6-7753527c9554",
    "28d16fcc-14d0-44ec-9dca-eda09400ad28",
  ],
  // i 6 preventivi di «test 1 azienda» (27/08)
  "crm-archivio-preventivi": [
    // TAVOLA PULITA PER LE PROVE (31/08/2026): via i preventivi rimasti
    "b43debfd-3588-4128-9ba6-8e35f5c9efa5",
    "9f1d40c8-8e6b-45bf-a088-b6b84a826f08",
    "e25a9cf9-6f5e-451c-b465-67fe05b0c1f1",
    "83ba668d-e591-4bfd-808d-dc6b75df0569",
    "d6596948-df36-427d-bb1f-6cfc12882764",
    "b488e92e-5b26-43db-b34a-1ee09f506830",
    "3d5e348f-bf7e-400d-9e5d-79ee88faf0fb",
    "092f4ffa-0ea2-4246-b457-8ee6245996c4",
    "e1917a2c-874f-496c-bb2e-486603ea63ff",
  ],
  // il documento di prova «test docum» (il file su SharePoint resta)
  "crm-documenti": ["a0d59c88-d65a-4f70-b894-17592258f466"],
  // le 23 notifiche del collaudo di «test 1 azienda»
  "crm-notifiche": [
    "af4dba94-c111-4f47-80d6-8bf821fa57f3",
    "da9c907f-2924-4032-a12d-e015a34548d9",
    "bcc25c00-837f-454a-a954-c9881d4f8858",
    "290956c0-4139-45c0-80b1-1d9af0c5c372",
    "e08deae7-9ccc-4305-8673-9d38ad4a7bdf",
    "d51520fe-3f74-4c18-b9b9-c9959c478df0",
    "349236d8-8881-4c24-b4a7-8587eec632da",
    "e0e273f9-f621-432f-9a89-8b4c86cf75fb",
    "4be3e935-f172-44ec-a4a8-192fb119bc91",
    "24c39605-97ca-4fb7-ba51-e1fda7513f10",
    "c8d8f74a-6b91-45dc-8394-626dd387826f",
    "7e8b7281-1948-4915-94dd-27fc411dbbd3",
    "c2d520bc-d63e-411e-b7a9-28b033c6d752",
    "9c5c5246-3c5f-4892-99cc-bdba4c0a33fa",
    "4c5ada33-d2fd-4485-a09d-4edda68063b6",
    "710a54f9-0a7e-40aa-9e4c-ebb4e0a486e5",
    "5cebd027-2bc2-493f-a718-13b00cd53cb0",
    "116653a1-42c1-4e44-b6a9-88c9482ea183",
    "e01dead7-a3bd-4436-b387-788636d0e353",
    "fe18dab0-32f4-4804-94b0-295dff03639f",
    "059a0808-7734-47c2-aa06-63b9d838da3a",
    "61b5365c-2213-49c7-9e13-ef9ac9b1cd16",
    "7cc68521-260a-4c8c-a2e5-a00fd2632f55",
  ],
};

export function rimuoviCancellatePerSempre(): boolean {
  let riparato = false;
  for (const [chiave, ids] of Object.entries(CANCELLATE_PER_SEMPRE)) {
    const morte = new Set(ids);
    const righe = leggi(chiave);
    const vive = righe.filter((r) => !morte.has(String(r.id)));
    if (vive.length !== righe.length) {
      salvaLocale(chiave, JSON.stringify(vive));
      riparato = true;
    }
  }
  return riparato;
}

/**
 * 🩹 VIA I COLLEGAMENTI MORTI (23/08/2026, a ogni accesso): una persona o
 * una riga di cassaforte rimasta agganciata a un'azienda (o a una persona)
 * che non esiste più — cancellata da un altro browser o dal database — non
 * passerebbe mai la chiave esterna, e una sola riga avvelenata fa fallire
 * la spinta di TUTTA la sua tabella. Qui il collegamento si scioglie (id e
 * nome), come farebbe il database stesso (`on delete set null`): la persona
 * resta, perde solo l'aggancio. Si giudica solo se l'elenco di riferimento
 * non è vuoto (un browser appena nato non deve buttare collegamenti buoni).
 */
export function scollegaAziendeMorte(): boolean {
  let riparato = false;
  const idsAziende = new Set(leggi("crm-contatti").map((a) => String(a.id)));
  const idsPersone = new Set(leggi("crm-persone").map((p) => String(p.id)));

  const cura = (
    chiave: string,
    campi: [id: string, nome: string, vivi: Set<string>][],
  ) => {
    const righe = leggi(chiave);
    let toccato = false;
    const curate = righe.map((r) => {
      let riga = r;
      for (const [campoId, campoNome, vivi] of campi) {
        if (vivi.size === 0) continue; // niente elenco, niente giudizi
        const id = riga[campoId];
        if (id && !vivi.has(String(id))) {
          riga = { ...riga, [campoId]: undefined, [campoNome]: undefined };
          toccato = true;
        }
      }
      return riga;
    });
    if (toccato) {
      salvaLocale(chiave, JSON.stringify(curate));
      riparato = true;
    }
  };

  cura("crm-persone", [["aziendaId", "aziendaNome", idsAziende]]);
  cura("crm-cassaforte", [
    ["aziendaId", "aziendaNome", idsAziende],
    ["personaId", "personaNome", idsPersone],
  ]);
  return riparato;
}

/**
 * LA CACHE È DI CHI È ENTRATO (20/08/2026): se in questo browser prima ci
 * lavorava un altro (successo: i widget del capo nel browser dove poi è
 * entrata Kristal), i suoi report e widget locali NON sono di chi entra —
 * il database li rifiuterebbe a ogni spinta (RLS, spia rossa fissa). Qui si
 * tolgono dalla cache: nel database, quelli veri del proprietario restano.
 * L'amministratore li tiene tutti (lui può vederli e spingerli).
 */
export function riparaPerUtente(utenteId: string, eAdmin: boolean): boolean {
  if (eAdmin) return false;
  let riparato = false;

  const report = leggi("crm-report");
  const miei = report.filter(
    (r) =>
      r.proprietario === utenteId ||
      (Array.isArray(r.condivisoCon) &&
        (r.condivisoCon as string[]).includes(utenteId)),
  );
  if (miei.length !== report.length) {
    salvaLocale("crm-report", JSON.stringify(miei));
    riparato = true;
  }

  const widget = leggi("crm-widget");
  const mieiWidget = widget.filter((w) => w.proprietario === utenteId);
  if (mieiWidget.length !== widget.length) {
    salvaLocale("crm-widget", JSON.stringify(mieiWidget));
    riparato = true;
  }
  return riparato;
}

/**
 * Via i report di proprietari che non esistono più e i widget rimasti senza
 * report (o senza proprietario). Torna true se ha buttato qualcosa.
 */
export function riparaOrfaniReportWidget(): boolean {
  const teamIds = new Set(leggi("crm-team").map((p) => String(p.id)));
  if (teamIds.size === 0) return false; // niente team, niente giudizi

  const report = leggi("crm-report");
  const reportPuliti = report
    .filter((r) => !r.proprietario || teamIds.has(String(r.proprietario)))
    .map((r): Record_ => {
      const condivisi = Array.isArray(r.condivisoCon)
        ? (r.condivisoCon as string[]).filter((x) => teamIds.has(x))
        : [];
      return { ...r, condivisoCon: condivisi };
    });

  const idReport = new Set(reportPuliti.map((r) => String(r.id)));
  const widget = leggi("crm-widget");
  const widgetPuliti = widget.filter(
    (w) =>
      idReport.has(String(w.reportId)) &&
      (!w.proprietario || teamIds.has(String(w.proprietario))),
  );

  let riparato = false;
  if (JSON.stringify(reportPuliti) !== JSON.stringify(report)) {
    salvaLocale("crm-report", JSON.stringify(reportPuliti));
    riparato = true;
  }
  if (widgetPuliti.length !== widget.length) {
    salvaLocale("crm-widget", JSON.stringify(widgetPuliti));
    riparato = true;
  }
  return riparato;
}
