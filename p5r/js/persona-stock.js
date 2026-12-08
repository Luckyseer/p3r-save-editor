import { PERSONA_SLOT_COUNT, PERSONA_VALID_FLAG } from "./constants.js";
import { unlockCompendiumPersonas } from "./compendium.js";
import { personaSlotBase } from "./party.js";
import {
  clearPersonaEntry,
  readPersonaEntry,
  setPersonaEntrySkill,
  setPersonaEntryValue,
  writePersonaEntry,
} from "./persona-entry.js";

const slotBase = (slot) => personaSlotBase("joker", slot);

export function getPersonaStock(save) {
  return Array.from({ length: PERSONA_SLOT_COUNT }, (_, slot) => ({
    slot,
    ...readPersonaEntry(save, slotBase(slot)),
  }));
}

export function replacePersona(save, slot, persona) {
  const stock = getPersonaStock(save);
  const duplicate = stock.find((entry) => entry.slot !== slot && entry.id === persona.id);
  if (duplicate) throw new Error(`That Persona is already in slot ${duplicate.slot + 1}.`);
  // Every Persona Joker carries is registered in the Compendium in real saves.
  const registered = unlockCompendiumPersonas(save, [persona]);
  // Keep the slot's existing flag bits when replacing an occupied slot.
  const flags = stock[slot].id ? stock[slot].flags | PERSONA_VALID_FLAG : PERSONA_VALID_FLAG;
  writePersonaEntry(save, slotBase(slot), persona, flags);
  return registered.length > 0;
}

export function clearPersona(save, slot) {
  if (slot === 0) throw new Error("Slot 1 cannot be empty; Joker needs an equipped Persona.");
  clearPersonaEntry(save, slotBase(slot));
}

export function setPersonaValue(save, slot, field, value) {
  if (!getPersonaStock(save)[slot]?.id) throw new Error("Add a Persona to this slot first.");
  setPersonaEntryValue(save, slotBase(slot), field, value);
}

export function setPersonaSkill(save, slot, skillSlot, skillId) {
  if (!getPersonaStock(save)[slot]?.id) throw new Error("Add a Persona to this slot first.");
  setPersonaEntrySkill(save, slotBase(slot), skillSlot, skillId);
}
