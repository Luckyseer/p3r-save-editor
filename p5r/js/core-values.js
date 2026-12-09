import {
  CALENDAR_START,
  CONSOLE_HEAD,
  CONSOLE_NAME_LENGTH,
  DIFFICULTIES,
  MAX_PLAY_TIME_SECONDS,
  MONEY_MAX,
  MONEY_OFFSET,
  NAME_BLOCK,
  PLAY_TIME_OFFSET,
  PLAY_TIME_TICKS_PER_SECOND,
  SOCIAL_STAT_MAX,
  SOCIAL_STATS,
  SOCIAL_STATS_OFFSET,
  TIMES_OF_DAY,
} from "./constants.js";

// Steam containers (native and converted) carry a 0x190-byte header that the
// load menu shows:
//   +0 play time ticks, +4 day, +6 time of day, +8 difficulty, +9 level,
//   +0x10 last name, +0x50 first name, +0x90 preview text (UTF-8).
const HEADER = Object.freeze({
  playTime: 0,
  day: 4,
  timeOfDay: 6,
  difficulty: 8,
  level: 9,
  lastName: [0x10, 0x40],
  firstName: [0x50, 0x40],
  description: [0x90, 0x100],
});

function headerView(save) {
  return new DataView(save.header.buffer, save.header.byteOffset, save.header.byteLength);
}

// PS4 data starts with its own big-endian preview head.
function consoleHeadView(save) {
  return new DataView(save.data.buffer, save.data.byteOffset, CONSOLE_HEAD.difficulty + 1);
}

const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

function formatCalendar(day, timeOfDay) {
  const date = new Date(CALENDAR_START + day * 86_400_000);
  const label = `${date.getUTCMonth() + 1}/${date.getUTCDate()}(${WEEKDAYS[date.getUTCDay()]})`;
  return TIMES_OF_DAY[timeOfDay] ? `${label} ${TIMES_OF_DAY[timeOfDay]}` : label;
}

// A decrypted PS4 save has no container header; its preview comes from the
// data head and the player name block ("First Last").
function getConsoleHeader(save) {
  const head = consoleHeadView(save);
  const nameBytes = save.blockBytes(NAME_BLOCK)?.subarray(0, CONSOLE_NAME_LENGTH) ?? new Uint8Array();
  const [firstName = "", ...rest] = toHalfWidth(readText(nameBytes)).trim().split(/\s+/);
  const day = head.getUint16(CONSOLE_HEAD.day, false);
  return {
    firstName,
    lastName: rest.join(" "),
    calendar: formatCalendar(day, head.getUint16(CONSOLE_HEAD.timeOfDay, false)),
    location: "",
    day,
    level: head.getUint8(CONSOLE_HEAD.level),
    difficulty: DIFFICULTIES[head.getUint8(CONSOLE_HEAD.difficulty)] ?? "Unknown",
    playTime: Math.floor(head.getUint32(CONSOLE_HEAD.playTime, false) / PLAY_TIME_TICKS_PER_SECOND),
  };
}

function readText(bytes) {
  const end = bytes.indexOf(0);
  return new TextDecoder().decode(end < 0 ? bytes : bytes.subarray(0, end));
}

// The game stores names as full-width characters.
function toHalfWidth(value) {
  return value.replace(/[！-～]/g, (character) => String.fromCharCode(character.charCodeAt(0) - 0xfee0))
    .replace(/　/g, " ");
}

function readDescription(save) {
  const [offset, length] = HEADER.description;
  return readText(save.header.subarray(offset, offset + length));
}

function writeDescription(save, value) {
  const [offset, length] = HEADER.description;
  const encoded = new TextEncoder().encode(value);
  if (encoded.length >= length) return;
  save.header.fill(0, offset, offset + length);
  save.header.set(encoded, offset);
}

// Rewrites the numbers on one preview line ("PLV:14 Goro" or
// "PLAY TIME:10h 17m"), keeping the game's wording in any language.
function updateDescriptionLine(save, prefix, numbers) {
  const lines = readDescription(save).split("\n");
  const index = lines.findIndex((line) => line.startsWith(prefix));
  if (index < 0) return;
  let next = 0;
  lines[index] = prefix + lines[index].slice(prefix.length).replace(/\d+/g, (match) => (
    next < numbers.length ? String(numbers[next++]) : match
  ));
  writeDescription(save, lines.join("\n"));
}

export function getHeader(save) {
  if (!save.header) return getConsoleHeader(save);
  const view = headerView(save);
  const [lastOffset, lastLength] = HEADER.lastName;
  const [firstOffset, firstLength] = HEADER.firstName;
  const description = readDescription(save).split("\n").filter((line) => line.trim());
  const [calendar = "", location = ""] = (description[0] ?? "").split(",");
  return {
    firstName: toHalfWidth(readText(save.header.subarray(firstOffset, firstOffset + firstLength))),
    lastName: toHalfWidth(readText(save.header.subarray(lastOffset, lastOffset + lastLength))),
    // Saves converted from PS4 may have no preview text.
    calendar: calendar.trim() || formatCalendar(view.getUint16(HEADER.day, true), view.getUint8(HEADER.timeOfDay)),
    location: location.trim(),
    day: view.getUint16(HEADER.day, true),
    level: view.getUint8(HEADER.level),
    difficulty: DIFFICULTIES[view.getUint8(HEADER.difficulty)] ?? "Unknown",
    playTime: Math.floor(view.getUint32(HEADER.playTime, true) / PLAY_TIME_TICKS_PER_SECOND),
  };
}

export function setHeaderLevel(save, level) {
  if (save.hasConsoleHead) consoleHeadView(save).setUint8(CONSOLE_HEAD.level, level);
  if (!save.header) return;
  headerView(save).setUint8(HEADER.level, level);
  updateDescriptionLine(save, "PLV", [level]);
}

export function getMoney(save) {
  return save.u32(MONEY_OFFSET);
}

export function setMoney(save, value) {
  if (!Number.isInteger(value) || value < 0 || value > MONEY_MAX) {
    throw new Error(`Money must be between 0 and ${MONEY_MAX.toLocaleString("en-US")}.`);
  }
  save.setU32(MONEY_OFFSET, value);
}

export function getPlayTime(save) {
  return Math.floor(save.u32(PLAY_TIME_OFFSET) / PLAY_TIME_TICKS_PER_SECOND);
}

export function setPlayTime(save, seconds) {
  if (!Number.isInteger(seconds) || seconds < 0 || seconds > MAX_PLAY_TIME_SECONDS) {
    throw new Error("Play time must be between 0 and 999h 59m.");
  }
  const ticks = seconds * PLAY_TIME_TICKS_PER_SECOND;
  save.setU32(PLAY_TIME_OFFSET, ticks);
  if (save.hasConsoleHead) consoleHeadView(save).setUint32(CONSOLE_HEAD.playTime, ticks, false);
  if (!save.header) return;
  headerView(save).setUint32(HEADER.playTime, ticks, true);
  updateDescriptionLine(save, "PLAY TIME", [Math.floor(seconds / 3600), Math.floor((seconds % 3600) / 60)]);
}

export function getSocialStats(save) {
  return SOCIAL_STATS.map((stat, index) => ({
    ...stat,
    index,
    value: save.u16(SOCIAL_STATS_OFFSET + index * 2),
  }));
}

export function setSocialStat(save, key, value) {
  const index = SOCIAL_STATS.findIndex((stat) => stat.key === key);
  if (index < 0) throw new Error("Unknown social stat.");
  if (!Number.isInteger(value) || value < 0 || value > SOCIAL_STAT_MAX) {
    throw new Error(`Social stat points must be between 0 and ${SOCIAL_STAT_MAX}.`);
  }
  save.setU16(SOCIAL_STATS_OFFSET + index * 2, value);
}
