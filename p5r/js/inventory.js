import { ITEM_CATEGORIES } from "./constants.js";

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
