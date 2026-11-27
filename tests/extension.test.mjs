import test from "node:test";
import assert from "node:assert/strict";
import { isValidURL, appendPrefixToKeyword } from "../src/options/helpers.js";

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
