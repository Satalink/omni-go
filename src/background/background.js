import { defaultShortcuts, defaultGroups, encodeHTML } from "../constant.js";

chrome.omnibox.onInputChanged.addListener((text, suggest) => {
  chrome.storage.sync.get(["shortcuts"], result => {
    if (chrome.runtime.lastError) {
      console.error("Could not load shortcuts:", chrome.runtime.lastError.message);
      suggest([]);
      return;
    }

    const query = text.toLowerCase();
    const matches = (result.shortcuts || [])
      .filter(shortcut => shortcut.keyword.toLowerCase().includes(query))
      .slice(0, 5);
    suggest(matches.map(shortcut => ({
      content: shortcut.keyword,
      description: `${encodeHTML(shortcut.keyword)} - ${encodeHTML(shortcut.url)}`
    })));
  });
});

chrome.omnibox.onInputEntered.addListener((text, disposition) => {
  if (!text.trim()) return;

  chrome.storage.sync.get(["shortcuts"], result => {
    if (chrome.runtime.lastError) {
      console.error("Could not load shortcuts:", chrome.runtime.lastError.message);
      return;
    }

    const shortcut = (result.shortcuts || []).find(item => item.keyword === text.trim());
    if (!shortcut) return;

    const onNavigated = () => {
      if (chrome.runtime.lastError) {
        console.error("Could not open shortcut:", chrome.runtime.lastError.message);
      }
    };
    if (disposition === "newForegroundTab" || disposition === "newBackgroundTab") {
      chrome.tabs.create({ url: shortcut.url, active: disposition === "newForegroundTab" }, onNavigated);
    } else {
      chrome.tabs.update({ url: shortcut.url }, onNavigated);
    }
  });
});

chrome.action.onClicked.addListener(() => {
  chrome.runtime.openOptionsPage(() => {
    if (chrome.runtime.lastError) {
      console.error("Could not open options:", chrome.runtime.lastError.message);
    }
  });
});

chrome.runtime.onInstalled.addListener(details => {
  if (details.reason !== "install") return;

  chrome.storage.sync.get(["shortcuts", "groups", "seedData"], result => {
    if (chrome.runtime.lastError) {
      console.error("Could not initialize shortcuts:", chrome.runtime.lastError.message);
      return;
    }

    const defaults = {};
    if (!("shortcuts" in result)) defaults.shortcuts = defaultShortcuts;
    if (!("groups" in result)) defaults.groups = defaultGroups;
    if (!result.seedData) defaults.seedData = true;
    if (!Object.keys(defaults).length) return;

    chrome.storage.sync.set(defaults, () => {
      if (chrome.runtime.lastError) {
        console.error("Could not save initial shortcuts:", chrome.runtime.lastError.message);
      }
    });
  });
});
