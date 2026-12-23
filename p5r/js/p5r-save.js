import {
  CONFIDANT_BASE,
  CONFIDANT_FIELDS,
  CONFIDANT_SLOT_COUNT,
  CONFIDANTS,
  CONSOLE_BLOCK_END,
  CONSOLE_BLOCK_START,
  CONSOLE_PAYLOAD_VERSION,
  EDITED_BLOCKS,
  PARTY_BASE,
  PARTY_FIELDS,
  PARTY_MEMBERS,
  PARTY_STRIDE,
  PAYLOAD_VERSION,
  SNAPSHOT_BLOCK_DELTA,
  STEAM_BLOCK_END,
  STEAM_BLOCK_START,
  WORLD_CONFIDANT_ID,
} from "./constants.js";
import { isContainer, readContainer, writeContainer } from "./container.js";

const KNOWN_CONFIDANT_IDS = new Set([
  WORLD_CONFIDANT_ID,
  ...CONFIDANTS.flatMap((confidant) => confidant.ids),
]);

function dataView(bytes) {
  return new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
}

function layoutError() {
  return new Error("This save's data blocks are not in the expected layout, so it is not supported.");
}

// Returns Map(block id -> { start, size }) for either layout.
function readBlocks(data, littleEndian) {
  const view = dataView(data);
  const blocks = new Map();
  const headerSize = littleEndian ? 16 : 8;
  const end = littleEndian ? STEAM_BLOCK_END : CONSOLE_BLOCK_END;
  let offset = littleEndian ? STEAM_BLOCK_START : CONSOLE_BLOCK_START;
  while (offset + headerSize <= data.length) {
    const id = view.getUint32(offset, littleEndian);
    if (id === end) return blocks;
    const size = view.getUint32(offset + 4, littleEndian);
    const start = offset + headerSize;
    if (start + size > data.length || blocks.has(id)) throw layoutError();
    blocks.set(id, { start, size });
    offset = littleEndian ? (start + size + 15) & ~15 : start + size;
  }
  throw layoutError();
}

// A P5R save in one of three forms:
//   "steam"     - native Steam DATA.DAT (container, payload version 0x31)
//   "converted" - PS4 save converted to PC (container, payload version 0x2D)
//   "console"   - decrypted PS4 DATA.DAT (no container, version 0x2D)
// Every module addresses fields by their Steam offset; reads and writes are
// translated to the matching block of the loaded layout.
export class P5RSave {
  static isSaveFile(raw) {
    return isContainer(raw) || (raw.length >= 4 && dataView(raw).getUint32(0, false) === CONSOLE_PAYLOAD_VERSION);
  }

  static async fromBytes(raw) {
    if (isContainer(raw)) {
      const container = await readContainer(raw);
      return new P5RSave(container.header, container.data, container.meta);
    }
    if (!P5RSave.isSaveFile(raw)) {
      throw new Error("Unrecognized file. Select a Persona 5 Royal DATA.DAT save.");
    }
    return new P5RSave(null, raw, null);
  }

  constructor(header, data, meta) {
    this.header = header ? header.slice() : null;
    this.data = data.slice();
    this.meta = meta;
    this.detectFormat();
    this.blocks = readBlocks(this.data, this.littleEndian);
    this.validateLayout();
  }

  detectFormat() {
    const view = dataView(this.data);
    if (this.data.length < CONSOLE_BLOCK_START) throw new Error("The save data is incomplete.");
    if (!this.meta) {
      this.format = "console";
      this.littleEndian = false;
    } else if (view.getUint32(0, true) === PAYLOAD_VERSION) {
      this.format = "steam";
      this.littleEndian = true;
    } else if (view.getUint32(0, false) === CONSOLE_PAYLOAD_VERSION) {
      this.format = "converted";
      this.littleEndian = false;
    } else {
      throw new Error(`Unsupported P5R save version 0x${view.getUint32(0, true).toString(16)}.`);
    }
  }

  clone() {
    return new P5RSave(this.header, this.data, this.meta);
  }

  get isEncrypted() {
    return Boolean(this.meta?.encrypted);
  }

  // PS4 data, whether decrypted or converted, starts with a preview head.
  get hasConsoleHead() {
    return !this.littleEndian;
  }

  get version() {
    return this.littleEndian ? PAYLOAD_VERSION : CONSOLE_PAYLOAD_VERSION;
  }

  validateLayout() {
    for (const [id, , size] of EDITED_BLOCKS) {
      if ((this.blocks.get(id)?.size ?? 0) < size) throw layoutError();
    }
    // Checking a value per record ensures the field offsets are correct.
    PARTY_MEMBERS.forEach((member, index) => {
      const base = PARTY_BASE + index * PARTY_STRIDE;
      if (this.u16(base + PARTY_FIELDS.memberId) !== member.id) {
        throw new Error("The party records in this save are not in the expected layout.");
      }
    });
    for (let slot = 0; slot < CONFIDANT_SLOT_COUNT; slot += 1) {
      const id = this.u16(CONFIDANT_BASE + slot * 16 + CONFIDANT_FIELDS.id);
      if (id && !KNOWN_CONFIDANT_IDS.has(id)) {
        throw new Error("The Confidant records in this save are not in the expected layout.");
      }
    }
  }

  // Translates a Steam offset range into this save's data. `mirror` is the
  // same range in the older copy, or null when the save has none.
  locate(offset, length) {
    for (const [id, steamStart, size] of EDITED_BLOCKS) {
      const inner = offset - steamStart;
      if (inner < 0 || inner >= size) continue;
      if (inner + length > size) break;
      const block = this.blocks.get(id);
      const snapshot = this.blocks.get(id + SNAPSHOT_BLOCK_DELTA);
      return {
        main: block.start + inner,
        mirror: snapshot && inner + length <= snapshot.size ? snapshot.start + inner : null,
      };
    }
    throw new Error("Save access is outside the supported data.");
  }

  blockBytes(id) {
    const block = this.blocks.get(id);
    return block ? this.data.subarray(block.start, block.start + block.size) : null;
  }

  u8(offset) {
    return this.data[this.locate(offset, 1).main];
  }

  u16(offset) {
    return dataView(this.data).getUint16(this.locate(offset, 2).main, this.littleEndian);
  }

  u32(offset) {
    return dataView(this.data).getUint32(this.locate(offset, 4).main, this.littleEndian);
  }

  snapshotMatches(offset, length) {
    const { main, mirror } = this.locate(offset, length);
    if (mirror === null) return false;
    for (let index = 0; index < length; index += 1) {
      if (this.data[main + index] !== this.data[mirror + index]) return false;
    }
    return true;
  }

  // `bytes` must already be in this save's byte order (see setU16/setU32 and
  // the endian-aware builders in persona-entry.js). The older copy is updated
  // only where it still matched before the edit. `scope` is the enclosing
  // record (a Persona or Confidant slot), so a field is never copied into a
  // slot that holds a different Persona or Confidant in the older copy.
  writeBytes(offset, bytes, scope = { offset, length: bytes.length }) {
    if (!Number.isInteger(offset) || offset < scope.offset || offset + bytes.length > scope.offset + scope.length) {
      throw new Error("Save write is outside its record.");
    }
    const mirrorScope = this.snapshotMatches(scope.offset, scope.length);
    const { main, mirror } = this.locate(offset, bytes.length);
    this.data.set(bytes, main);
    if (mirrorScope && mirror !== null) this.data.set(bytes, mirror);
  }

  setU8(offset, value, scope) {
    this.writeBytes(offset, Uint8Array.of(value & 0xff), scope);
  }

  setU16(offset, value, scope) {
    const bytes = new Uint8Array(2);
    dataView(bytes).setUint16(0, value, this.littleEndian);
    this.writeBytes(offset, bytes, scope);
  }

  setU32(offset, value, scope) {
    const bytes = new Uint8Array(4);
    dataView(bytes).setUint32(0, value >>> 0, this.littleEndian);
    this.writeBytes(offset, bytes, scope);
  }

  async toBytes() {
    if (this.format === "console") return this.data.slice();
    return writeContainer(this.meta, this.header, this.data);
  }
}
