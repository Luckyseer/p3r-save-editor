import {
  PERSONA_ENTRY_SIZE,
  PERSONA_FIELDS,
  PERSONA_SKILL_COUNT,
  PERSONA_STAT_NAMES,
  PERSONA_VALID_FLAG,
} from "./constants.js";

// Cumulative EXP at the start of a level. Matches every base-level record in
// the verified saves; the game evaluates it with 32-bit floats.
export function basePersonaExperience(level) {
  if (level <= 1) return 0;
  const f32 = Math.fround;
  return Math.floor(f32(f32(level ** 3) * f32(f32(3.7) - f32(f32(0.019) * level)))) + 10;
}

export function readPersonaEntry(save, base) {
  const skillSlots = Array.from(
    { length: PERSONA_SKILL_COUNT },
    (_, index) => save.u16(base + PERSONA_FIELDS.skills + index * 2),
  );
  return {
    flags: save.u16(base + PERSONA_FIELDS.flags),
    id: save.u16(base + PERSONA_FIELDS.id),
    level: save.u8(base + PERSONA_FIELDS.level),
    trait: save.u16(base + PERSONA_FIELDS.trait),
    experience: save.u32(base + PERSONA_FIELDS.experience),
    skillSlots,
    skills: skillSlots.filter(Boolean),
    stats: PERSONA_STAT_NAMES.map((_, index) => save.u8(base + PERSONA_FIELDS.stats + index)),
  };
}

// Builds a Persona in its base form, as the game registers it on fusion, in
// the save's byte order (little-endian on Steam, big-endian on PS4).
export function personaEntryBytes(persona, flags = PERSONA_VALID_FLAG, littleEndian = true) {
  if (
    !persona
    || !Number.isInteger(persona.id)
    || !Number.isInteger(persona.level)
    || persona.level < 1
    || persona.level > 99
    || !Array.isArray(persona.stats)
    || persona.stats.length !== PERSONA_STAT_NAMES.length
    || !Array.isArray(persona.skills)
    || persona.skills.length > PERSONA_SKILL_COUNT
  ) {
    throw new Error("The selected Persona does not have complete reference data.");
  }
  const bytes = new Uint8Array(PERSONA_ENTRY_SIZE);
  const view = new DataView(bytes.buffer);
  view.setUint16(PERSONA_FIELDS.flags, flags, littleEndian);
  view.setUint16(PERSONA_FIELDS.id, persona.id, littleEndian);
  view.setUint8(PERSONA_FIELDS.level, persona.level);
  view.setUint16(PERSONA_FIELDS.trait, persona.trait?.id ?? 0, littleEndian);
  view.setUint32(PERSONA_FIELDS.experience, basePersonaExperience(persona.level), littleEndian);
  persona.skills.forEach((skill, index) => {
    view.setUint16(PERSONA_FIELDS.skills + index * 2, skill.id, littleEndian);
  });
  persona.stats.forEach((stat, index) => view.setUint8(PERSONA_FIELDS.stats + index, stat));
  return bytes;
}

export function writePersonaEntry(save, base, persona, flags = PERSONA_VALID_FLAG) {
  save.writeBytes(base, personaEntryBytes(persona, flags, save.littleEndian));
}

export function clearPersonaEntry(save, base, flags = 0) {
  const bytes = new Uint8Array(PERSONA_ENTRY_SIZE);
  new DataView(bytes.buffer).setUint16(PERSONA_FIELDS.flags, flags, save.littleEndian);
  save.writeBytes(base, bytes);
}

export function setPersonaEntryValue(save, base, field, value) {
  const scope = { offset: base, length: PERSONA_ENTRY_SIZE };
  if (field === "level") {
    if (!Number.isInteger(value) || value < 1 || value > 99) {
      throw new Error("Persona level must be between 1 and 99.");
    }
    save.setU8(base + PERSONA_FIELDS.level, value, scope);
    return;
  }
  if (field === "experience") {
    if (!Number.isInteger(value) || value < 0 || value > 9_999_999) {
      throw new Error("Persona experience must be between 0 and 9,999,999.");
    }
    save.setU32(base + PERSONA_FIELDS.experience, value, scope);
    return;
  }
  if (field === "trait") {
    if (!Number.isInteger(value) || value < 1 || value > 0xffff) {
      throw new Error("Invalid trait ID.");
    }
    save.setU16(base + PERSONA_FIELDS.trait, value, scope);
    return;
  }
  const statIndex = PERSONA_STAT_NAMES.indexOf(field);
  if (statIndex < 0) throw new Error("Unknown Persona field.");
  if (!Number.isInteger(value) || value < 1 || value > 99) {
    throw new Error("Persona stats must be between 1 and 99.");
  }
  save.setU8(base + PERSONA_FIELDS.stats + statIndex, value, scope);
}

// Skills are kept packed at the start of the list, as the game stores them.
export function setPersonaEntrySkill(save, base, skillSlot, skillId) {
  if (!Number.isInteger(skillSlot) || skillSlot < 0 || skillSlot >= PERSONA_SKILL_COUNT) {
    throw new Error("Invalid Persona skill slot.");
  }
  if (!Number.isInteger(skillId) || skillId < 0 || skillId > 0xffff) {
    throw new Error("Invalid skill ID.");
  }
  const current = readPersonaEntry(save, base).skillSlots;
  const duplicate = current.findIndex((id, index) => skillId && id === skillId && index !== skillSlot);
  if (duplicate >= 0) throw new Error(`That skill is already in skill slot ${duplicate + 1}.`);
  const updated = [...current];
  updated[skillSlot] = skillId;
  const packed = updated.filter(Boolean);
  if (!packed.length) throw new Error("A Persona needs at least one skill.");
  const bytes = new Uint8Array(PERSONA_SKILL_COUNT * 2);
  const view = new DataView(bytes.buffer);
  packed.forEach((id, index) => view.setUint16(index * 2, id, save.littleEndian));
  save.writeBytes(base + PERSONA_FIELDS.skills, bytes, { offset: base, length: PERSONA_ENTRY_SIZE });
}
