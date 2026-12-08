import {
  CONTAINER_ENCRYPTED_FLAG,
  CONTAINER_KEY_BASE64,
  CONTAINER_MAGIC,
  DATA_COMPRESSED_FLAG,
  HEADER_COMPRESSED_FLAG,
  HEADER_SIZE,
} from "./constants.js";

// P5R PC saves wrap a 0x190-byte preview header and the game payload:
//   "DATA" | file CRC | timestamp | flags | IV | AES-256-CBC body
// The body starts with a 0x20-byte block (sizes, flags, payload CRC), followed
// by the zlib-compressed header and payload, each padded to 16 bytes.
// Format reference: https://github.com/zarroboogs/fiber-saveutil

const OUTER_SIZE = 0x20;
const BODY_META_SIZE = 0x20;
const AES_BLOCK = 16;

const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let index = 0; index < 256; index += 1) {
    let value = index << 24;
    for (let bit = 0; bit < 8; bit += 1) {
      value = value & 0x80000000 ? ((value << 1) ^ 0x04c11db7) >>> 0 : (value << 1) >>> 0;
    }
    table[index] = value;
  }
  return table;
})();

// CRC-32/MPEG-2, used for both the file and payload checksums.
export function crc32(bytes) {
  let value = 0xffffffff;
  for (let index = 0; index < bytes.length; index += 1) {
    value = ((value << 8) ^ CRC_TABLE[(bytes[index] ^ (value >>> 24)) & 0xff]) >>> 0;
  }
  return value >>> 0;
}

function view(bytes) {
  return new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
}

function align16(value) {
  return (value + 15) & ~15;
}

let keyPromise = null;
function containerKey() {
  if (!globalThis.crypto?.subtle) {
    throw new Error("This browser cannot decrypt P5R saves here. Open the editor over HTTPS.");
  }
  keyPromise ??= crypto.subtle.importKey(
    "raw",
    Uint8Array.from(atob(CONTAINER_KEY_BASE64), (character) => character.charCodeAt(0)),
    "AES-CBC",
    false,
    ["encrypt", "decrypt"],
  );
  return keyPromise;
}

// Web Crypto only implements PKCS#7-padded CBC. The save body is unpadded, so
// a valid padding block is appended before decrypting: E(pad XOR lastBlock).
async function decryptBody(ciphertext, iv) {
  const key = await containerKey();
  const lastBlock = ciphertext.slice(ciphertext.length - AES_BLOCK);
  const padding = new Uint8Array(AES_BLOCK).fill(AES_BLOCK);
  const paddingBlock = new Uint8Array(
    await crypto.subtle.encrypt({ name: "AES-CBC", iv: lastBlock }, key, padding),
  ).slice(0, AES_BLOCK);
  const padded = new Uint8Array(ciphertext.length + AES_BLOCK);
  padded.set(ciphertext);
  padded.set(paddingBlock, ciphertext.length);
  return new Uint8Array(await crypto.subtle.decrypt({ name: "AES-CBC", iv }, key, padded));
}

async function encryptBody(plaintext, iv) {
  const key = await containerKey();
  const encrypted = new Uint8Array(
    await crypto.subtle.encrypt({ name: "AES-CBC", iv }, key, plaintext),
  );
  return encrypted.slice(0, plaintext.length);
}

async function transform(bytes, stream) {
  const writer = stream.writable.getWriter();
  const written = writer.write(bytes).then(() => writer.close());
  // The readable side reports stream errors; avoid a second, unhandled report.
  written.catch(() => {});
  const output = new Uint8Array(await new Response(stream.readable).arrayBuffer());
  await written;
  return output;
}

async function inflate(bytes) {
  try {
    return await transform(bytes, new DecompressionStream("deflate"));
  } catch {
    throw new Error("The save's compressed data is damaged.");
  }
}

function deflate(bytes) {
  return transform(bytes, new CompressionStream("deflate"));
}

export function isContainer(raw) {
  return raw.length >= OUTER_SIZE && CONTAINER_MAGIC.every((byte, index) => raw[index] === byte);
}

export async function readContainer(raw) {
  if (!isContainer(raw)) {
    throw new Error("Unrecognized file. Select a Persona 5 Royal DATA.DAT save.");
  }
  if (raw.length < OUTER_SIZE + BODY_META_SIZE) throw new Error("The save file is incomplete.");
  const outer = view(raw);
  if (crc32(raw.subarray(8)) !== outer.getUint32(4, true)) {
    throw new Error("The save file's checksum does not match its contents. It may be damaged or incomplete.");
  }
  const timestamp = outer.getUint32(8, true);
  const fileFlags = outer.getUint32(12, true);
  const iv = raw.slice(16, OUTER_SIZE);
  const encrypted = (fileFlags & CONTAINER_ENCRYPTED_FLAG) !== 0;

  let body = raw.slice(OUTER_SIZE);
  if (encrypted) {
    if (body.length % AES_BLOCK !== 0) throw new Error("The encrypted save body has an invalid length.");
    body = await decryptBody(body, iv);
  }

  const meta = view(body);
  const headerSize = meta.getUint16(0, true);
  const headerSizeCompressed = meta.getUint16(2, true);
  const dataSize = meta.getUint32(4, true);
  const dataSizeCompressed = meta.getUint32(8, true);
  const saveFlags = meta.getUint32(12, true);
  const dataCrc = meta.getUint32(16, true);
  const headerCompressed = (saveFlags & HEADER_COMPRESSED_FLAG) !== 0;
  const dataCompressed = (saveFlags & DATA_COMPRESSED_FLAG) !== 0;

  // Header sizes count from the start of the file, including the outer block.
  const headerEnd = headerCompressed ? headerSizeCompressed : headerSize;
  const headerStart = BODY_META_SIZE;
  if (headerSize !== 0x40 + HEADER_SIZE || headerEnd - OUTER_SIZE > body.length || headerEnd < 0x40) {
    throw new Error("The save header has an unsupported size.");
  }
  const headerPayload = body.subarray(headerStart, headerEnd - OUTER_SIZE);
  const header = headerCompressed ? await inflate(headerPayload) : headerPayload.slice();
  if (header.length !== HEADER_SIZE) throw new Error("The save header has an unsupported size.");

  const dataStart = align16(headerEnd) - OUTER_SIZE;
  const dataLength = dataCompressed ? dataSizeCompressed : dataSize;
  if (dataStart + dataLength > body.length) throw new Error("The save data is incomplete.");
  const dataPayload = body.subarray(dataStart, dataStart + dataLength);
  const data = dataCompressed ? await inflate(dataPayload) : dataPayload.slice();
  if (data.length !== dataSize) throw new Error("The save data has an unexpected size.");
  if (crc32(data) !== dataCrc) {
    throw new Error("The save data's checksum does not match its contents. It may be damaged.");
  }

  return {
    header,
    data,
    meta: {
      timestamp,
      fileFlags,
      iv,
      encrypted,
      saveFlags,
      headerCompressed,
      dataCompressed,
      reserved: body.slice(0x14, BODY_META_SIZE),
    },
  };
}

// Rebuilds the container with the original flags, timestamp, and IV, so only
// the edited header and payload (and their checksums) change.
export async function writeContainer(meta, header, data) {
  if (header.length !== HEADER_SIZE) throw new Error("The save header has an unexpected size.");
  const headerPayload = meta.headerCompressed ? await deflate(header) : header;
  const dataPayload = meta.dataCompressed ? await deflate(data) : data;
  const headerSize = 0x40 + header.length;
  const headerSizeCompressed = meta.headerCompressed ? 0x40 + headerPayload.length : 0;
  if (headerSizeCompressed > 0xffff) throw new Error("The save header is too large.");
  const headerEnd = meta.headerCompressed ? headerSizeCompressed : headerSize;

  const body = new Uint8Array(
    BODY_META_SIZE + (align16(headerEnd) - 0x40) + align16(dataPayload.length),
  );
  const bodyView = view(body);
  bodyView.setUint16(0, headerSize, true);
  bodyView.setUint16(2, headerSizeCompressed, true);
  bodyView.setUint32(4, data.length, true);
  bodyView.setUint32(8, meta.dataCompressed ? dataPayload.length : 0, true);
  bodyView.setUint32(12, meta.saveFlags, true);
  bodyView.setUint32(16, crc32(data), true);
  body.set(meta.reserved, 0x14);
  body.set(headerPayload, BODY_META_SIZE);
  body.set(dataPayload, align16(headerEnd) - OUTER_SIZE);

  const encryptedBody = meta.encrypted ? await encryptBody(body, meta.iv) : body;
  const output = new Uint8Array(OUTER_SIZE + encryptedBody.length);
  const outputView = view(output);
  output.set(CONTAINER_MAGIC, 0);
  outputView.setUint32(8, meta.timestamp, true);
  outputView.setUint32(12, meta.fileFlags, true);
  output.set(meta.iv, 16);
  output.set(encryptedBody, OUTER_SIZE);
  outputView.setUint32(4, crc32(output.subarray(8)), true);
  return output;
}
