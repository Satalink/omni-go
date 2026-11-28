const format = "omni-go";
const version = 1;
const optionsPath = "/src/options/options.html";

export function createBackup(groups, shortcuts, extensionId) {
  return { format, version, extensionId, groups, shortcuts };
}

export function parseBackup(text, extensionId) {
  let backup;
  try {
    backup = JSON.parse(text);
  } catch (error) {
    if (error instanceof SyntaxError) throw new Error("The selected file is not valid JSON.");
    throw error;
  }
  if (!backup || typeof backup !== "object" || backup.format !== format || backup.version !== version ||
      typeof backup.extensionId !== "string" || !Array.isArray(backup.groups) || !Array.isArray(backup.shortcuts)) {
    throw new Error("The selected file is not a supported Omni Go backup.");
  }
  for (const group of backup.groups) {
    if (!group || typeof group !== "object" || typeof group.name !== "string" || !group.name.trim() ||
        (typeof group.prefix !== "string" && group.prefix !== false)) {
      throw new Error("A group in the backup is invalid.");
    }
  }
  if (!backup.groups.some(group => group.name === "Default")) {
    throw new Error("The backup must contain the Default group.");
  }
  for (const shortcut of backup.shortcuts) {
    if (!shortcut || typeof shortcut !== "object" || typeof shortcut.keyword !== "string" ||
        !shortcut.keyword.trim() || typeof shortcut.url !== "string" || !shortcut.url.trim() ||
        typeof shortcut.group !== "string" || !shortcut.group.trim() ||
        (shortcut.keyname !== undefined && typeof shortcut.keyname !== "string")) {
      throw new Error("A shortcut in the backup is invalid.");
    }
  }

  const oldOptionsUrl = `chrome-extension://${backup.extensionId}${optionsPath}`;
  const newOptionsUrl = `chrome-extension://${extensionId}${optionsPath}`;
  return {
    groups: backup.groups,
    shortcuts: backup.shortcuts.map(shortcut =>
      shortcut.url === oldOptionsUrl ? { ...shortcut, url: newOptionsUrl } : shortcut)
  };
}

function indexes(items, field, description) {
  const result = new Map();
  for (const [index, item] of items.entries()) {
    const key = item[field].toLowerCase();
    if (result.has(key)) {
      throw new Error(`Cannot merge: ${description} contains duplicate ${field} "${item[field]}". You can use Replace instead.`);
    }
    result.set(key, index);
  }
  return result;
}

export function getMergeConflicts(current, imported, baseline = null) {
  const groupIndexes = indexes(current.groups, "name", "the current configuration");
  const shortcutIndexes = indexes(current.shortcuts, "keyword", "the current configuration");
  const importedGroups = indexes(imported.groups, "name", "the backup");
  const importedShortcuts = indexes(imported.shortcuts, "keyword", "the backup");
  const conflicts = [];
  for (const group of imported.groups) {
    const key = group.name.toLowerCase();
    const index = groupIndexes.get(key);
    if (index !== undefined && (current.groups[index].prefix || "") !== (group.prefix || "")) {
      conflicts.push({ type: "group", key, current: current.groups[index], imported: group });
    }
  }
  for (const shortcut of imported.shortcuts) {
    const key = shortcut.keyword.toLowerCase();
    const index = shortcutIndexes.get(key);
    if (index === undefined) continue;
    const existing = current.shortcuts[index];
    if (existing.keyword !== shortcut.keyword || existing.url !== shortcut.url ||
        (existing.keyname || "") !== (shortcut.keyname || "") ||
        existing.group.toLowerCase() !== shortcut.group.toLowerCase()) {
      conflicts.push({ type: "shortcut", key, current: existing, imported: shortcut });
    }
  }
  if (baseline) {
    indexes(baseline.groups, "name", "the last reviewed backup");
    indexes(baseline.shortcuts, "keyword", "the last reviewed backup");
    for (const [type, field, previous, local, remote, localIndexes, remoteIndexes] of [
      ["group", "name", baseline.groups, current.groups, imported.groups, groupIndexes, importedGroups],
      ["shortcut", "keyword", baseline.shortcuts, current.shortcuts, imported.shortcuts, shortcutIndexes, importedShortcuts]
    ]) {
      for (const item of previous) {
        const key = item[field].toLowerCase();
        const localIndex = localIndexes.get(key);
        const remoteIndex = remoteIndexes.get(key);
        if ((localIndex === undefined) !== (remoteIndex === undefined)) {
          conflicts.push({
            type, key,
            current: localIndex === undefined ? null : local[localIndex],
            imported: remoteIndex === undefined ? null : remote[remoteIndex]
          });
        }
      }
    }
  }
  return conflicts;
}

export function mergeBackup(current, imported, choices, baseline = null) {
  const conflicts = getMergeConflicts(current, imported, baseline);
  for (const conflict of conflicts) {
    if (!["current", "imported"].includes(choices.get(`${conflict.type}:${conflict.key}`))) {
      throw new Error("Choose how to handle each merge conflict.");
    }
  }
  const deletedGroups = new Set(conflicts.filter(conflict =>
    conflict.type === "group" && conflict.imported === null &&
    choices.get(`group:${conflict.key}`) === "imported").map(conflict => conflict.key));
  const deletedShortcuts = new Set(conflicts.filter(conflict =>
    conflict.type === "shortcut" && conflict.imported === null &&
    choices.get(`shortcut:${conflict.key}`) === "imported").map(conflict => conflict.key));
  const groups = current.groups.filter(group => !deletedGroups.has(group.name.toLowerCase()));
  const shortcuts = current.shortcuts.filter(shortcut => !deletedShortcuts.has(shortcut.keyword.toLowerCase()));
  const groupIndexes = indexes(groups, "name", "the current configuration");
  for (const group of imported.groups) {
    const key = group.name.toLowerCase();
    if (!groupIndexes.has(key) && choices.get(`group:${key}`) !== "current") {
      groupIndexes.set(key, groups.length);
      groups.push(group);
    } else if (choices.get(`group:${key}`) === "imported") {
      const index = groupIndexes.get(key);
      groups[index] = { ...group, name: groups[index].name };
    }
  }

  const shortcutIndexes = indexes(shortcuts, "keyword", "the current configuration");
  for (const shortcut of imported.shortcuts) {
    const groupIndex = groupIndexes.get(shortcut.group.toLowerCase());
    const item = groupIndex === undefined ? shortcut : { ...shortcut, group: groups[groupIndex].name };
    const key = item.keyword.toLowerCase();
    if (!shortcutIndexes.has(key) && choices.get(`shortcut:${key}`) !== "current") {
      shortcutIndexes.set(key, shortcuts.length);
      shortcuts.push(item);
    } else if (choices.get(`shortcut:${key}`) === "imported") {
      shortcuts[shortcutIndexes.get(key)] = item;
    }
  }
  const knownGroups = new Set([...current.groups, ...imported.groups].map(group => group.name.toLowerCase()));
  for (const shortcut of shortcuts) {
    const key = shortcut.group.toLowerCase();
    if (knownGroups.has(key) && !groupIndexes.has(key)) {
      throw new Error(`Group "${shortcut.group}" cannot be deleted while shortcut "${shortcut.keyword}" still belongs to it.`);
    }
  }
  return { groups, shortcuts };
}
