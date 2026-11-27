# Omni Go

Omni Go is a Manifest V3 Chrome extension for opening saved URLs from the address bar. It is a fork of [Keyword Redirect](https://github.com/vicch/keyword-speed-dial).

## Install and use

1. Open `chrome://extensions`, enable **Developer mode**, and choose **Load unpacked**.
2. Select this repository's folder.
3. Type `go` followed by Tab in the address bar, then enter a shortcut keyword or select a suggestion. If Space doesn't activate it, check for **Space or Tab** under **Keyboard shortcut** in `chrome://settings/searchEngines`.
4. Click the extension icon, or open its options from `chrome://extensions`, to add, edit, open, and delete shortcuts and manage groups.

Group prefixes are added to the beginning of a shortcut's keyword. Deleting a group also deletes its shortcuts; the Default group cannot be deleted.

## URLs and storage

The options page accepts HTTP, HTTPS, file, Chrome, and Chrome extension URLs. Chrome may restrict navigation to particular internal or file URLs; access to local files or incognito browsing may need to be enabled in the extension's details. FTP and FTPS are not supported by modern Chrome.

Shortcuts and groups use `chrome.storage.sync` and may synchronize with other signed-in Chrome browsers when sync is enabled. Chrome limits sync storage to approximately 100 KB total and 8 KB per item; because shortcuts are currently stored in one item, the shortcut list is subject to that per-item limit. A failed save is reported without discarding the form contents.

An unpacked copy normally has a different extension ID from the Web Store version and therefore does not automatically share its stored shortcuts. Keep the existing installation and its data while testing the new copy.

The extension needs the storage permission; it does not read page contents or inject scripts into websites.

## Development

The extension is self-contained and does not require a build step. Run its focused tests with a current Node.js version:

```text
node --test tests/extension.test.mjs
```

Test changes as an unpacked extension in Chrome, including after reloading the extension and restarting the browser.
