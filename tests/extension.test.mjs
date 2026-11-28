import test from "node:test";
import assert from "node:assert/strict";
import { isValidURL, appendPrefixToKeyword } from "../src/options/helpers.js";
import { createBackup, getMergeConflicts, mergeBackup, parseBackup } from "../src/options/backup.js";

test("URL validation accepts supported URLs and rejects malformed or unsupported ones", () => {
  for (const value of [
    "https://example.com/path",
    "http://localhost:8080/",
    "file:///C:/test.txt",
    "chrome://extensions/",
    "chrome-extension://abcdefghijklmnop/options.html"
  ]) assert.equal(isValidURL(value), true, value);

  for (const value of ["junkhttps://example.com", "ftp://example.com", "javascript:alert(1)", "https://"]) {
    assert.equal(isValidURL(value), false, value);
  }
});

test("group prefixes are applied literally", () => {
  assert.equal(appendPrefixToKeyword([{ name: "Group", prefix: "g." }], "Group", "word"), "g.word");
  assert.equal(appendPrefixToKeyword([{ name: "Group", prefix: false }], "Group", "word"), "word");
});

test("backups round-trip and relocate only the originating extension's options shortcut", () => {
  const groups = [{ name: "Default", prefix: false }];
  const shortcuts = [
    { keyword: "conf", url: "chrome-extension://old/src/options/options.html", group: "Default" },
    { keyword: "other", url: "chrome-extension://another/src/options/options.html", group: "Default" }
  ];
  const result = parseBackup(JSON.stringify(createBackup(groups, shortcuts, "old")), "new");
  assert.deepEqual(result.groups, groups);
  assert.equal(result.shortcuts[0].url, "chrome-extension://new/src/options/options.html");
  assert.equal(result.shortcuts[1].url, shortcuts[1].url);
});

test("invalid or incomplete backups are rejected", () => {
  assert.throws(() => parseBackup("{", "new"), /valid JSON/);
  assert.throws(() => parseBackup('{"format":"omni-go","version":2}', "new"), /supported/);
  assert.throws(() => parseBackup(JSON.stringify(createBackup([], [], "old")), "new"), /Default/);
  assert.throws(() => parseBackup(JSON.stringify(createBackup(
    [{ name: "Default", prefix: false }], [{ keyword: "x", url: 3, group: "Default" }], "old"
  )), "new"), /shortcut/);
});

test("merge presents each differing conflict and applies its individual choice", () => {
  const current = {
    groups: [{ name: "Default", prefix: false }, { name: "Work", prefix: "w" }],
    shortcuts: [
      { keyword: "one", keyname: "One", group: "Work", url: "https://one.example/" },
      { keyword: "two", keyname: "Two", group: "Default", url: "https://two.example/" }
    ]
  };
  const imported = {
    groups: [{ name: "Default", prefix: false }, { name: "work", prefix: "new" }],
    shortcuts: [
      { keyword: "ONE", keyname: "New one", group: "work", url: "https://new.example/" },
      { keyword: "two", keyname: "New two", group: "Default", url: "https://new-two.example/" },
      { keyword: "three", keyname: "Three", group: "work", url: "https://three.example/" }
    ]
  };
  assert.deepEqual(getMergeConflicts(current, imported).map(c => `${c.type}:${c.key}`),
    ["group:work", "shortcut:one", "shortcut:two"]);
  assert.throws(() => mergeBackup(current, imported, new Map()), /each merge conflict/);
  const choices = new Map([["group:work", "current"], ["shortcut:one", "imported"], ["shortcut:two", "current"]]);
  const merged = mergeBackup(current, imported, choices);
  assert.equal(merged.groups[1].prefix, "w");
  assert.equal(merged.shortcuts[0].url, "https://new.example/");
  assert.equal(merged.shortcuts[0].group, "Work");
  assert.equal(merged.shortcuts[1].url, "https://two.example/");
  assert.equal(merged.shortcuts[2].group, "Work");
  assert.equal(current.shortcuts[0].keyword, "one");
  choices.set("group:work", "imported");
  assert.equal(mergeBackup(current, imported, choices).groups[1].prefix, "new");
});

test("merge rejects ambiguous duplicate keys without changing either configuration", () => {
  const groups = [{ name: "Default", prefix: false }];
  const shortcuts = [
    { keyword: "same", group: "Default", url: "https://one.example/" },
    { keyword: "SAME", group: "Default", url: "https://two.example/" }
  ];
  assert.throws(() => getMergeConflicts({ groups, shortcuts }, { groups, shortcuts: [] }), /duplicate keyword/);
});

test("remembered backup detects deletions on either side only with a baseline", () => {
  const groups = [{ name: "Default", prefix: false }];
  const localItem = { keyword: "local", group: "Default", url: "https://local.example/" };
  const remoteItem = { keyword: "remote", group: "Default", url: "https://remote.example/" };
  const baseline = { groups, shortcuts: [localItem, remoteItem] };
  const current = { groups, shortcuts: [localItem] };
  const imported = { groups, shortcuts: [remoteItem] };
  assert.equal(getMergeConflicts(current, imported).length, 0);
  const conflicts = getMergeConflicts(current, imported, baseline);
  assert.deepEqual(conflicts.map(c => [c.key, c.current === null, c.imported === null]), [
    ["local", false, true], ["remote", true, false]
  ]);
  const keepLocal = new Map([["shortcut:local", "current"], ["shortcut:remote", "current"]]);
  assert.deepEqual(mergeBackup(current, imported, keepLocal, baseline).shortcuts, [localItem]);
  const useRemote = new Map([["shortcut:local", "imported"], ["shortcut:remote", "imported"]]);
  assert.deepEqual(mergeBackup(current, imported, useRemote, baseline).shortcuts, [remoteItem]);
});

test("group deletions cannot leave its shortcuts orphaned", () => {
  const groups = [{ name: "Default", prefix: false }, { name: "Work", prefix: false }];
  const shortcut = { keyword: "item", group: "Work", url: "https://example.com/" };
  const baseline = { groups, shortcuts: [shortcut] };
  const current = { groups, shortcuts: [shortcut] };
  const imported = { groups: [groups[0]], shortcuts: [] };
  const choices = new Map([["group:work", "imported"], ["shortcut:item", "current"]]);
  assert.throws(() => mergeBackup(current, imported, choices, baseline), /cannot be deleted/);
  choices.set("shortcut:item", "imported");
  assert.deepEqual(mergeBackup(current, imported, choices, baseline), { groups: [groups[0]], shortcuts: [] });
});

const listeners = {};
let stored = {};
let navigation;
const event = name => ({ addListener: listener => { listeners[name] = listener; } });
globalThis.chrome = {
  runtime: {
    id: "test-extension",
    onInstalled: event("installed"),
    openOptionsPage: callback => callback()
  },
  omnibox: {
    onInputChanged: event("changed"),
    onInputEntered: event("entered")
  },
  action: { onClicked: event("action") },
  storage: {
    sync: {
      get: (keys, callback) => callback(Object.fromEntries(keys.filter(key => key in stored).map(key => [key, stored[key]]))),
      set: (values, callback) => { Object.assign(stored, values); callback(); }
    }
  },
  tabs: {
    update: (options, callback) => { navigation = { method: "update", ...options }; callback(); },
    create: (options, callback) => { navigation = { method: "create", ...options }; callback(); }
  }
};

await import("../src/background/background.js");

test("installation retains existing synced data while initializing missing values", () => {
  const existing = [{ keyword: "saved", url: "https://example.com" }];
  stored = { shortcuts: existing };
  listeners.installed({ reason: "install" });
  assert.equal(stored.shortcuts, existing);
  assert.ok(stored.groups.some(group => group.name === "Default"));
  assert.equal(stored.seedData, true);

  stored = {};
  listeners.installed({ reason: "update" });
  assert.deepEqual(stored, {});
});

test("suggestions use literal case-insensitive matching and escape both fields", () => {
  stored = { shortcuts: [
    { keyword: "a[b", url: "https://example.com/?x=1&y=2" },
    { keyword: "<test>", url: "https://example.com/" }
  ] };
  let suggestions;
  listeners.changed("[", result => { suggestions = result; });
  assert.equal(suggestions.length, 1);
  assert.equal(suggestions[0].content, "a[b");
  assert.match(suggestions[0].description, /&amp;/);
  listeners.changed("TEST", result => { suggestions = result; });
  assert.match(suggestions[0].description, /&lt;test&gt;/);
});

test("navigation honors the omnibox disposition and ignores unknown shortcuts", () => {
  stored = { shortcuts: [{ keyword: "go", url: "https://example.com/" }] };
  listeners.entered("go", "currentTab");
  assert.deepEqual(navigation, { method: "update", url: "https://example.com/" });
  listeners.entered("go", "newForegroundTab");
  assert.deepEqual(navigation, { method: "create", url: "https://example.com/", active: true });
  listeners.entered("go", "newBackgroundTab");
  assert.deepEqual(navigation, { method: "create", url: "https://example.com/", active: false });
  navigation = undefined;
  listeners.entered("unknown", "currentTab");
  assert.equal(navigation, undefined);
});
