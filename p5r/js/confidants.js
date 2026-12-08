import {
  CONFIDANT_BASE,
  CONFIDANT_FIELDS,
  CONFIDANT_MAX_RANK,
  CONFIDANT_SLOT_COUNT,
  CONFIDANT_STRIDE,
  CONFIDANTS,
} from "./constants.js";

function findSlot(save, confidant) {
  for (let slot = 0; slot < CONFIDANT_SLOT_COUNT; slot += 1) {
    const base = CONFIDANT_BASE + slot * CONFIDANT_STRIDE;
    if (confidant.ids.includes(save.u16(base + CONFIDANT_FIELDS.id))) return base;
  }
  return null;
}

// Only Confidants already met in the save have a record; the rest are listed
// as unmet and cannot be edited.
export function getConfidants(save) {
  return CONFIDANTS.map((confidant, index) => {
    const base = findSlot(save, confidant);
    return {
      ...confidant,
      index,
      met: base !== null,
      rank: base === null ? 0 : save.u16(base + CONFIDANT_FIELDS.rank),
    };
  });
}

export function setConfidantRank(save, index, rank) {
  const confidant = CONFIDANTS[index];
  if (!confidant) throw new Error("Unknown Confidant.");
  if (!Number.isInteger(rank) || rank < 1 || rank > CONFIDANT_MAX_RANK) {
    throw new Error(`Confidant rank must be between 1 and ${CONFIDANT_MAX_RANK}.`);
  }
  const base = findSlot(save, confidant);
  if (base === null) throw new Error(`${confidant.name} has not been met in this save.`);
  save.setU16(base + CONFIDANT_FIELDS.rank, rank, { offset: base, length: CONFIDANT_STRIDE });
}
