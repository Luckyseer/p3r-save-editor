import {
  CONFIDANT_BASE,
  CONFIDANT_FIELDS,
  CONFIDANT_SLOT_COUNT,
  CONFIDANTS,
  PARTY_BASE,
  PARTY_FIELDS,
  PARTY_MEMBERS,
  PARTY_STRIDE,
  PAYLOAD_SIZE,
  PAYLOAD_VERSION,
  SNAPSHOT_LENGTH,
  SNAPSHOT_OFFSET,
} from "./constants.js";
import { readContainer, writeContainer } from "./container.js";

const KNOWN_CONFIDANT_IDS = new Set(CONFIDANTS.flatMap((confidant) => confidant.ids));

export class P5RSave {
  static async fromBytes(raw) {
    const container = await readContainer(raw);
    return new P5RSave(container.header, container.data, container.meta);
  }

  constructor(header, data, meta) {
    this.header = header.slice();
    this.data = data.slice();
    this.meta = meta;
    this.validateLayout();
  }

  clone() {
    return new P5RSave(this.header, this.data, this.meta);
  }

  get isEncrypted() {
    return this.meta.encrypted;
  }

  validateLayout() {
    if (this.data.length !== PAYLOAD_SIZE) {
      throw new Error("This save's data has an unexpected size, so it is not supported.");
    }
    const version = this.u32(0);
    if (version === 0x2d) {
      throw new Error("This is a console save converted to PC, which uses a different layout and is not supported.");
    }
    if (version !== PAYLOAD_VERSION) {
      throw new Error(`Unsupported P5R save version 0x${version.toString(16)}.`);
    }
    // Checking a value per record ensures the fixed offsets below are correct.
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

  view() {
    return new DataView(this.data.buffer, this.data.byteOffset, this.data.byteLength);
  }

  u8(offset) {
    return this.data[offset];
  }

  u16(offset) {
    return this.view().getUint16(offset, true);
  }

  u32(offset) {
    return this.view().getUint32(offset, true);
  }

  snapshotMatches(offset, length) {
    if (offset + length > SNAPSHOT_LENGTH) return false;
    for (let index = offset; index < offset + length; index += 1) {
      if (this.data[index] !== this.data[index + SNAPSHOT_OFFSET]) return false;
    }
    return true;
  }

  // The older copy of the state is updated only where it still matched the
  // current state before the edit. `scope` is the enclosing record (a Persona
  // or Confidant slot), so a field is never copied into a slot that holds a
  // different Persona or Confidant in the older copy.
  writeBytes(offset, bytes, scope = { offset, length: bytes.length }) {
    if (!Number.isInteger(offset) || offset < 0 || offset + bytes.length > this.data.length) {
      throw new Error("Save write is outside the payload.");
    }
    if (offset < scope.offset || offset + bytes.length > scope.offset + scope.length) {
      throw new Error("Save write is outside its record.");
    }
    const mirror = this.snapshotMatches(scope.offset, scope.length);
    this.data.set(bytes, offset);
    if (mirror) this.data.set(bytes, offset + SNAPSHOT_OFFSET);
  }

  setU8(offset, value, scope) {
    this.writeBytes(offset, Uint8Array.of(value & 0xff), scope);
  }

  setU16(offset, value, scope) {
    const bytes = new Uint8Array(2);
    new DataView(bytes.buffer).setUint16(0, value, true);
    this.writeBytes(offset, bytes, scope);
  }

  setU32(offset, value, scope) {
    const bytes = new Uint8Array(4);
    new DataView(bytes.buffer).setUint32(0, value >>> 0, true);
    this.writeBytes(offset, bytes, scope);
  }

  toBytes() {
    return writeContainer(this.meta, this.header, this.data);
  }
}
