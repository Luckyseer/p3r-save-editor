export const GVAS_MAGIC = Uint8Array.of(0x47, 0x56, 0x41, 0x53);
export const STEAM_MAGIC = Uint8Array.of(0x15, 0x00, 0x65, 0x0b);
export const STEAM_KEY = new TextEncoder().encode(
  "ae5zeitaix1joowooNgie3fahP5Ohph",
);
export const P3R_CLASS_MARKER = "/Script/xrd777.XRD777SaveGame\0";
// Episode Aigis uses the same GVAS/SaveDataArea container with a different
// Unreal save-game class. Playable Aigis and Metis have separate unit records;
// the original protagonist, party Aigis, and Shinjiro records are retained.
export const ASTREA_CLASS_MARKER = "/Script/xrd777.AstreaSaveGame\0";
export const SUPPORTED_CLASS_MARKERS = Object.freeze([
  P3R_CLASS_MARKER,
  ASTREA_CLASS_MARKER,
]);

export const SUPPORTED_VERSIONS = new Set([1, 2]);
// SaveDataArea indexes in this file are for the original release layout. A
// later game update inserted four words without changing SaveGameVersion, so
// version 2 saves exist in both layouts. Compared across 15 original-layout and
// 6 updated-layout Steam saves, three words are inserted between indexes 1495
// and 1511 (before Elizabeth's request table) and a fourth between 1602 and
// 1925 (before the gameplay blocks). No edited field lies in either gap.
export const SAVE_LAYOUTS = Object.freeze(["original", "updated"]);
export const UPDATED_LAYOUT_SHIFTS = Object.freeze([
  { from: 1925, shift: 4 },
  { from: 1511, shift: 3 },
]);
// Used only when a save's party formation does not identify its layout.
export const LAYOUT_BY_VERSION = Object.freeze({ 1: "original", 2: "updated" });
// P3R stores this counter at 30 ticks per elapsed second. Its maximum stored
// value of 107,998,200 corresponds to the game's 999h 59m display limit.
export const PLAY_TIME_TICKS_PER_SECOND = 30;
export const MAX_PLAY_TIME_SECONDS = (999 * 3600) + (59 * 60);

// Difficulty is stored both in the visible save header and as a one-hot flag
// in the gameplay data. The gameplay word contains unrelated flags, so edits
// must only replace this mask.
export const DIFFICULTIES = Object.freeze([
  { id: 0, name: "Peaceful", flag: 0x00002000 },
  { id: 1, name: "Easy", flag: 0x00004000 },
  { id: 2, name: "Normal", flag: 0x00008000 },
  { id: 3, name: "Hard", flag: 0x00010000 },
  { id: 4, name: "Merciless", flag: 0x00020000 },
]);
export const DIFFICULTY_WORD_INDEX = 384;
export const DIFFICULTY_FLAG_MASK = 0x0003e000;

// The serialized ItemBag begins 12 bytes earlier than the current in-memory
// UGlobalWork declaration. This original-layout base was verified against real
// Steam saves in both layouts and their recent-item acquisition history.
export const ITEM_BAG_ARRAY_BASE = 5368;
export const ITEM_QUANTITY_MAX = 99;
export const RECENT_ITEMS_OFFSET = 0x1d00;
export const RECENT_ITEMS_COUNT = 30;

// Event Items hold story keys, so bulk edits skip them. The game only ever
// grants one of each costume.
export const ITEM_CATEGORIES = Object.freeze({
  0: { name: "Weapons", offset: 0x0000, size: 1024 },
  1: { name: "Armor", offset: 0x0400, size: 1024 },
  2: { name: "Footwear", offset: 0x0800, size: 1024 },
  3: { name: "Accessories", offset: 0x0c00, size: 512 },
  4: { name: "Items", offset: 0x0e00, size: 1024 },
  5: { name: "Event Items", offset: 0x1200, size: 256, keyItems: true },
  6: { name: "Materials", offset: 0x1300, size: 1024 },
  7: { name: "Skill Cards", offset: 0x1700, size: 1024 },
  8: { name: "Costumes", offset: 0x1b00, size: 512, bulkMax: 1 },
});

export const CORE_FIELDS = Object.freeze({
  money: { label: "Yen", index: 7257, min: 0, max: 9_999_999 },
  playTime: { label: "Play time", index: 12832, min: 0, max: MAX_PLAY_TIME_SECONDS },
});

export const PLAYER_NAME_MAX_LENGTH = 8;
// CharacterName stores fixed 64-byte first-name, last-name, and combined-name
// buffers. All three must stay synchronized when either visible field changes.
export const PLAYER_NAME_BUFFER_WORD_COUNT = 16;
export const PLAYER_FULL_NAME_INDEX = 17968;
export const PLAYER_NAME_FIELDS = Object.freeze({
  firstName: { label: "First name", headerName: "FirstName", index: 17936 },
  lastName: { label: "Last name", headerName: "LastName", index: 17952 },
});

// Cumulative thresholds from Xrd777's HeroParameterDataAsset. The source
// table stores the additional points required for each successive level.
export const SOCIAL_STATS = Object.freeze([
  {
    key: "academics",
    label: "Academics points",
    index: 5352,
    levels: [
      [0, "Slacker"],
      [20, "Average"],
      [55, "Above Average"],
      [100, "Smart"],
      [155, "Intelligent"],
      [230, "Genius"],
    ],
  },
  {
    key: "charm",
    label: "Charm points",
    index: 5354,
    levels: [
      [0, "Plain"],
      [15, "Unpolished"],
      [30, "Confident"],
      [45, "Smooth"],
      [70, "Popular"],
      [100, "Charismatic"],
    ],
  },
  {
    key: "courage",
    label: "Courage points",
    index: 5356,
    levels: [
      [0, "Timid"],
      [15, "Ordinary"],
      [30, "Determined"],
      [45, "Tough"],
      [60, "Fearless"],
      [80, "Badass"],
    ],
  },
]);

export const SOCIAL_LINKS = Object.freeze([
  { label: "SEES", arcana: "Fool", index: 5300 },
  { label: "Kenji Tomochika", arcana: "Magician", index: 5302 },
  { label: "Fuuka Yamagishi", arcana: "Priestess", index: 5304 },
  { label: "Mitsuru Kirijo", arcana: "Empress", index: 5306 },
  { label: "Hidetoshi Odagiri", arcana: "Emperor", index: 5308 },
  { label: "Bunkichi & Mitsuko", arcana: "Hierophant", index: 5310 },
  { label: "Yukari Takeba", arcana: "Lovers", index: 5312 },
  { label: "Kazushi Miyamoto", arcana: "Chariot", index: 5314 },
  { label: "Chihiro Fushimi", arcana: "Justice", index: 5316 },
  { label: "Maya", arcana: "Hermit", index: 5318 },
  { label: "Keisuke Hiraga", arcana: "Fortune", index: 5320 },
  { label: "Yuko Nishiwaki", arcana: "Strength", index: 5322 },
  { label: "Maiko Oohashi", arcana: "Hanged", index: 5324 },
  { label: "Pharos", arcana: "Death", index: 5326 },
  { label: "Bebe", arcana: "Temperance", index: 5328 },
  { label: "President Tanaka", arcana: "Devil", index: 5330 },
  { label: "Mutatsu", arcana: "Tower", index: 5332 },
  { label: "Mamoru Hayase", arcana: "Star", index: 5334 },
  { label: "Nozomi Suemitsu", arcana: "Moon", index: 5336 },
  { label: "Akinari Kamiki", arcana: "Sun", index: 5338 },
  { label: "Nyx Annihilation Team", arcana: "Judgement", index: 5340 },
  { label: "Aigis", arcana: "Aeon", index: 5342 },
]);

export const PERSONA_STOCK_BASE = 13086;
export const PERSONA_ENTRY_WORDS = 12;
export const PERSONA_SLOT_WORDS = PERSONA_ENTRY_WORDS;
export const PERSONA_SLOT_COUNT = 12;

// SaveDataArea block 10053_1 is an array of 464 FDatUnitPersonaEntry records.
// Each record is 0x30 bytes (12 words), and the Persona ID is its array slot.
export const COMPENDIUM_BASE = 7261;
export const COMPENDIUM_ENTRY_COUNT = 464;
export const PERSONA_VALID_FLAG = 0x0001;

// These are valid protagonist-Persona skills produced by fusion mutation, but
// no Persona learns them naturally, so the generated skills.json omits them.
export const MUTATION_SKILLS = Object.freeze([
  { id: 864, name: "Almighty Amp" },
  { id: 866, name: "Magic Mastery" },
]);

// Navigator abilities are valid party-Persona skills but cannot normally be
// equipped by the protagonist, so they are kept separate from skills.json.
export const NAVIGATOR_SKILLS = Object.freeze([
  { id: 245, name: "Full Analysis" },
  { id: 246, name: "Escape Route" },
  { id: 247, name: "Jamming" },
  { id: 248, name: "Tartarus Search" },
  { id: 249, name: "Sylphid Aura" },
  { id: 250, name: "Shock Noise" },
]);

// SaveDataArea block 10050_1 stores ten uint16 character IDs. The active
// combat formation is the protagonist followed by up to three allies.
export const PARTY_FORMATION_BASE = 5360;
export const PARTY_FORMATION_WORD_COUNT = 5;
export const MAX_PARTY_ALLIES = 3;

const supportingParty = [
  { name: "Yukari", id: 2 },
  { name: "Junpei", id: 3 },
  { name: "Akihiko", id: 4 },
  { name: "Mitsuru", id: 5 },
  { name: "Fuuka", id: 6, navigator: true },
  { name: "Aigis", id: 7 },
  { name: "Koromaru", id: 8 },
  { name: "Ken", id: 9 },
  { name: "Shinjiro", id: 10 },
];

export const PARTY_MEMBERS = Object.freeze([
  {
    key: "protagonist",
    name: "Protagonist",
    id: 1,
    hp: 13070,
    sp: 13071,
    level: 13074,
    experience: 13075,
    personaBase: PERSONA_STOCK_BASE,
  },
  ...supportingParty.map((definition, offset) => {
    const hp = 13246 + offset * 176;
    return {
      ...definition,
      key: definition.name.toLowerCase(),
      hp,
      sp: hp + 1,
      level: hp + 17,
      experience: hp + 18,
      personaBase: hp + 16,
    };
  }),
]);

// Version-one SaveDataArea indexes, like PARTY_MEMBERS above. Verified against
// SaveData1.sav (version 2). Blocks 0x1010a_3 and 0x1010b_3 are appended after
// the original party blocks, not at the next 176-word unit-array position.
// FDatUnitWork/FDatUnitStatus field definitions: rirurin/p3rpc.nativetypes,
// p3rpc.nativetypes.Interfaces/Xrd777.cs (linked in the site's credits).
export const EPISODE_AIGIS_PARTY_MEMBERS = Object.freeze([
  {
    key: "aigis", name: "Aigis", id: 12,
    hp: 18702, sp: 18703, level: 18706, experience: 18707,
    personaBase: 18718,
  },
  {
    key: "metis", name: "Metis", id: 11,
    hp: 18526, sp: 18527, level: 18543, experience: 18544,
    personaBase: 18542,
  },
  ...PARTY_MEMBERS.filter((member) => ![1, 7, 10].includes(member.id)),
]);
