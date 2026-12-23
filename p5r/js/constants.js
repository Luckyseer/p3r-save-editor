// Persona 5 Royal Steam (DATA.DAT) layout. Offsets are relative to the
// decompressed save payload and were verified against eight real Steam saves
// spanning April to October of a first playthrough.

export const CONTAINER_MAGIC = Uint8Array.of(0x44, 0x41, 0x54, 0x41); // "DATA"
// AES-256-CBC key used by the PC release (documented by zarroboogs/fiber-saveutil).
export const CONTAINER_KEY_BASE64 = "3lOZS0kYSoOOtkC4c7IDfvNXnxIprUPTlUGVC3yBJF0=";
export const CONTAINER_ENCRYPTED_FLAG = 0x80000000;
export const HEADER_COMPRESSED_FLAG = 0x1;
export const DATA_COMPRESSED_FLAG = 0x2;
export const HEADER_SIZE = 0x190;

// Native Steam saves use payload version 0x31. Decrypted PS4 saves, and PS4
// saves converted to PC, use version 0x2D.
export const PAYLOAD_VERSION = 0x31;
export const CONSOLE_PAYLOAD_VERSION = 0x2d;

// Both layouts are a list of numbered blocks holding the same fields:
//   Steam: little-endian, 16-byte block headers from offset 0x10, each block
//          padded to 16 bytes, ending with block 0xFFFFFFFF.
//   PS4:   big-endian, 8-byte block headers from offset 0x48, no padding,
//          ending with block 0x2000.
// Offsets in this file are Steam offsets. Each one is translated to the same
// position inside the same block of the loaded save. Block (id + 0x8000) is an
// older copy of block id, kept in step where it still matches.
export const SNAPSHOT_BLOCK_DELTA = 0x8000;
export const STEAM_BLOCK_START = 0x10;
export const STEAM_BLOCK_END = 0xffffffff;
export const CONSOLE_BLOCK_START = 0x48;
export const CONSOLE_BLOCK_END = 0x2000;
// [block id, Steam data offset, size] for every block the editor uses.
export const EDITED_BLOCKS = Object.freeze([
  ...Array.from({ length: 10 }, (_, index) => [0x10001 + index, 0x20 + index * 0x2b0, 0x2a0]),
  [0x10012, 0x1b30, 0x1a78], // inventory
  [0x10013, 0x35c0, 0x4], // money
  [0x10016, 0x4240, 0x5700], // Compendium
  [0x1001a, 0x136a0, 0x188], // Confidants
  [0x1001d, 0x139e0, 0xa], // social stats
  [0x10021, 0x17390, 0x4], // play time
]);
// Player name block: UTF-8 "First Last" at the start of the PS4 layout.
export const NAME_BLOCK = 0x1001c;
export const CONSOLE_NAME_LENGTH = 56;

// PS4 saves begin with a 0x48-byte big-endian preview of the save.
export const CONSOLE_HEAD = Object.freeze({
  day: 0x06,
  timeOfDay: 0x08,
  playTime: 0x0c,
  level: 0x10,
  difficulty: 0x11,
});
// Day 0 is Friday 1 April 2016. Only verified time-of-day values are named.
export const CALENDAR_START = Date.UTC(2016, 3, 1);
export const TIMES_OF_DAY = Object.freeze({ 3: "Afternoon", 4: "After School", 5: "Evening" });

// Play time is counted at 30 ticks per second, in the header and the payload.
export const PLAY_TIME_TICKS_PER_SECOND = 30;
export const PLAY_TIME_OFFSET = 0x17390;
export const MAX_PLAY_TIME_SECONDS = (999 * 3600) + (59 * 60);

export const MONEY_OFFSET = 0x35c0;
export const MONEY_MAX = 9_999_999;

export const DIFFICULTIES = Object.freeze(["Safety", "Easy", "Normal", "Hard", "Merciless"]);

// Ten 0x2B0-byte unit records (HP and SP are u32). Each stores its member number at +0x14, which
// is checked before any party value is read or written.
export const PARTY_BASE = 0x2c;
export const PARTY_STRIDE = 0x2b0;
export const PARTY_FIELDS = Object.freeze({
  hp: 0x00,
  sp: 0x04,
  level: 0x0c,
  experience: 0x10,
  memberId: 0x14,
  personas: 0x38,
  equipment: 0x278,
});
export const PARTY_MEMBERS = Object.freeze([
  { key: "joker", name: "Joker", id: 1 },
  { key: "ryuji", name: "Ryuji", id: 2 },
  { key: "morgana", name: "Morgana", id: 3 },
  { key: "ann", name: "Ann", id: 4 },
  { key: "yusuke", name: "Yusuke", id: 5 },
  { key: "makoto", name: "Makoto", id: 6 },
  { key: "haru", name: "Haru", id: 7 },
  { key: "futaba", name: "Futaba", id: 8 },
  { key: "akechi", name: "Akechi", id: 9 },
  { key: "kasumi", name: "Kasumi", id: 10 },
]);
export const PARTY_LIMITS = Object.freeze({
  hp: [0, 999],
  sp: [0, 999],
  level: [1, 99],
  experience: [0, 9_999_999],
});

// Persona records share one 48-byte layout in Joker's stock, each teammate's
// unit record, and the Compendium.
export const PERSONA_ENTRY_SIZE = 0x30;
export const PERSONA_SLOT_COUNT = 12;
export const PERSONA_SKILL_COUNT = 8;
export const PERSONA_FIELDS = Object.freeze({
  flags: 0x00,
  id: 0x02,
  level: 0x04,
  trait: 0x06,
  experience: 0x08,
  skills: 0x0c,
  stats: 0x1c,
});
export const PERSONA_VALID_FLAG = 0x0001;
export const PERSONA_STAT_NAMES = Object.freeze(["strength", "magic", "endurance", "agility", "luck"]);

// The Compendium is an array of Persona records indexed by Persona ID - 1.
// Bit 0x0800 is kept when an entry is locked or unlocked.
export const COMPENDIUM_BASE = 0x4270;
export const COMPENDIUM_SLOT_COUNT = 463;
export const COMPENDIUM_PRESERVED_FLAGS = 0x0800;

// 23 Confidant slots of 16 bytes: Confidant ID at +6, rank at +8, and
// progress at +10. Unmet Confidants have no slot. Romanceable Confidants switch
// to a second ID when the player stays friends with them, and Kasumi's record
// has another pair as Sumire.
// IDs: https://amicitia.miraheze.org/wiki/Persona_5_Royal/Confidants
export const CONFIDANT_BASE = 0x136a0;
export const CONFIDANT_STRIDE = 16;
export const CONFIDANT_SLOT_COUNT = 23;
export const CONFIDANT_FIELDS = Object.freeze({ id: 6, rank: 8 });
export const CONFIDANTS = Object.freeze([
  { ids: [1], arcana: "Fool", name: "Igor" },
  { ids: [2], arcana: "Magician", name: "Morgana" },
  { ids: [3, 23], arcana: "Priestess", name: "Makoto Niijima" },
  { ids: [4, 24], arcana: "Empress", name: "Haru Okumura" },
  { ids: [5], arcana: "Emperor", name: "Yusuke Kitagawa" },
  { ids: [6], arcana: "Hierophant", name: "Sojiro Sakura" },
  { ids: [7, 25], arcana: "Lovers", name: "Ann Takamaki" },
  { ids: [8], arcana: "Chariot", name: "Ryuji Sakamoto" },
  { ids: [9], arcana: "Justice", name: "Goro Akechi" },
  { ids: [10, 26], arcana: "Hermit", name: "Futaba Sakura" },
  { ids: [11, 27], arcana: "Fortune", name: "Chihaya Mifune" },
  { ids: [12], arcana: "Strength", name: "Caroline & Justine" },
  { ids: [13], arcana: "Hanged Man", name: "Munehisa Iwai" },
  { ids: [14, 28], arcana: "Death", name: "Tae Takemi" },
  { ids: [15, 29], arcana: "Temperance", name: "Sadayo Kawakami" },
  { ids: [16, 30], arcana: "Devil", name: "Ichiko Ohya" },
  { ids: [17], arcana: "Tower", name: "Shinya Oda" },
  { ids: [18, 31], arcana: "Star", name: "Hifumi Togo" },
  { ids: [19], arcana: "Moon", name: "Yuuki Mishima" },
  { ids: [20], arcana: "Sun", name: "Toranosuke Yoshida" },
  { ids: [21, 32], arcana: "Judgement", name: "Sae Niijima" },
  { ids: [33, 34, 36, 37], arcana: "Faith", name: "Kasumi Yoshizawa" },
  { ids: [35], arcana: "Councillor", name: "Takuto Maruki" },
]);
// The World has an ID but no rank to edit, so it is accepted without being listed.
export const WORLD_CONFIDANT_ID = 22;
export const CONFIDANT_MAX_RANK = 10;

// Social stat point totals, stored as u16 values in this order. Thresholds are
// from aqiu384/megaten-database (docs/p5r/overworld.md).
export const SOCIAL_STATS_OFFSET = 0x139e0;
export const SOCIAL_STAT_MAX = 999;
export const SOCIAL_STATS = Object.freeze([
  { key: "knowledge", label: "Knowledge", levels: [[0, "Oblivious"], [34, "Learned"], [82, "Scholarly"], [126, "Encyclopedic"], [192, "Erudite"]] },
  { key: "charm", label: "Charm", levels: [[0, "Existent"], [6, "Head-Turning"], [52, "Suave"], [92, "Charismatic"], [132, "Debonair"]] },
  { key: "proficiency", label: "Proficiency", levels: [[0, "Bumbling"], [12, "Workmanlike"], [34, "Skilled"], [60, "Masterful"], [87, "Transcendent"]] },
  { key: "guts", label: "Guts", levels: [[0, "Milquetoast"], [11, "Bold"], [38, "Staunch"], [68, "Dauntless"], [113, "Lionhearted"]] },
  { key: "kindness", label: "Kindness", levels: [[0, "Inoffensive"], [14, "Considerate"], [47, "Empathetic"], [94, "Selfless"], [136, "Angelic"]] },
]);

export const ITEM_QUANTITY_MAX = 99;

// Item quantities are one byte per item, indexed by the low 12 bits of the
// game's item ID; the high 4 bits select the category. Verified against the
// recent-item history and every party member's equipment.
export const ITEM_CATEGORIES = Object.freeze({
  0: { name: "Melee Weapons", offset: 0x1b30, size: 0x400, max: 99 },
  1: { name: "Armor", offset: 0x1f30, size: 0x400, max: 99 },
  2: { name: "Accessories", offset: 0x2330, size: 0x200, max: 99 },
  3: { name: "Items", offset: 0x2530, size: 0x400, max: 99 },
  4: { name: "Key Items", offset: 0x2930, size: 0x100, max: 1, readOnly: true },
  5: { name: "Treasures & Materials", offset: 0x2a30, size: 0x400, max: 99 },
  6: { name: "Skill Cards", offset: 0x2e30, size: 0x400, max: 99 },
  7: { name: "Outfits", offset: 0x3230, size: 0x200, max: 1 },
  8: { name: "Ranged Weapons", offset: 0x3430, size: 0x100, max: 99 },
});

// Party members' own Personas (IDs 201-250) are not Compendium entries, so
// they are named here instead of in data/personas.json. Source: megaten-database.
export const PARTY_PERSONA_NAMES = Object.freeze({
  201: "Arsene",
  202: "Captain Kidd",
  203: "Zorro",
  204: "Carmen",
  205: "Goemon",
  206: "Johanna",
  207: "Milady",
  208: "Necronomicon",
  209: "Robin Hood",
  210: "Loki",
  211: "Satanael",
  212: "Seiten Taisei",
  213: "Mercurius",
  214: "Hecate",
  215: "Kamu Susano-o",
  216: "Anat",
  217: "Astarte",
  218: "Prometheus",
  219: "Loki",
  220: "Arsene",
  221: "Captain Kidd",
  222: "Zorro",
  223: "Carmen",
  224: "Goemon",
  225: "Johanna",
  226: "Milady",
  227: "Necronomicon",
  228: "Robin Hood",
  230: "Lucifer",
  231: "Seiten Taisei",
  232: "Mercurius",
  233: "Hecate",
  234: "Kamu Susano-o",
  235: "Anat",
  236: "Astarte",
  237: "Prometheus",
  238: "Loki",
  239: "Loki",
  240: "Cendrillon",
  241: "Vanadis",
  242: "William",
  243: "Diego",
  244: "Celestine",
  245: "Gorokichi",
  246: "Agnes",
  247: "Lucy",
  248: "Al Azif",
  249: "Hereward",
  250: "Ella",
});
