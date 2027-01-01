# Omni Go

Omni Go is a Manifest V3 Chrome extension for opening saved URLs from the address bar. It is a fork of [Keyword Redirect](https://github.com/vicch/keyword-speed-dial).

## Install and use

1. Open `chrome://extensions`, enable **Developer mode**, and choose **Load unpacked**.
2. Select this repository's folder.
3. Type `go` followed by Tab in the address bar, then enter a shortcut keyword or select a suggestion. If Space doesn't activate it, check for **Space or Tab** under **Keyboard shortcut** in `chrome://settings/searchEngines`.
4. Click the extension icon, or open its options from `chrome://extensions`. Use the **Shortcuts** tab to manage shortcuts and groups, and **Export / Import** for backups.

Group prefixes are added to the beginning of a shortcut's keyword. Deleting a group also deletes its shortcuts; the Default group cannot be deleted.

## URLs and storage

The options page accepts HTTP, HTTPS, file, Chrome, and Chrome extension URLs. Chrome may restrict navigation to particular internal or file URLs; access to local files or incognito browsing may need to be enabled in the extension's details. FTP and FTPS are not supported by modern Chrome.

Shortcuts and groups use `chrome.storage.sync` and may synchronize with other signed-in Chrome browsers when sync is enabled. Chrome limits sync storage to approximately 100 KB total and 8 KB per item; because shortcuts are currently stored in one item, the shortcut list is subject to that per-item limit. A failed save is reported without discarding the form contents.

An unpacked copy normally has a different extension ID from the Web Store version and therefore does not automatically share its stored shortcuts. Keep the existing installation and its data while testing the new copy.

## Backup and restore

In the options page, use **Export Backup** to save a JSON file. To use Google Drive for desktop, choose a folder synchronized by that app in the save dialog; Drive for desktop handles uploading and downloading the file. Omni Go does not automatically update this file when settings change: export again to refresh the backup.

On the other computer, choose the backup file and select **Merge** or **Replace**, then select **Review Import**. For a merge, each differing group or shortcut with the same name or keyword (case-insensitively) is displayed with a choice to keep the current entry or use the imported one. Review your choices before applying. If Chrome's sync-storage quota is exceeded, the import fails and the current configuration remains unchanged. Merging configurations containing duplicate group names or keywords is not supported; use Replace instead.

### Remember a backup file

On each computer, select **Remember Existing File** and choose the same backup from the local Google Drive folder. Alternatively, select **Remember exported file on this computer** when exporting a new backup. Chrome may ask for file access again later.

Use **Review Remembered File** to import or merge, and **Save to Remembered File** to write the resulting configuration back. After selecting an existing file for the first time, review and apply it before saving. Each computer remembers its own file handle and review history; they are not transferred through Chrome Sync.

Once a file has been reviewed or saved, later reviews can identify entries deleted on either side and offer a choice for each deletion. With no prior history, missing entries are treated as additions, not deletions. Saving is blocked if the local Drive file has changed since the last review; review it before saving. Drive for desktop can still have pending uploads or concurrent edits from another computer, so wait for Drive to finish syncing and avoid saving from both computers at once. The file is not watched or updated automatically.

Backups contain your shortcut names and URLs in plain text. Store them somewhere appropriate for their contents. An options-page shortcut pointing to the original Omni Go extension is adjusted to point to the importing installation.

The extension needs the storage permission; it does not read page contents or inject scripts into websites.

## Privacy

The Omni Go privacy policy is at [https://satalink.net/privacy/omni-go](https://satalink.net/privacy/omni-go).

TODO: delete privacy_policy.html after Omni Go's next Chrome Web Store update switches the listing's privacy URL to https://satalink.net/privacy/omni-go.

## Development

The extension is self-contained and does not require a build step. Run its focused tests with a current Node.js version:

```text
node --test tests/extension.test.mjs
```

Test changes as an unpacked extension in Chrome, including after reloading the extension and restarting the browser.
