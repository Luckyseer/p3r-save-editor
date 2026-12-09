import {
  PARTY_BASE,
  PARTY_FIELDS,
  PARTY_LIMITS,
  PARTY_MEMBERS,
  PARTY_STRIDE,
  PERSONA_ENTRY_SIZE,
  PERSONA_SLOT_COUNT,
} from "./constants.js";
import { setHeaderLevel } from "./core-values.js";
import { readPersonaEntry, setPersonaEntrySkill, setPersonaEntryValue } from "./persona-entry.js";

export function memberBase(memberKey) {
  const index = PARTY_MEMBERS.findIndex((member) => member.key === memberKey);
  if (index < 0) throw new Error("Unknown party member.");
  return PARTY_BASE + index * PARTY_STRIDE;
}

export function personaSlotBase(memberKey, slot) {
  if (!Number.isInteger(slot) || slot < 0 || slot >= PERSONA_SLOT_COUNT) {
    throw new Error("Invalid Persona slot.");
  }
  return memberBase(memberKey) + PARTY_FIELDS.personas + slot * PERSONA_ENTRY_SIZE;
}

// Joker's level and EXP belong to his unit record. A teammate's level and EXP
// are those of the Persona in their first slot.
export function getParty(save) {
  return PARTY_MEMBERS.map((member) => {
    const base = memberBase(member.key);
    const persona = readPersonaEntry(save, personaSlotBase(member.key, 0));
    const isJoker = member.key === "joker";
    return {
      ...member,
      hp: save.u32(base + PARTY_FIELDS.hp),
      sp: save.u32(base + PARTY_FIELDS.sp),
      level: isJoker ? save.u16(base + PARTY_FIELDS.level) : persona.level,
      experience: isJoker ? save.u32(base + PARTY_FIELDS.experience) : persona.experience,
      persona,
    };
  });
}

export function setPartyValue(save, memberKey, field, value) {
  const member = PARTY_MEMBERS.find((entry) => entry.key === memberKey);
  const limits = PARTY_LIMITS[field];
  if (!member || !limits) throw new Error("Unknown party field.");
  const [minimum, maximum] = limits;
  if (!Number.isInteger(value) || value < minimum || value > maximum) {
    throw new Error(`${field} must be between ${minimum} and ${maximum.toLocaleString("en-US")}.`);
  }
  const base = memberBase(member.key);
  if (field === "hp" || field === "sp") {
    save.setU32(base + PARTY_FIELDS[field], value);
  } else if (member.key === "joker") {
    if (field === "experience") save.setU32(base + PARTY_FIELDS.experience, value);
    else {
      save.setU16(base + PARTY_FIELDS.level, value);
      setHeaderLevel(save, value);
    }
  } else {
    const personaBase = personaSlotBase(member.key, 0);
    if (!readPersonaEntry(save, personaBase).id) {
      throw new Error(`${member.name} does not have a Persona in this save.`);
    }
    setPersonaEntryValue(save, personaBase, field, value);
  }
}

export function setPartyPersonaSkill(save, memberKey, skillSlot, skillId) {
  if (memberKey === "joker") throw new Error("Edit Joker's Personas from the Personas tab.");
  const base = personaSlotBase(memberKey, 0);
  if (!readPersonaEntry(save, base).id) throw new Error("This party member does not have a Persona in this save.");
  setPersonaEntrySkill(save, base, skillSlot, skillId);
}
