import { appendPrefixToKeyword, isValidURL, sortGroups, sortShortcuts } from "./helpers.js";
import { createBackup, getMergeConflicts, mergeBackup, parseBackup } from "./backup.js";
import { loadRememberedFile, saveRememberedFile, forgetRememberedFile } from "./remembered-file.js";

const element = id => document.getElementById(id);
let groups = [];
let shortcuts = [];
let editingIndex = null;
let saving = false;
let importReview = null;
let rememberedFile = null;
let backupBusy = false;

function showError(message, error) {
  console.error(message, error);
  alert(`${message} ${error.message || error}`);
}

async function save(values) {
  if (saving) {
    alert("Another change is being saved. Please try again.");
    return false;
  }
  saving = true;
  try {
    await chrome.storage.sync.set(values);
    return true;
  } catch (error) {
    showError("Could not save your changes.", error);
    return false;
  } finally {
    saving = false;
  }
}

function actionButton(label, image, action) {
  const button = document.createElement("button");
  button.type = "button";
  button.className = "icon-action";
  button.title = label;
  button.setAttribute("aria-label", label);
  const icon = document.createElement("img");
  icon.src = image;
  icon.width = 16;
  icon.alt = "";
  button.append(icon);
  button.addEventListener("click", action);
  return button;
}

function cell(row, text) {
  const td = document.createElement("td");
  td.textContent = text;
  row.append(td);
  return td;
}

function resetForm() {
  editingIndex = null;
  element("createShortcutForm").reset();
  element("groupList").value = "Default";
  element("addShortcut").textContent = "Add";
  element("cancelEdit").classList.add("hidden");
}

function render() {
  const selection = element("groupList").value || "Default";
  element("groupList").replaceChildren();
  for (const group of groups) {
    const option = document.createElement("option");
    option.value = group.name;
    option.textContent = group.name;
    element("groupList").append(option);
  }
  element("groupList").value = groups.some(group => group.name === selection) ? selection : "Default";

  element("keywords-info").replaceChildren();
  element("shortcutCount").textContent = `${shortcuts.length} shortcut${shortcuts.length === 1 ? "" : "s"}`;
  element("emptyShortcuts").classList.toggle("hidden", shortcuts.length !== 0);
  shortcuts.forEach((shortcut, index) => {
    const row = document.createElement("tr");
    cell(row, groups.some(group => group.name === shortcut.group) ? shortcut.group : "Default");
    cell(row, shortcut.keyname || "");
    cell(row, shortcut.keyword);
    cell(row, shortcut.url);
    const actions = cell(row, "");
    actions.className = "last";
    actions.align = "right";
    actions.append(
      actionButton("Edit shortcut", "../../assets/icons/edit.svg", () => editShortcut(index)),
      actionButton("Delete shortcut", "../../assets/icons/trashcan.svg", () => deleteShortcut(index)),
      actionButton("Open shortcut in a new tab", "../../assets/extension-icons/icon16.png", () => openShortcut(shortcut.url))
    );
    element("keywords-info").append(row);
  });

  element("groups-info").replaceChildren();
  groups.forEach((group, index) => {
    const row = document.createElement("tr");
    cell(row, group.name);
    cell(row, group.prefix || "---");
    const actions = cell(row, "");
    actions.append(actionButton("Delete group", "../../assets/icons/trashcan.svg", () => deleteGroup(index)));
    element("groups-info").append(row);
  });
}

function editShortcut(index) {
  const shortcut = shortcuts[index];
  const group = groups.find(item => item.name === shortcut.group);
  const prefix = group?.prefix || "";
  editingIndex = index;
  element("groupList").value = group ? group.name : "Default";
  element("keyname").value = shortcut.keyname || "";
  element("keyword").value = prefix && shortcut.keyword.startsWith(prefix)
    ? shortcut.keyword.slice(prefix.length)
    : shortcut.keyword;
  element("url").value = shortcut.url;
  element("addShortcut").textContent = "Update";
  element("cancelEdit").classList.remove("hidden");
  window.scrollTo(0, 0);
}

async function deleteShortcut(index) {
  const updated = shortcuts.filter((_, current) => current !== index);
  if (await save({ shortcuts: updated })) {
    shortcuts = updated;
    resetForm();
    render();
  }
}

async function openShortcut(url) {
  try {
    await chrome.tabs.create({ url });
  } catch (error) {
    showError("Could not open this shortcut.", error);
  }
}

async function deleteGroup(index) {
  const group = groups[index];
  if (group.name === "Default") {
    alert("Default group cannot be deleted.");
    return;
  }
  if (!confirm(`Delete group (${group.name}) and its shortcuts?`)) return;

  const updatedGroups = groups.filter((_, current) => current !== index);
  const updatedShortcuts = shortcuts.filter(shortcut => shortcut.group !== group.name);
  if (await save({ groups: updatedGroups, shortcuts: updatedShortcuts })) {
    groups = updatedGroups;
    shortcuts = updatedShortcuts;
    resetForm();
    render();
  }
}

element("createShortcutForm").addEventListener("submit", async event => {
  event.preventDefault();
  const group = element("groupList").value;
  const keyname = element("keyname").value.trim();
  const rootword = element("keyword").value.trim();
  const url = element("url").value.trim();
  if (!group || !keyname || !rootword) {
    alert("Please enter a group, shortcut name, and keyword.");
    return;
  }
  if (!isValidURL(url)) {
    alert("Please enter a valid http, https, file, chrome, or chrome-extension URL.");
    return;
  }
  const keyword = appendPrefixToKeyword(groups, group, rootword);
  if (shortcuts.some((item, index) => index !== editingIndex && item.keyword.toLowerCase() === keyword.toLowerCase())) {
    alert("A shortcut with this keyword already exists.");
    return;
  }
  const updated = shortcuts.slice();
  const shortcut = { keyname, keyword, url, group };
  if (editingIndex === null) updated.push(shortcut);
  else updated[editingIndex] = shortcut;
  sortShortcuts(updated);
  if (await save({ shortcuts: updated })) {
    shortcuts = updated;
    resetForm();
    render();
  }
});

element("createGroupForm").addEventListener("submit", async event => {
  event.preventDefault();
  const name = element("groupName").value.trim();
  const prefix = element("prefix").value.trim();
  if (!name) {
    alert("Please enter a group name.");
    return;
  }
  if (groups.some(group => group.name.toLowerCase() === name.toLowerCase())) {
    alert(`Group "${name}" already exists.`);
    return;
  }
  const updated = sortGroups([...groups, { name, prefix }]);
  if (await save({ groups: updated })) {
    groups = updated;
    element("createGroupForm").reset();
    render();
  }
});

element("cancelEdit").addEventListener("click", resetForm);
const tabs = [element("shortcutsTab"), element("backupTab")];
function selectTab(selected, focus = false) {
  for (const tab of tabs) {
    const active = tab === selected;
    tab.setAttribute("aria-selected", String(active));
    tab.tabIndex = active ? 0 : -1;
    element(tab.getAttribute("aria-controls")).hidden = !active;
  }
  if (focus) selected.focus();
}
for (const tab of tabs) {
  tab.addEventListener("click", () => selectTab(tab));
  tab.addEventListener("keydown", event => {
    let target;
    if (event.key === "ArrowRight" || event.key === "ArrowLeft") target = tabs[1 - tabs.indexOf(tab)];
    else if (event.key === "Home") target = tabs[0];
    else if (event.key === "End") target = tabs[tabs.length - 1];
    if (target) {
      event.preventDefault();
      selectTab(target, true);
    }
  });
}

function closeGroups() {
  element("createGroupForm").reset();
  element("modal-create-group").classList.remove("is-active");
  element("manageGroups").focus();
}
element("manageGroups").addEventListener("click", () => {
  element("modal-create-group").classList.add("is-active");
  element("groupName").focus();
});
element("closeGroups").addEventListener("click", closeGroups);
element("modal-create-group").addEventListener("keydown", event => {
  if (event.key === "Escape") {
    closeGroups();
  } else if (event.key === "Tab") {
    const controls = [...element("modal-create-group").querySelectorAll("input, button:not([disabled])")];
    const first = controls[0];
    const last = controls[controls.length - 1];
    if (event.shiftKey && document.activeElement === first) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault();
      first.focus();
    }
  }
});

function clearImportReview() {
  importReview = null;
  element("importReview").classList.add("hidden");
  element("importConflicts").replaceChildren();
}

function backupAction(action) {
  return async event => {
    if (event.type === "submit") event.preventDefault();
    if (backupBusy) return;
    backupBusy = true;
    try {
      await action(event);
    } finally {
      backupBusy = false;
    }
  };
}

element("importMode").addEventListener("change", clearImportReview);
element("backupFile").addEventListener("change", clearImportReview);

function renderRememberedFile() {
  const name = rememberedFile?.handle.name;
  element("rememberedStatus").textContent = name
    ? `Remembered on this computer: ${name}${rememberedFile.baseText === null ? " (review before saving)" : ""}`
    : "No backup file remembered on this computer.";
  element("reviewRemembered").disabled = !name;
  element("saveRemembered").disabled = !name;
  element("forgetRemembered").disabled = !name;
}

async function setRememberedFile(value) {
  await saveRememberedFile(value);
  rememberedFile = value;
  renderRememberedFile();
}

async function ensureFilePermission(handle, mode) {
  const options = { mode };
  if (await handle.queryPermission(options) === "granted") return;
  if (await handle.requestPermission(options) !== "granted") {
    throw new Error("Permission to access the remembered file was not granted.");
  }
}

async function readBackupFile(file) {
  if (file.size > 1024 * 1024) throw new Error("The backup file exceeds 1 MB.");
  const text = await file.text();
  return { text, data: parseBackup(text, chrome.runtime.id) };
}

async function readConfiguration() {
  const result = await chrome.storage.sync.get(["shortcuts", "groups"]);
  if (!Array.isArray(result.groups) || !Array.isArray(result.shortcuts)) {
    throw new Error("The saved configuration is missing groups or shortcuts.");
  }
  return result;
}

async function writeBackup(handle, text) {
  const writable = await handle.createWritable();
  await writable.write(text);
  await writable.close();
}

element("chooseRemembered").addEventListener("click", backupAction(async () => {
  try {
    const [handle] = await window.showOpenFilePicker({
      types: [{ description: "JSON backup", accept: { "application/json": [".json"] } }],
      multiple: false
    });
    await readBackupFile(await handle.getFile());
    const same = rememberedFile && await rememberedFile.handle.isSameEntry(handle);
    await setRememberedFile({ handle, baseText: same ? rememberedFile.baseText : null });
    clearImportReview();
  } catch (error) {
    if (error.name !== "AbortError") showError("Could not remember the backup file.", error);
  }
}));

element("forgetRemembered").addEventListener("click", backupAction(async () => {
  try {
    await forgetRememberedFile();
    rememberedFile = null;
    renderRememberedFile();
    clearImportReview();
  } catch (error) {
    showError("Could not forget the backup file.", error);
  }
}));

element("exportBackup").addEventListener("click", backupAction(async () => {
  let handle;
  let text;
  try {
    handle = await window.showSaveFilePicker({
      suggestedName: "omni-go-backup.json",
      types: [{ description: "JSON backup", accept: { "application/json": [".json"] } }]
    });
    const result = await readConfiguration();
    const backup = createBackup(result.groups, result.shortcuts, chrome.runtime.id);
    text = JSON.stringify(backup, null, 2);
    await writeBackup(handle, text);
  } catch (error) {
    if (error.name !== "AbortError") showError("Could not export the backup.", error);
    return;
  }
  if (element("rememberExport").checked) {
    try {
      await setRememberedFile({ handle, baseText: text });
      clearImportReview();
    } catch (error) {
      showError("Backup exported, but the file could not be remembered.", error);
    }
  }
}));

element("saveRemembered").addEventListener("click", backupAction(async () => {
  if (!rememberedFile) return;
  try {
    const { handle, baseText } = rememberedFile;
    await ensureFilePermission(handle, "readwrite");
    if (baseText === null) throw new Error("Review and apply the remembered file before saving to it.");
    const onDisk = await readBackupFile(await handle.getFile());
    if (onDisk.text !== baseText) {
      throw new Error("The remembered file changed. Review and apply it before saving to avoid overwriting changes.");
    }
    const result = await readConfiguration();
    const text = JSON.stringify(createBackup(result.groups, result.shortcuts, chrome.runtime.id), null, 2);
    await setRememberedFile({ handle, baseText: null });
    await writeBackup(handle, text);
    try {
      await setRememberedFile({ handle, baseText: text });
    } catch (error) {
      showError("Backup saved, but its review history could not be stored. Review it again before saving.", error);
      return;
    }
    clearImportReview();
    alert("Backup saved to the remembered file.");
  } catch (error) {
    if (error.name !== "AbortError") showError("Could not save the remembered backup.", error);
  }
}));

async function reviewBackup(file, source) {
  clearImportReview();
  const { text, data: imported } = await readBackupFile(file);
  const mode = element("importMode").value;
  const current = await readConfiguration();
  if (mode !== element("importMode").value || (!source && element("backupFile").files[0] !== file)) {
    throw new Error("The selected file or import mode changed. Review it again.");
  }
  const baseline = source && rememberedFile.baseText !== null
    ? parseBackup(rememberedFile.baseText, chrome.runtime.id)
    : null;
  const conflicts = mode === "merge" ? getMergeConflicts(current, imported, baseline) : [];
  importReview = { imported, mode, current, conflicts, baseline, source, text };
  element("importSummary").textContent = mode === "replace"
    ? `Replace the current configuration with ${imported.shortcuts.length} shortcuts and ${imported.groups.length} groups.`
    : `Merge ${imported.shortcuts.length} shortcuts and ${imported.groups.length} groups. ${conflicts.length} conflict(s) need review.${source && !baseline ? " No previous backup history is available; deletions cannot yet be identified." : ""}`;
  for (const conflict of conflicts) {
    const section = document.createElement("div");
    section.className = "backup-conflict";
    const heading = document.createElement("strong");
    const item = conflict.current || conflict.imported;
    heading.textContent = `${conflict.type === "group" ? "Group" : "Shortcut"}: ${item.name || item.keyword}`;
    section.append(heading);
    for (const [label, value] of [["Current", conflict.current], ["Imported", conflict.imported]]) {
      const detail = document.createElement("p");
      detail.textContent = value === null
        ? `${label}: (deleted)`
        : conflict.type === "group"
        ? `${label}: prefix ${value.prefix || "(none)"}`
        : `${label}: ${value.keyname || "(no name)"} | ${value.keyword} | ${value.group} | ${value.url}`;
      section.append(detail);
    }
    const select = document.createElement("select");
    select.setAttribute("aria-label", `Choice for ${conflict.type} ${conflict.key}`);
    for (const [value, label] of [
      ["current", conflict.current ? "Keep current" : "Keep current deletion"],
      ["imported", conflict.imported ? "Use imported" : "Delete current"]
    ]) {
      const option = document.createElement("option");
      option.value = value;
      option.textContent = label;
      select.append(option);
    }
    section.append(select);
    element("importConflicts").append(section);
  }
  element("importReview").classList.remove("hidden");
}

element("importBackupForm").addEventListener("submit", backupAction(async () => {
  const file = element("backupFile").files[0];
  if (!file) return;
  try {
    await reviewBackup(file, null);
  } catch (error) {
    showError("Could not review the backup.", error);
  }
}));

element("reviewRemembered").addEventListener("click", backupAction(async () => {
  if (!rememberedFile) return;
  try {
    const handle = rememberedFile.handle;
    await ensureFilePermission(handle, "read");
    await reviewBackup(await handle.getFile(), handle);
  } catch (error) {
    if (error.name !== "AbortError") showError("Could not review the remembered backup.", error);
  }
}));

element("applyImport").addEventListener("click", backupAction(async () => {
  if (!importReview) return;
  try {
    const { imported, mode, current, conflicts, baseline, source, text } = importReview;
    if (!confirm(mode === "replace"
      ? "Replace all current shortcuts and groups with this backup?"
      : "Apply this merge with the selected conflict choices?")) return;
    const latest = await readConfiguration();
    if (JSON.stringify(latest) !== JSON.stringify(current)) {
      clearImportReview();
      throw new Error("The configuration changed since review. Review the import again.");
    }
    const selects = element("importConflicts").querySelectorAll("select");
    const choices = new Map(conflicts.map((conflict, index) => [`${conflict.type}:${conflict.key}`, selects[index].value]));
    const updated = mode === "replace" ? imported : mergeBackup(current, imported, choices, baseline);
    if (source) {
      if (!rememberedFile || !await rememberedFile.handle.isSameEntry(source) ||
          (await readBackupFile(await source.getFile())).text !== text) {
        clearImportReview();
        throw new Error("The remembered file changed since review. Review it again.");
      }
      await setRememberedFile({ handle: source, baseText: null });
    }
    if (await save(updated)) {
      groups = updated.groups;
      shortcuts = updated.shortcuts;
      resetForm();
      render();
      element("backupFile").value = "";
      clearImportReview();
      if (source) {
        try {
          await setRememberedFile({ handle: source, baseText: text });
        } catch (error) {
          showError("Import applied, but its review history could not be stored. Review it again before saving.", error);
          return;
        }
      }
      alert("Backup imported successfully.");
    } else if (source) {
      clearImportReview();
    }
  } catch (error) {
    showError("Could not import the backup.", error);
  }
}));

try {
  const result = await chrome.storage.sync.get(["shortcuts", "groups"]);
  shortcuts = result.shortcuts || [];
  groups = result.groups || [];
  render();
} catch (error) {
  showError("Could not load your shortcuts.", error);
}
try {
  rememberedFile = await loadRememberedFile() || null;
  renderRememberedFile();
} catch (error) {
  element("rememberedStatus").textContent = "Remembered-file storage is unavailable.";
  showError("Could not load the remembered file.", error);
}
