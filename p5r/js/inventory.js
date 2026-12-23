import { ITEM_CATEGORIES, ITEM_QUANTITY_MAX } from "./constants.js";

export function locateItem(itemId) {
  if (!Number.isInteger(itemId) || itemId < 0 || itemId > 0xffff) {
    throw new Error("This item ID is not supported.");
  }
  const category = ITEM_CATEGORIES[itemId >>> 12];
  const index = itemId & 0x0fff;
  if (!category || index >= category.size) {
    throw new Error(`Unsupported item ID 0x${itemId.toString(16).toUpperCase()}.`);
  }
  return { category, offset: category.offset + index };
}

export function getItemQuantity(save, itemId) {
  return save.u8(locateItem(itemId).offset);
}

export function setItemQuantity(save, itemId, quantity) {
  const { category, offset } = locateItem(itemId);
  if (category.readOnly) throw new Error(`${category.name} cannot be edited.`);
  if (!Number.isInteger(quantity) || quantity < 0 || quantity > category.max) {
    throw new Error(category.max === 1
      ? `${category.name} can only be owned (1) or not owned (0).`
      : `Item quantity must be between 0 and ${category.max}.`);
  }
  save.setU8(offset, quantity);
}

// Categories offered for bulk edits. Key items are left out because they
// control story progress; costumes start unselected because some are DLC.
export function getBulkCategories() {
  return Object.entries(ITEM_CATEGORIES)
    .filter(([, category]) => !category.readOnly)
    .map(([id, category]) => ({
      id: Number(id),
      name: category.name,
      max: category.max,
      selected: category.max > 1,
    }));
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

export function applyBulkQuantities(save, changes) {
  for (const { item, after } of changes) setItemQuantity(save, item.id, after);
}
