// LA COMUNICAZIONE CHE VA IN AGENDA (21/09/2026, richiesta dell'utente).
//
// Una comunicazione arriva nella campana di chi è in «Manda notifica a».
// Da oggi può anche finire nel loro calendario: come COMPITO da fare entro
// una data, o come APPUNTAMENTO a quell'ora. Qui sta il lavoro sporco di
// tenere allineate le due cose — perché una comunicazione si corregge e si
// risalva, e non deve lasciare dietro di sé doppioni o roba orfana.
//
// La regola è semplice: a ogni salvataggio si butta quello che c'era e si
// rifà da capo con i dati di adesso. Costa poco (sono una manciata di
// righe) ed è l'unico modo per non sbagliare quando cambiano insieme la
// data, i destinatari e il tipo.
import { addCompito, removeCompito } from "@/lib/compiti-store";
import { addEvento, removeEvento } from "@/lib/eventi-store";
import { personeDa } from "@/lib/gruppi-store";
import type { Gruppo } from "@/lib/gruppi-store";
import type { Persona } from "@/lib/team-store";
import type { DestinazioneAgenda } from "@/lib/tickets-store";

/** Toglie dal calendario quello che una comunicazione ci aveva messo. */
export function svuotaAgenda(ids: string[] | undefined, agenda?: DestinazioneAgenda) {
  if (!ids || ids.length === 0) return;
  for (const id of ids) {
    if (agenda === "calendario") removeEvento(id);
    else removeCompito(id);
  }
}

/**
 * Mette la comunicazione nel calendario di chi la riceve e torna gli id
 * di quello che ha creato (da conservare sulla comunicazione).
 *
 * · COMPITO: uno per persona, da fare entro quella data — è così che
 *   funzionano i compiti, ognuno ha il suo e lo spunta lui.
 * · CALENDARIO: un appuntamento solo, con tutti dentro come partecipanti.
 *
 * Chi scrive la comunicazione resta fuori solo se non è fra i destinatari:
 * se si è messo in «Manda notifica a», la cosa è anche sua.
 */
export function mettiInAgenda(dati: {
  titolo: string;
  descrizione?: string;
  quando: string;
  agenda: DestinazioneAgenda;
  /** gli id scelti in «Manda notifica a»: persone e/o gruppi */
  assegnati: string[];
  gruppi: Gruppo[];
  team: Persona[];
  aziendaNome?: string;
  aziendaId?: string;
  chiId?: string;
  chiNome?: string;
}): string[] {
  const persone = personeDa(dati.assegnati, dati.gruppi).filter(Boolean);
  if (persone.length === 0) return [];
  const nomeDi = (id: string) => dati.team.find((p) => p.id === id)?.nome;

  if (dati.agenda === "calendario") {
    const evento = addEvento({
      titolo: dati.titolo,
      quando: dati.quando,
      note: dati.descrizione,
      contattoNome: dati.aziendaNome,
      // col codice (13/10/2026): senza, una rinomina non li trovava
      aziendaId: dati.aziendaId,
      aziendaNome: dati.aziendaNome,
      personaIds: persone,
      personaNomi: persone.map((id) => nomeDi(id) ?? "").filter(Boolean),
      creatoDaId: dati.chiId,
      creatoDaNome: dati.chiNome,
    });
    return [evento.id];
  }

  // un compito a testa: la data scelta è l'«entro il» di ciascuno
  return persone.map(
    (id) =>
      addCompito({
        titolo: dati.titolo,
        entroData: dati.quando,
        note: dati.descrizione,
        cliente: dati.aziendaNome,
        aziendaId: dati.aziendaId,
        aziendaNome: dati.aziendaNome,
        assegnatoA: id,
        assegnatoNome: nomeDi(id),
        creatoDaId: dati.chiId,
        creatoDaNome: dati.chiNome,
      }).id,
  );
}
