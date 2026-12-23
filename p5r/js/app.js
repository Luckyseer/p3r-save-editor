import {
  ITEM_CATEGORIES,
  MAX_PLAY_TIME_SECONDS,
  MONEY_MAX,
  PARTY_PERSONA_NAMES,
  PERSONA_STAT_NAMES,
  SOCIAL_STAT_MAX,
} from "./constants.js";
import {
  getCompendium,
  isCompendiumUnlocked,
  setCompendiumUnlocked,
  unlockCompendiumPersonas,
} from "./compendium.js";
import { getConfidants, setConfidantRank } from "./confidants.js";
import {
  getHeader,
  getMoney,
  getPlayTime,
  getSocialStats,
  setMoney,
  setPlayTime,
  setSocialStat,
} from "./core-values.js";
import {
  applyBulkQuantities,
  getBulkCategories,
  getItemQuantity,
  planBulkQuantities,
  setItemQuantity,
} from "./inventory.js";
import { P5RSave } from "./p5r-save.js";
import { getParty, setPartyPersonaSkill, setPartyValue } from "./party.js";
import {
  clearPersona,
  getPersonaStock,
  replacePersona,
  setPersonaSkill,
  setPersonaValue,
} from "./persona-stock.js";

const MAX_FILE_SIZE = 10 * 1024 * 1024;
const ITEM_PAGE_SIZE = 50;
const PARTY_FIELD_LABELS = { hp: "HP", sp: "SP", level: "level", experience: "EXP" };

const state = {
  items: [],
  personas: [],
  skills: [],
  personaById: new Map(),
  traits: [],
  traitNames: new Map(),
  skillNames: new Map(),
  originalRaw: null,
  save: null,
  fileName: null,
  changes: new Map(),
  itemPage: 1,
  skillPicker: null,
};

const elements = Object.fromEntries(
  [
    "landing", "editor", "dropZone", "saveInput", "loadStatus",
    "loadedFileName", "loadedFileMeta", "overviewCards", "coreFields", "changeCount",
    "changeList", "itemSearch", "itemCategory", "ownedOnly",
    "openBulk", "bulkDialog", "bulkQuantity", "bulkCategories", "bulkSummary",
    "cancelBulk", "applyBulk", "showUnused", "inventorySummary", "inventoryRows", "itemPrev", "itemNext",
    "itemPage", "partyGrid", "personaGrid", "compendiumSearch",
    "compendiumFilter", "compendiumSummary", "compendiumGrid", "unlockBaseCompendium",
    "unlockAllCompendium", "socialStats", "confidantList", "confidantSummary",
    "dirtyDot", "dirtyLabel", "resetChanges", "downloadSave", "safetyDialog", "toast",
    "downloadDialog", "downloadedFileName", "consoleDownloadedFileName",
    "skillDialog", "skillDialogTitle", "closeSkillDialog", "skillSearch",
    "skillResultCount", "skillChoices",
  ].map((id) => [id, document.getElementById(id)]),
);

function escapeHtml(value) {
  return String(value ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#039;");
}

function parseInteger(value, label) {
  if (String(value).trim() === "" || !/^-?\d+$/.test(String(value).trim())) {
    throw new Error(`${label} must be a whole number.`);
  }
  const parsed = Number(value);
  if (!Number.isSafeInteger(parsed)) throw new Error(`${label} is outside the safe range.`);
  return parsed;
}

function formatDuration(seconds) {
  const total = Math.max(0, Number(seconds) || 0);
  const hours = Math.floor(total / 3600);
  const minutes = Math.floor((total % 3600) / 60);
  const remainder = total % 60;
  return `${hours}h ${minutes}m ${remainder}s`;
}

function showToast(message, isError = false) {
  elements.toast.textContent = message;
  elements.toast.classList.toggle("error", isError);
  elements.toast.classList.add("show");
  clearTimeout(showToast.timeout);
  showToast.timeout = setTimeout(() => elements.toast.classList.remove("show"), 3600);
}

function setLoadStatus(message, isError = false) {
  elements.loadStatus.textContent = message;
  elements.loadStatus.classList.toggle("error", isError);
}

function describeFormat(save) {
  if (save.format === "console") return "Decrypted PS4 save";
  if (save.format === "converted") return "PS4 save converted to PC";
  return save.isEncrypted ? "Steam save" : "Decrypted Steam save";
}

function describeVersion(save) {
  return `version 0x${save.version.toString(16).toUpperCase()}`;
}

function readBulkChanges() {
  const categoryIds = [...elements.bulkCategories.querySelectorAll("input:checked")]
    .map((input) => Number(input.value));
  return planBulkQuantities(
    state.save,
    state.items,
    categoryIds,
    parseInteger(elements.bulkQuantity.value, "Quantity"),
  );
}

function renderBulkSummary() {
  let count = 0;
  let message;
  try {
    count = readBulkChanges().length;
    message = count
      ? `${count.toLocaleString()} ${count === 1 ? "item" : "items"} will be added or raised.`
      : "Nothing to change with these choices.";
  } catch (error) {
    message = error.message;
  }
  elements.bulkSummary.textContent = message;
  elements.applyBulk.disabled = !count;
}

function openBulkDialog() {
  elements.bulkQuantity.value = elements.bulkQuantity.defaultValue;
  elements.bulkCategories.innerHTML = getBulkCategories().map((category) => `
    <label class="bulk-category"><input type="checkbox" value="${category.id}" ${category.selected ? "checked" : ""} /><span>${escapeHtml(category.name)}${category.max === 1 ? " (one of each)" : ""}</span></label>`).join("");
  renderBulkSummary();
  elements.bulkDialog.showModal();
}

function applyBulkItems() {
  editSafely(() => {
    const changes = readBulkChanges();
    applyBulkQuantities(state.save, changes);
    for (const { item, before, after } of changes) {
      markChange(`item:${item.id}`, `${itemName(item.id)} quantity`, before, after, false);
    }
    showToast(`Updated ${changes.length.toLocaleString()} ${changes.length === 1 ? "item" : "items"}.`);
  }, () => {
    renderInventory();
    renderChanges();
  });
}

function markChange(key, label, before, after, rerender = true) {
  const existing = state.changes.get(key);
  const original = existing?.before ?? before;
  if (String(original) === String(after)) state.changes.delete(key);
  else state.changes.set(key, { label, before: original, after });
  if (rerender) renderChanges();
}

function renderChanges() {
  const count = state.changes.size;
  elements.changeCount.textContent = `${count} ${count === 1 ? "edit" : "edits"}`;
  elements.dirtyLabel.textContent = count ? `${count} staged ${count === 1 ? "change" : "changes"}` : "No staged changes";
  elements.dirtyDot.classList.toggle("dirty", count > 0);
  elements.resetChanges.disabled = count === 0;
  elements.downloadSave.disabled = count === 0;
  if (!count) {
    elements.changeList.className = "change-list empty-state";
    elements.changeList.textContent = "No changes yet.";
    return;
  }
  elements.changeList.className = "change-list";
  elements.changeList.innerHTML = [...state.changes.values()]
    .map((change) => `
      <div class="change-row">
        <span>${escapeHtml(change.label)}</span>
        <small>${escapeHtml(change.before)} &rarr; ${escapeHtml(change.after)}</small>
      </div>`)
    .join("");
}

function itemName(itemId) {
  return state.items.find((entry) => entry.id === itemId)?.name ?? `Item ${itemId}`;
}

function personaName(personaId) {
  if (!personaId) return "Empty";
  return state.personaById.get(personaId)?.name
    ?? PARTY_PERSONA_NAMES[personaId]
    ?? `Unknown Persona ${personaId}`;
}

function traitName(traitId) {
  return state.traitNames.get(traitId) || `Unknown trait ${traitId}`;
}

function traitOptions(currentId) {
  const currentKnown = state.traitNames.has(currentId);
  return [
    ...(!currentKnown ? [`<option value="${currentId}" selected>${currentId ? `Unknown trait ${currentId}` : "No trait"}</option>`] : []),
    ...state.traits.map((trait) => `<option value="${trait.id}" ${trait.id === currentId ? "selected" : ""}>${escapeHtml(trait.name)}</option>`),
  ].join("");
}

function skillName(skillId) {
  return state.skillNames.get(skillId) || `Unknown skill ${skillId}`;
}

function skillLabel(skillId) {
  return skillId ? `${skillName(skillId)} [${skillId}]` : "Empty";
}

function renderOverview() {
  const header = getHeader(state.save);
  const playTime = getPlayTime(state.save);
  const name = [header.firstName, header.lastName].filter(Boolean).join(" ") || "Unknown";
  const metrics = [
    ["Character", name, `Level ${header.level} · ${header.difficulty}`],
    ["Calendar", header.calendar || "Unavailable", header.location || "Story date"],
    ["Play time", formatDuration(playTime), "Stored in this save"],
    ["Format", describeFormat(state.save), `Save ${describeVersion(state.save)}`],
  ];
  elements.overviewCards.innerHTML = metrics.map(([label, value, detail]) => `
    <div class="metric-card"><span>${escapeHtml(label)}</span><strong title="${escapeHtml(value)}">${escapeHtml(value)}</strong><small>${escapeHtml(detail)}</small></div>
  `).join("");
  elements.coreFields.innerHTML = `
    <div class="field"><label><span>Money</span><input type="number" min="0" max="${MONEY_MAX}" step="1" value="${getMoney(state.save)}" data-core="money" /></label><small>0 to ${MONEY_MAX.toLocaleString("en-US")}</small></div>
    <div class="field">
      <span class="field-group-label">Play time</span>
      <div class="play-time-inputs">
        <label><span>Hours</span><input type="number" min="0" max="999" step="1" value="${Math.floor(playTime / 3600)}" data-playtime-part="hours" /></label>
        <label><span>Minutes</span><input type="number" min="0" max="59" step="1" value="${Math.floor((playTime % 3600) / 60)}" data-playtime-part="minutes" /></label>
        <label><span>Seconds</span><input type="number" min="0" max="59" step="1" value="${playTime % 60}" data-playtime-part="seconds" /></label>
      </div>
      <small>Up to 999h 59m. Also updates the load-menu preview.</small>
    </div>
  `;
}

function filteredItems() {
  const search = elements.itemSearch.value.trim().toLowerCase();
  const category = elements.itemCategory.value;
  return state.items.filter((item) => {
    if (!elements.showUnused.checked && item.unused) return false;
    if (category !== "all" && String(item.category) !== category) return false;
    const quantity = getItemQuantity(state.save, item.id);
    if (elements.ownedOnly.checked && quantity === 0) return false;
    if (!search) return true;
    return item.name.toLowerCase().includes(search)
      || item.description?.toLowerCase().includes(search)
      || String(item.id).includes(search)
      || `0x${item.id.toString(16)}`.includes(search.replaceAll(" ", ""));
  });
}

function renderInventory() {
  const filtered = filteredItems();
  const pages = Math.max(1, Math.ceil(filtered.length / ITEM_PAGE_SIZE));
  state.itemPage = Math.min(Math.max(1, state.itemPage), pages);
  const start = (state.itemPage - 1) * ITEM_PAGE_SIZE;
  const visible = filtered.slice(start, start + ITEM_PAGE_SIZE);
  const ownedCount = state.items.reduce(
    (count, item) => count + (getItemQuantity(state.save, item.id) > 0 ? 1 : 0),
    0,
  );
  elements.inventorySummary.textContent = `${ownedCount.toLocaleString()} owned types`;
  elements.inventoryRows.innerHTML = visible.length ? visible.map((item) => {
    const quantity = getItemQuantity(state.save, item.id);
    const category = ITEM_CATEGORIES[item.category];
    const details = [
      item.description,
      item.unused ? "Unverified/unused entry" : quantity ? "In inventory" : "Not owned",
    ].filter(Boolean).join(" · ");
    const control = category.max === 1
      ? `<label class="owned-toggle"><input type="checkbox" ${quantity ? "checked" : ""} ${category.readOnly ? "disabled" : ""} aria-label="${escapeHtml(item.name)} owned" data-item-id="${item.id}" data-item-toggle /><span>${quantity ? "Owned" : "Not owned"}</span></label>`
      : `<input class="quantity-input" type="number" min="0" max="${category.max}" step="1" value="${quantity}" ${category.readOnly ? "disabled" : ""} aria-label="${escapeHtml(item.name)} quantity" data-item-id="${item.id}" />`;
    return `
      <div class="table-row" role="row">
        <span class="item-name"><strong>${escapeHtml(item.name)}</strong><small>${escapeHtml(details)}</small></span>
        <span class="category-chip">${escapeHtml(item.categoryName)}</span>
        <span>${item.id}</span>
        ${control}
      </div>`;
  }).join("") : '<div class="empty-state">No matching item IDs.</div>';
  elements.itemPage.textContent = `Page ${state.itemPage} of ${pages} - ${filtered.length.toLocaleString()} results`;
  elements.itemPrev.disabled = state.itemPage <= 1;
  elements.itemNext.disabled = state.itemPage >= pages;
}

function partyInput(member, field, label, min, max, disabled = false) {
  return `<label><span>${label}</span><input type="number" min="${min}" max="${max}" step="1" value="${member[field]}" data-party-member="${member.key}" data-party-field="${field}" ${disabled ? "disabled" : ""} /></label>`;
}

function renderParty(openSkillEditor = null) {
  elements.partyGrid.innerHTML = getParty(state.save).map((member) => {
    const isJoker = member.key === "joker";
    const persona = member.persona;
    const personaLine = persona.id
      ? `${isJoker ? "Equipped" : "Persona"}: ${personaName(persona.id)}`
      : "No Persona recorded";
    return `
      <article class="party-card">
        <div class="party-card-heading"><h3>${escapeHtml(member.name)}</h3><small>${escapeHtml(personaLine)}</small></div>
        <div class="party-fields">
          ${partyInput(member, "hp", "HP", 0, 999)}
          ${partyInput(member, "sp", "SP", 0, 999)}
          ${partyInput(member, "level", "Level", 1, 99, !isJoker && !persona.id)}
          ${partyInput(member, "experience", "Experience", 0, 9999999, !isJoker && !persona.id)}
        </div>
        ${!isJoker && persona.id ? `
          <details class="persona-skill-editor" ${member.key === openSkillEditor ? "open" : ""}>
            <summary>Edit Persona skills</summary>
            <p>Choose a known skill, or clear the slot. Skills stay in order without gaps.</p>
            <div class="persona-skill-grid">
              ${persona.skillSlots.map((skillId, skillSlot) => `<label><span>Skill ${skillSlot + 1}</span><button class="skill-picker-button" type="button" data-party-skill-member="${member.key}" data-open-party-skill-picker="${skillSlot}">${escapeHtml(skillId ? skillName(skillId) : "Empty")}</button></label>`).join("")}
            </div>
          </details>` : ""}
      </article>`;
  }).join("");
}

function personaOptions(currentId) {
  const options = [...state.personas].sort((left, right) => left.name.localeCompare(right.name));
  const currentKnown = !currentId || state.personaById.has(currentId);
  return [
    '<option value="0">Empty slot</option>',
    ...(!currentKnown ? [`<option value="${currentId}" selected>Unknown Persona ${currentId}</option>`] : []),
    ...options.map((persona) => `<option value="${persona.id}" ${persona.id === currentId ? "selected" : ""}>${escapeHtml(persona.name)}${persona.dlc ? " [DLC]" : ""} - ${escapeHtml(persona.arcana)} Lv ${persona.level}</option>`),
  ].join("");
}

function renderPersonas(openSkillEditor = null) {
  elements.personaGrid.innerHTML = getPersonaStock(state.save).map((stock) => {
    const known = state.personaById.get(stock.id);
    const skillText = stock.skills.length
      ? stock.skills.map((id) => skillName(id)).join(" / ")
      : "No skills recorded";
    const disabled = stock.id ? "" : "disabled";
    return `
      <article class="persona-card">
        <div class="persona-title"><span>${stock.slot === 0 ? "Equipped" : `Slot ${stock.slot + 1}`}</span><small>${escapeHtml(known?.arcana || (stock.id ? "Unknown ID" : "Open"))}</small></div>
        <label><span>Persona</span><select data-persona-select="${stock.slot}">${personaOptions(stock.id)}</select></label>
        <div class="persona-meta"><strong>${escapeHtml(personaName(stock.id))}</strong><br />Skills: ${escapeHtml(skillText)}</div>
        <div class="persona-fields">
          <label><span>Level</span><input type="number" min="1" max="99" value="${stock.level || 1}" data-persona-slot="${stock.slot}" data-persona-field="level" ${disabled} /></label>
          <label><span>Experience</span><input type="number" min="0" max="9999999" value="${stock.experience}" data-persona-slot="${stock.slot}" data-persona-field="experience" ${disabled} /></label>
          <label class="persona-trait"><span>Trait</span><select data-persona-slot="${stock.slot}" data-persona-field="trait" ${disabled}>${stock.id ? traitOptions(stock.trait) : '<option value="0">No trait</option>'}</select></label>
        </div>
        <div class="persona-stats">
          ${PERSONA_STAT_NAMES.map((field, index) => `<label><span>${field.slice(0, 2)}</span><input type="number" min="1" max="99" value="${stock.stats[index] || 1}" aria-label="${field}" data-persona-slot="${stock.slot}" data-persona-field="${field}" ${disabled} /></label>`).join("")}
        </div>
        <details class="persona-skill-editor" ${stock.id ? "" : "hidden"} ${stock.slot === openSkillEditor ? "open" : ""}>
          <summary>Edit skills</summary>
          <p>Choose a known Persona skill, or clear the slot. Skills stay in order without gaps.</p>
          <div class="persona-skill-grid">
            ${stock.skillSlots.map((skillId, skillSlot) => `<label><span>Skill ${skillSlot + 1}</span><button class="skill-picker-button" type="button" data-persona-slot="${stock.slot}" data-open-skill-picker="${skillSlot}">${escapeHtml(skillId ? skillName(skillId) : "Empty")}</button></label>`).join("")}
          </div>
        </details>
        <div class="persona-actions"><button class="button button-quiet" data-remove-persona="${stock.slot}" ${!stock.id || stock.slot === 0 ? "disabled" : ""}>Clear slot</button></div>
      </article>`;
  }).join("");
}

function renderCompendium() {
  const entries = getCompendium(state.save, state.personas);
  const unlockedCount = entries.filter((entry) => entry.unlocked).length;
  const carriedIds = new Set(
    getPersonaStock(state.save).filter((stock) => stock.id).map((stock) => stock.id),
  );
  const search = elements.compendiumSearch.value.trim().toLowerCase();
  const filter = elements.compendiumFilter.value;
  const visible = entries
    .filter((entry) => {
      if (filter === "unlocked" && !entry.unlocked) return false;
      if (filter === "locked" && entry.unlocked) return false;
      if (!search) return true;
      return entry.name.toLowerCase().includes(search)
        || entry.arcana.toLowerCase().includes(search)
        || String(entry.id).includes(search);
    })
    .sort((left, right) => left.name.localeCompare(right.name));

  elements.compendiumSummary.textContent = `${unlockedCount} / ${entries.length} unlocked`;
  elements.unlockBaseCompendium.disabled = entries
    .filter((entry) => !entry.dlc)
    .every((entry) => entry.unlocked);
  elements.unlockAllCompendium.disabled = unlockedCount === entries.length;
  elements.compendiumGrid.innerHTML = visible.length ? visible.map((entry) => {
    const carried = carriedIds.has(entry.id);
    const stateLabel = entry.unlocked ? `Unlocked · Lv ${entry.registeredLevel}` : "Locked";
    return `
      <article class="compendium-card ${entry.unlocked ? "unlocked" : "locked"}">
        <div class="compendium-card-heading">
          <div><strong>${escapeHtml(entry.name)}</strong><small>${escapeHtml(entry.arcana)} · Base Lv ${entry.level} · ID ${entry.id}</small></div>
          ${entry.dlc ? '<span class="persona-badge">DLC</span>' : entry.treasure ? '<span class="persona-badge treasure">Treasure</span>' : ""}
        </div>
        <div class="compendium-card-footer">
          <span class="compendium-state">${stateLabel}${carried ? " · Carried" : ""}</span>
          <button class="button ${entry.unlocked ? "button-quiet" : "button-secondary"}" type="button" data-compendium-id="${entry.id}" aria-pressed="${entry.unlocked}" ${carried && entry.unlocked ? 'disabled title="Carried Personas must stay unlocked"' : ""}>${entry.unlocked ? "Lock" : "Unlock"}</button>
        </div>
      </article>`;
  }).join("") : '<div class="empty-state compendium-empty">No Personas match these filters.</div>';
}

function unlockCompendiumBulk(includeDlc) {
  const targets = getCompendium(state.save, state.personas).filter((entry) => (
    !entry.unlocked && (includeDlc || !entry.dlc)
  ));
  if (!targets.length) {
    showToast(includeDlc ? "Every known Persona is already unlocked." : "Every non-DLC Persona is already unlocked.");
    return;
  }
  const dlcCount = targets.filter((entry) => entry.dlc).length;
  if (
    dlcCount
    && !window.confirm(`This will register ${dlcCount} DLC Personas. Only continue if you own the required Persona DLC; otherwise the edited save may not load. Continue?`)
  ) return;

  editSafely(() => {
    const unlocked = unlockCompendiumPersonas(state.save, targets);
    for (const persona of unlocked) {
      markChange(`compendium:${persona.id}`, `${persona.name} Compendium registration`, "Locked", "Unlocked", false);
    }
    showToast(`Unlocked ${unlocked.length} ${includeDlc ? "Compendium Personas, including DLC" : "non-DLC Compendium Personas"}.`);
  }, () => {
    renderCompendium();
    renderChanges();
  });
}

function socialStatReference(stat) {
  let currentRank = 1;
  stat.levels.forEach(([minimum], index) => {
    if (stat.value >= minimum) currentRank = index + 1;
  });
  const current = stat.levels[currentRank - 1];
  const next = stat.levels[currentRank];
  const progress = next
    ? `${next[0] - stat.value} points to Lv ${currentRank + 1} ${next[1]}`
    : "Maximum level reached";
  const thresholds = stat.levels
    .map(([minimum, name], index) => `Lv ${index + 1} ${name}: ${minimum}`)
    .join(" · ");
  return { currentRank, currentName: current[1], progress, thresholds };
}

function renderConfidants() {
  elements.socialStats.innerHTML = getSocialStats(state.save).map((stat) => {
    const reference = socialStatReference(stat);
    return `
      <div class="field social-stat-field">
        <label><span>${escapeHtml(stat.label)} points</span><input type="number" min="0" max="${SOCIAL_STAT_MAX}" step="1" value="${stat.value}" data-social-stat="${stat.key}" /></label>
        <strong>Lv ${reference.currentRank}: ${escapeHtml(reference.currentName)}</strong>
        <small>${escapeHtml(reference.progress)}</small>
        <small class="threshold-reference">${escapeHtml(reference.thresholds)}</small>
      </div>`;
  }).join("");
  const confidants = getConfidants(state.save);
  const met = confidants.filter((confidant) => confidant.met).length;
  elements.confidantSummary.textContent = `${met} / ${confidants.length} met`;
  elements.confidantList.innerHTML = confidants.map((confidant) => `
    <div class="social-link ${confidant.met ? "" : "unmet"}"><span><strong>${escapeHtml(confidant.name)}</strong><small>${escapeHtml(confidant.arcana)}${confidant.met ? "" : " · Not met yet"}</small></span><input type="number" min="1" max="10" step="1" value="${confidant.met ? confidant.rank : ""}" placeholder="—" ${confidant.met ? "" : "disabled"} aria-label="${escapeHtml(confidant.name)} rank" data-confidant="${confidant.index}" /></div>
  `).join("");
}

function renderSkillChoices() {
  const context = getSkillPickerContext();
  if (!context) return;
  const query = elements.skillSearch.value.trim().toLowerCase();
  const matches = state.skills.filter((skill) => (
    !query
    || skill.name.toLowerCase().includes(query)
    || String(skill.id).includes(query)
  ));
  const visible = matches.slice(0, 100);
  const { currentId } = context;
  elements.skillResultCount.textContent = matches.length > visible.length
    ? `Showing the first ${visible.length} of ${matches.length} matches`
    : `${matches.length} ${matches.length === 1 ? "match" : "matches"}`;
  elements.skillChoices.innerHTML = [
    `<button class="skill-choice ${currentId === 0 ? "selected" : ""}" type="button" role="option" aria-selected="${currentId === 0}" data-skill-choice="0"><strong>Empty</strong><small>Remove this skill</small></button>`,
    ...visible.map((skill) => `<button class="skill-choice ${currentId === skill.id ? "selected" : ""}" type="button" role="option" aria-selected="${currentId === skill.id}" data-skill-choice="${skill.id}"><strong>${escapeHtml(skill.name)}</strong><small>ID ${skill.id}</small></button>`),
  ].join("");
}

function getSkillPickerContext() {
  if (!state.skillPicker) return null;
  const { owner, skillSlot } = state.skillPicker;
  if (owner === "party") {
    const member = getParty(state.save).find((entry) => entry.key === state.skillPicker.memberKey);
    if (!member?.persona.id) return null;
    return { currentId: member.persona.skillSlots[skillSlot], member };
  }
  const stock = getPersonaStock(state.save)[state.skillPicker.personaSlot];
  if (!stock?.id) return null;
  return { currentId: stock.skillSlots[skillSlot], stock };
}

function openSkillPicker(picker, title) {
  state.skillPicker = picker;
  elements.skillDialogTitle.textContent = title;
  elements.skillSearch.value = "";
  renderSkillChoices();
  elements.skillDialog.showModal();
  elements.skillSearch.focus();
}

function renderAll() {
  renderOverview();
  renderInventory();
  renderParty();
  renderPersonas();
  renderCompendium();
  renderConfidants();
  renderChanges();
}

function editSafely(mutation, rerender) {
  try {
    mutation();
    rerender?.();
  } catch (error) {
    showToast(error.message || String(error), true);
    rerender?.();
  }
}

function bytesEqual(left, right) {
  if (!left || !right) return left === right;
  return left.length === right.length && left.every((byte, index) => byte === right[index]);
}

// Re-reads a packed save and compares it with the edited state, so a file is
// only offered for download when it decodes to exactly what was edited.
async function packAndVerify(save) {
  const encoded = await save.toBytes();
  const decoded = await P5RSave.fromBytes(encoded);
  if (!bytesEqual(decoded.data, save.data) || !bytesEqual(decoded.header, save.header)) {
    throw new Error("Final encryption and parse validation failed; nothing was downloaded.");
  }
  return encoded;
}

async function loadFile(file) {
  if (!file) return;
  setLoadStatus("Reading and validating save...");
  try {
    if (file.size > MAX_FILE_SIZE) throw new Error("The selected file exceeds the 10 MiB limit.");
    const raw = new Uint8Array(await file.arrayBuffer());
    if (!P5RSave.isSaveFile(raw)) {
      throw new Error("Unrecognized file. Select a Persona 5 Royal DATA.DAT save: a Steam save from a DATAnn folder, or a decrypted PS4 save.");
    }
    const save = await P5RSave.fromBytes(raw);
    await packAndVerify(save);
    state.originalRaw = raw.slice();
    state.save = save;
    state.fileName = file.name || "DATA.DAT";
    state.changes.clear();
    state.itemPage = 1;
    elements.loadedFileName.textContent = state.fileName;
    elements.loadedFileMeta.textContent = `${describeFormat(save)} - ${describeVersion(save)}`;
    elements.landing.hidden = true;
    elements.editor.hidden = false;
    renderAll();
    setLoadStatus("");
    showToast(`Loaded and validated ${state.fileName}.`);
    window.scrollTo({ top: 0, behavior: "smooth" });
  } catch (error) {
    setLoadStatus(error.message || String(error), true);
    showToast(error.message || String(error), true);
    elements.saveInput.value = "";
  }
}

async function downloadEditedSave() {
  elements.downloadSave.disabled = true;
  try {
    if (!state.save || !state.changes.size) throw new Error("There are no changes to export.");
    const encoded = await packAndVerify(state.save);
    const extensionIndex = state.fileName.lastIndexOf(".");
    const stem = extensionIndex > 0 ? state.fileName.slice(0, extensionIndex) : state.fileName;
    const extension = extensionIndex > 0 ? state.fileName.slice(extensionIndex) : ".DAT";
    const outputName = `${stem}_edited${extension}`;
    const url = URL.createObjectURL(new Blob([encoded], { type: "application/octet-stream" }));
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = outputName;
    document.body.append(anchor);
    anchor.click();
    anchor.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    showToast(`Validated and downloaded ${outputName}.`);
    elements.downloadedFileName.textContent = outputName;
    elements.consoleDownloadedFileName.textContent = outputName;
    const isConsole = state.save.format === "console";
    elements.downloadDialog.querySelector("[data-download-steps=steam]").hidden = isConsole;
    elements.downloadDialog.querySelector("[data-download-steps=console]").hidden = !isConsole;
    if (typeof elements.downloadDialog.showModal === "function") elements.downloadDialog.showModal();
  } catch (error) {
    showToast(error.message || String(error), true);
  } finally {
    renderChanges();
  }
}

async function resetChanges() {
  if (!state.changes.size || !window.confirm("Discard every staged edit and restore the loaded file?")) return;
  state.save = await P5RSave.fromBytes(state.originalRaw);
  state.changes.clear();
  state.itemPage = 1;
  renderAll();
  showToast("All staged edits were discarded.");
}

function handleChange(target) {
  if (target.matches("[data-item-id]")) {
    const id = Number(target.dataset.itemId);
    editSafely(() => {
      const before = getItemQuantity(state.save, id);
      const after = target.matches("[data-item-toggle]")
        ? Number(target.checked)
        : parseInteger(target.value, "Quantity");
      setItemQuantity(state.save, id, after);
      markChange(`item:${id}`, `${itemName(id)} quantity`, before, after);
    }, renderInventory);
  } else if (target.matches("[data-playtime-part]")) {
    editSafely(() => {
      const before = getPlayTime(state.save);
      const readPart = (part, label) => parseInteger(
        elements.coreFields.querySelector(`[data-playtime-part="${part}"]`).value,
        label,
      );
      const hours = readPart("hours", "Play time hours");
      const minutes = readPart("minutes", "Play time minutes");
      const seconds = readPart("seconds", "Play time seconds");
      if (hours < 0 || minutes < 0 || seconds < 0 || hours > 999 || minutes > 59 || seconds > 59) {
        throw new Error("Play time must use 0-999 hours and 0-59 minutes or seconds.");
      }
      const after = (hours * 3600) + (minutes * 60) + seconds;
      if (after > MAX_PLAY_TIME_SECONDS) throw new Error("Play time cannot exceed 999h 59m.");
      setPlayTime(state.save, after);
      markChange("core:playTime", "Play time", formatDuration(before), formatDuration(after));
    }, renderOverview);
  } else if (target.matches("[data-core]")) {
    editSafely(() => {
      const before = getMoney(state.save);
      const after = parseInteger(target.value, "Money");
      setMoney(state.save, after);
      markChange("core:money", "Money", before, after);
    }, renderOverview);
  } else if (target.matches("[data-party-member]")) {
    const memberKey = target.dataset.partyMember;
    const field = target.dataset.partyField;
    editSafely(() => {
      const member = getParty(state.save).find((entry) => entry.key === memberKey);
      const before = member[field];
      const after = parseInteger(target.value, `${member.name} ${PARTY_FIELD_LABELS[field]}`);
      setPartyValue(state.save, memberKey, field, after);
      markChange(`party:${memberKey}:${field}`, `${member.name} ${PARTY_FIELD_LABELS[field]}`, before, after);
    }, () => {
      renderParty();
      if (memberKey === "joker" && field === "level") renderOverview();
    });
  } else if (target.matches("[data-persona-select]")) {
    const slot = Number(target.dataset.personaSelect);
    const id = Number(target.value);
    const stock = getPersonaStock(state.save)[slot];
    if (stock.id === id) return;
    if (id === 0 && slot === 0) {
      showToast("Slot 1 cannot be empty; Joker needs an equipped Persona.", true);
      renderPersonas();
      return;
    }
    const persona = state.personaById.get(id);
    if (persona?.dlc && !window.confirm(`${persona.name} is DLC content. Only continue if you own it; otherwise the edited save may not load. Continue?`)) {
      renderPersonas();
      return;
    }
    const action = id ? `replace slot ${slot + 1} with ${personaName(id)}` : `clear slot ${slot + 1}`;
    if (stock.id && !window.confirm(`This will ${action}. Existing skills and stats in that slot will be lost. Continue?`)) {
      renderPersonas();
      return;
    }
    editSafely(() => {
      const before = personaName(stock.id);
      const wasUnlocked = id ? isCompendiumUnlocked(state.save, id) : true;
      if (id) replacePersona(state.save, slot, persona);
      else clearPersona(state.save, slot);
      markChange(`persona:${slot}`, `Persona stock slot ${slot + 1}`, before, personaName(id));
      if (id && !wasUnlocked) {
        markChange(`compendium:${id}`, `${personaName(id)} Compendium registration`, "Locked", "Unlocked");
      }
    }, () => {
      renderPersonas(slot);
      renderCompendium();
    });
  } else if (target.matches("[data-persona-field]")) {
    const slot = Number(target.dataset.personaSlot);
    const field = target.dataset.personaField;
    editSafely(() => {
      const beforeStock = getPersonaStock(state.save)[slot];
      if (field === "trait") {
        const after = Number(target.value);
        if (!state.traitNames.has(after)) throw new Error("Choose a trait from the list.");
        setPersonaValue(state.save, slot, field, after);
        markChange(`persona:${slot}:${field}`, `Slot ${slot + 1} trait`, traitName(beforeStock.trait), traitName(after));
        return;
      }
      const before = field === "level" ? beforeStock.level
        : field === "experience" ? beforeStock.experience
          : beforeStock.stats[PERSONA_STAT_NAMES.indexOf(field)];
      const after = parseInteger(target.value, `Persona ${field}`);
      setPersonaValue(state.save, slot, field, after);
      markChange(`persona:${slot}:${field}`, `Slot ${slot + 1} ${field}`, before, after);
    }, renderPersonas);
  } else if (target.matches("[data-social-stat]")) {
    const key = target.dataset.socialStat;
    editSafely(() => {
      const entry = getSocialStats(state.save).find((stat) => stat.key === key);
      const after = parseInteger(target.value, entry.label);
      setSocialStat(state.save, key, after);
      markChange(`social-stat:${key}`, `${entry.label} points`, entry.value, after);
    }, renderConfidants);
  } else if (target.matches("[data-confidant]")) {
    const index = Number(target.dataset.confidant);
    editSafely(() => {
      const entry = getConfidants(state.save)[index];
      const after = parseInteger(target.value, `${entry.name} rank`);
      setConfidantRank(state.save, index, after);
      markChange(`confidant:${index}`, `${entry.name} rank`, entry.rank, after);
    }, renderConfidants);
  }
}

function handleClick(event) {
  const skillButton = event.target.closest("[data-open-skill-picker]");
  if (skillButton) {
    const personaSlot = Number(skillButton.dataset.personaSlot);
    const skillSlot = Number(skillButton.dataset.openSkillPicker);
    const stock = getPersonaStock(state.save)[personaSlot];
    if (stock?.id) {
      openSkillPicker(
        { owner: "joker", personaSlot, skillSlot },
        `${personaName(stock.id)} - skill ${skillSlot + 1}`,
      );
    }
    return;
  }
  const partySkillButton = event.target.closest("[data-open-party-skill-picker]");
  if (partySkillButton) {
    const memberKey = partySkillButton.dataset.partySkillMember;
    const skillSlot = Number(partySkillButton.dataset.openPartySkillPicker);
    const member = getParty(state.save).find((entry) => entry.key === memberKey);
    if (member?.persona.id) {
      openSkillPicker({ owner: "party", memberKey, skillSlot }, `${member.name}'s Persona - skill ${skillSlot + 1}`);
    }
    return;
  }
  const compendiumButton = event.target.closest("[data-compendium-id]");
  if (compendiumButton) {
    const personaId = Number(compendiumButton.dataset.compendiumId);
    const persona = state.personaById.get(personaId);
    if (!persona) return;
    const before = isCompendiumUnlocked(state.save, personaId);
    const carried = getPersonaStock(state.save).some((stock) => stock.id === personaId);
    if (before && carried) {
      showToast("A carried Persona must stay unlocked in the Compendium.", true);
      return;
    }
    if (!before && persona.dlc && !window.confirm(`${persona.name} is DLC content. Only continue if you own it; otherwise the edited save may not load. Continue?`)) return;
    editSafely(() => {
      setCompendiumUnlocked(state.save, persona, !before);
      markChange(
        `compendium:${personaId}`,
        `${persona.name} Compendium registration`,
        before ? "Unlocked" : "Locked",
        before ? "Locked" : "Unlocked",
      );
    }, renderCompendium);
    return;
  }
  const button = event.target.closest("[data-remove-persona]");
  if (!button) return;
  const slot = Number(button.dataset.removePersona);
  const stock = getPersonaStock(state.save)[slot];
  if (!stock.id || slot === 0 || !window.confirm(`Clear ${personaName(stock.id)} from slot ${slot + 1}?`)) return;
  editSafely(() => {
    clearPersona(state.save, slot);
    markChange(`persona:${slot}`, `Persona stock slot ${slot + 1}`, personaName(stock.id), "Empty");
  }, renderPersonas);
}

function chooseSkill(event) {
  const choice = event.target.closest("[data-skill-choice]");
  if (!choice || !state.skillPicker) return;
  const picker = state.skillPicker;
  const context = getSkillPickerContext();
  if (!context) return;
  const { skillSlot } = picker;
  const beforeId = context.currentId;
  const afterId = Number(choice.dataset.skillChoice);
  try {
    if (afterId !== 0 && !state.skillNames.has(afterId)) {
      throw new Error("Choose a skill from the known-skill list.");
    }
    if (picker.owner === "party") {
      setPartyPersonaSkill(state.save, picker.memberKey, skillSlot, afterId);
      markChange(
        `party:${picker.memberKey}:persona-skill:${skillSlot}`,
        `${context.member.name} Persona skill ${skillSlot + 1}`,
        skillLabel(beforeId),
        skillLabel(afterId),
      );
    } else {
      setPersonaSkill(state.save, picker.personaSlot, skillSlot, afterId);
      markChange(
        `persona:${picker.personaSlot}:skill:${skillSlot}`,
        `Slot ${picker.personaSlot + 1} skill ${skillSlot + 1}`,
        skillLabel(beforeId),
        skillLabel(afterId),
      );
    }
    elements.skillDialog.close();
    if (picker.owner === "party") renderParty(picker.memberKey);
    else renderPersonas(picker.personaSlot);
  } catch (error) {
    showToast(error.message || String(error), true);
  }
}

function bindEvents() {
  document.querySelectorAll(".nav-item").forEach((button) => button.addEventListener("click", () => {
    document.querySelectorAll(".nav-item").forEach((item) => item.classList.toggle("active", item === button));
    document.querySelectorAll(".tab-panel").forEach((panel) => panel.classList.toggle("active", panel.dataset.panel === button.dataset.tab));
  }));
  elements.editor.addEventListener("change", (event) => handleChange(event.target));
  elements.editor.addEventListener("click", handleClick);

  for (const input of [elements.itemSearch, elements.itemCategory, elements.ownedOnly, elements.showUnused]) {
    input.addEventListener(input === elements.itemSearch ? "input" : "change", () => {
      state.itemPage = 1;
      renderInventory();
    });
  }
  elements.openBulk.addEventListener("click", openBulkDialog);
  elements.cancelBulk.addEventListener("click", () => elements.bulkDialog.close());
  elements.bulkDialog.addEventListener("input", renderBulkSummary);
  elements.bulkDialog.querySelector("form").addEventListener("submit", applyBulkItems);
  elements.itemPrev.addEventListener("click", () => { state.itemPage -= 1; renderInventory(); });
  elements.itemNext.addEventListener("click", () => { state.itemPage += 1; renderInventory(); });
  elements.compendiumSearch.addEventListener("input", renderCompendium);
  elements.compendiumFilter.addEventListener("change", renderCompendium);
  elements.unlockBaseCompendium.addEventListener("click", () => unlockCompendiumBulk(false));
  elements.unlockAllCompendium.addEventListener("click", () => unlockCompendiumBulk(true));
  elements.resetChanges.addEventListener("click", resetChanges);
  elements.downloadSave.addEventListener("click", downloadEditedSave);
  elements.skillSearch.addEventListener("input", renderSkillChoices);
  elements.closeSkillDialog.addEventListener("click", () => elements.skillDialog.close());
  elements.skillDialog.addEventListener("close", () => { state.skillPicker = null; });
  elements.skillChoices.addEventListener("click", chooseSkill);

  elements.saveInput.addEventListener("change", () => loadFile(elements.saveInput.files[0]));
  for (const eventName of ["dragenter", "dragover"]) {
    elements.dropZone.addEventListener(eventName, (event) => {
      event.preventDefault();
      elements.dropZone.classList.add("dragging");
    });
  }
  for (const eventName of ["dragleave", "drop"]) {
    elements.dropZone.addEventListener(eventName, (event) => {
      event.preventDefault();
      elements.dropZone.classList.remove("dragging");
    });
  }
  elements.dropZone.addEventListener("drop", (event) => loadFile(event.dataTransfer.files[0]));
}

async function initialize() {
  try {
    const responses = await Promise.all(
      ["items", "personas", "skills"].map((name) => fetch(`./data/${name}.json`)),
    );
    if (responses.some((response) => !response.ok)) {
      throw new Error("Editor reference data could not be loaded.");
    }
    const [items, personas, skills] = await Promise.all(responses.map((response) => response.json()));
    state.items = items;
    state.personas = personas;
    state.personaById = new Map(personas.map((persona) => [persona.id, persona]));
    state.traitNames = new Map(personas.filter((persona) => persona.trait?.id).map((persona) => [persona.trait.id, persona.trait.name]));
    state.traits = [...state.traitNames].map(([id, name]) => ({ id, name }))
      .sort((a, b) => a.name.localeCompare(b.name));
    state.skills = [...skills].sort((left, right) => left.name.localeCompare(right.name));
    state.skillNames = new Map(skills.map((skill) => [skill.id, skill.name]));
    Object.entries(ITEM_CATEGORIES).forEach(([id, category]) => {
      const option = document.createElement("option");
      option.value = id;
      option.textContent = category.name;
      elements.itemCategory.append(option);
    });
    bindEvents();
    if (typeof elements.safetyDialog.showModal === "function") elements.safetyDialog.showModal();
  } catch (error) {
    setLoadStatus(`${error.message} Serve this project over HTTP instead of opening index.html directly.`, true);
  }
}

initialize();
