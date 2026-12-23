import {
  ITEM_BAG_ARRAY_BASE,
  ITEM_CATEGORIES,
  ITEM_QUANTITY_MAX,
  RECENT_ITEMS_COUNT,
  RECENT_ITEMS_OFFSET,
} from "./constants.js";
import { versionedIndex } from "./core-values.js";

export function locateItem(save, itemId) {
  if (!Number.isInteger(itemId) || itemId < 0 || itemId > 0xffff) {
    throw new Error("This item ID is not supported.");
  }
  const category = itemId >>> 12;
  const localId = itemId & 0x0fff;
  const definition = ITEM_CATEGORIES[category];
  if (!definition || localId >= definition.size) {
    throw new Error(`Unsupported item ID 0x${itemId.toString(16).toUpperCase()}.`);
  }
  const byteOffset = definition.offset + localId;
  return {
    category,
    localId,
    arrayIndex: versionedIndex(save, ITEM_BAG_ARRAY_BASE) + Math.floor(byteOffset / 4),
    byteLane: byteOffset % 4,
  };
}

export function getItemQuantity(save, itemId) {
  const location = locateItem(save, itemId);
  return (save.getWord(location.arrayIndex) >>> (location.byteLane * 8)) & 0xff;
}

function markItemRecent(save, itemId) {
  const start = versionedIndex(save, ITEM_BAG_ARRAY_BASE) + RECENT_ITEMS_OFFSET / 4;
  const current = Array.from(
    { length: RECENT_ITEMS_COUNT },
    (_, index) => save.getWord(start + index),
  );
  const newEntry = (itemId & 0xffff) | 0x00010000;
  const updated = [
    newEntry,
    ...current.filter((entry) => (entry & 0xffff) !== itemId),
  ].slice(0, RECENT_ITEMS_COUNT);
  updated.forEach((value, index) => save.setWord(start + index, value));
}

export function setItemQuantity(save, itemId, quantity) {
  if (!Number.isInteger(quantity) || quantity < 0 || quantity > 99) {
    throw new Error("Item quantity must be between 0 and 99.");
  }
  const location = locateItem(save, itemId);
  const oldQuantity = getItemQuantity(save, itemId);
  const shift = location.byteLane * 8;
  const oldWord = save.getWord(location.arrayIndex);
  const newWord = (oldWord & ~(0xff << shift)) | (quantity << shift);
  save.setWord(location.arrayIndex, newWord >>> 0);
  if (quantity > oldQuantity && quantity > 0) markItemRecent(save, itemId);
  return { oldQuantity, newQuantity: quantity, location };
}

// Categories offered for bulk edits. Key items are left out because they
// control story progress; costumes start unselected because some are DLC.
export function getBulkCategories() {
  return Object.entries(ITEM_CATEGORIES)
    .filter(([, category]) => !category.keyItems)
    .map(([id, category]) => {
      const max = category.bulkMax ?? ITEM_QUANTITY_MAX;
      return { id: Number(id), name: category.name, max, selected: max > 1 };
    });
}

// Lists the changes needed to own at least `quantity` of every used item in
// the chosen categories. Larger existing quantities are never lowered.
export function planBulkQuantities(save, items, categoryIds, quantity) {
  if (!Number.isInteger(quantity) || quantity < 1 || quantity > ITEM_QUANTITY_MAX) {
    throw new Error(`Choose a quantity between 1 and ${ITEM_QUANTITY_MAX}.`);
  }
  const maximums = new Map(getBulkCategories()
    .filter((category) => categoryIds.includes(category.id))
    .map((category) => [category.id, category.max]));
  return items
    .filter((item) => !item.unused && maximums.has(item.category))
    .map((item) => ({
      item,
      before: getItemQuantity(save, item.id),
      after: Math.min(quantity, maximums.get(item.category)),
    }))
    .filter(({ before, after }) => before < after);
}

// Written as one batch, since each missing record otherwise rebuilds the save.
// The recent-item list is left alone; it only tracks the last 30 pickups.
export function applyBulkQuantities(save, changes) {
  const words = new Map();
  for (const { item, after } of changes) {
    const { arrayIndex, byteLane } = locateItem(save, item.id);
    const shift = byteLane * 8;
    const word = words.get(arrayIndex) ?? save.getWord(arrayIndex);
    words.set(arrayIndex, ((word & ~(0xff << shift)) | (after << shift)) >>> 0);
  }
  save.setWords([...words]);
}
