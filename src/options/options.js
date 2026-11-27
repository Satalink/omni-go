import { appendPrefixToKeyword, isValidURL, sortGroups, sortShortcuts } from "./helpers.js";

const element = id => document.getElementById(id);
let groups = [];
let shortcuts = [];
let editingIndex = null;
let saving = false;

function showError(message, error) {
  console.error(message, error);
  alert(`${message} ${error.message || error}`);
}

async function save(values) {
  if (saving) return false;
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
element("manageGroups").addEventListener("click", () => element("modal-create-group").classList.add("is-active"));
element("closeGroups").addEventListener("click", () => {
  element("createGroupForm").reset();
  element("modal-create-group").classList.remove("is-active");
});

try {
  const result = await chrome.storage.sync.get(["shortcuts", "groups"]);
  shortcuts = result.shortcuts || [];
  groups = result.groups || [];
  render();
} catch (error) {
  showError("Could not load your shortcuts.", error);
}
