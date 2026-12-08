import {
  COMPENDIUM_BASE,
  COMPENDIUM_PRESERVED_FLAGS,
  COMPENDIUM_SLOT_COUNT,
  PERSONA_ENTRY_SIZE,
  PERSONA_VALID_FLAG,
} from "./constants.js";
import { clearPersonaEntry, readPersonaEntry, writePersonaEntry } from "./persona-entry.js";

function entryBase(personaId) {
  if (!Number.isInteger(personaId) || personaId < 1 || personaId > COMPENDIUM_SLOT_COUNT) {
    throw new Error("That Persona ID is outside the supported Compendium range.");
  }
  return COMPENDIUM_BASE + (personaId - 1) * PERSONA_ENTRY_SIZE;
}

export function isCompendiumUnlocked(save, personaId) {
  const entry = readPersonaEntry(save, entryBase(personaId));
  return entry.id === personaId && Boolean(entry.flags & PERSONA_VALID_FLAG);
}

export function getCompendium(save, personas) {
  return personas.map((persona) => {
    const entry = readPersonaEntry(save, entryBase(persona.id));
    return {
      ...persona,
      registeredLevel: entry.level,
      unlocked: entry.id === persona.id && Boolean(entry.flags & PERSONA_VALID_FLAG),
    };
  });
}

// Registers each Persona in its base form. Existing registrations are kept.
export function unlockCompendiumPersonas(save, personas) {
  const targets = personas.filter((persona, index, all) => (
    all.findIndex((entry) => entry.id === persona.id) === index
    && !isCompendiumUnlocked(save, persona.id)
  ));
  for (const persona of targets) {
    const base = entryBase(persona.id);
    const preserved = save.u16(base) & COMPENDIUM_PRESERVED_FLAGS;
    writePersonaEntry(save, base, persona, preserved | PERSONA_VALID_FLAG);
  }
  return targets;
}

export function setCompendiumUnlocked(save, persona, unlocked) {
  if (unlocked) return unlockCompendiumPersonas(save, [persona]).length === 1;
  if (!isCompendiumUnlocked(save, persona.id)) return false;
  const base = entryBase(persona.id);
  clearPersonaEntry(save, base, save.u16(base) & COMPENDIUM_PRESERVED_FLAGS);
  return true;
}
