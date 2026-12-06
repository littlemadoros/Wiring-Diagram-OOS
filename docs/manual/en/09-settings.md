# 9. Settings and language

<!-- repo-only -->
[← Import and export](08-import-export.md) · [Contents](README.md) · [Next: Reference →](10-reference.md)
<!-- /repo-only -->

Open Settings with **⚙** on the toolbar, **File → Settings...** (Ctrl+,), or **Edit list** in the device list. Changes are saved on this PC immediately.

## Device list tab

Choose which devices appear in the device list (palette) and in quick add (Ctrl+K).

![Settings - Device list](images/15-settings-devices.png)

- On the left, turn groups on and off and change their order with ↑↓.
- On the right, add or remove devices one by one. After searching, **Add all / Remove all** changes them in one go.
- **Removed only** finds removed devices so you can add them back.
- To adapt a built-in device to your site, **Copy to library** to make it a new model, edit that, and remove the original built-in device to keep the list tidy.
- **Restore default list**: shows all hidden devices and groups again in their original order.
- **Library bundle…** and **+ Register new device** open from here too.

Removing a device does not delete it. It is only hidden from the list and quick add; devices already placed in drawings stay. My devices are always shown and are removed only with "Delete".

## General tab

![Settings - General](images/16-settings-general.png)

| Item | Description |
|---|---|
| New drawing defaults | Author, site, PDF paper. Filled into Drawing info when you make a "New drawing" |
| New device | Display size when placed: All / Compact / Icon |
| 언어 · Language | 한국어 / English |
| Snap to grid | Moves devices in steps of 10 |
| Show minimap | Small map at the bottom right of the drawing |
| Theme | Follow system setting / Light / Dark |

## Backup tab

Sets up automatic backup of the drawing vault (desktop program). For how it works, see [Vault backup](07-vault.md#backup).

![Settings - Backup](images/25-settings-backup.png)

| Item | Description |
|---|---|
| Turn on automatic backup | On by default. Backs up only when the vault has changed |
| Backup interval while running | Only at start-up and exit / every 1, 4, 8 or 24 h (4 hours by default) |
| Automatic backups to keep | 14 by default. Beyond that, the oldest automatic backups are deleted. Manual backups and files kept before a restore are never deleted |
| Backup folder | Pick a USB or NAS folder with **Change folder…**. **Use default folder**, **Open folder** |
| Status | Time of the last backup, the reason if it failed, number and size of automatic backups in this folder, recent backups |
| Back up now | Makes one right away, even if nothing changed |
| Restore from backup… | [Restoring](07-vault.md#restoring-from-a-backup) |

## Info tab

Shows where data is stored (settings, My devices, device specs, connector library, drawing vault), with **Open folder** and **Reset settings**. Resetting keeps My devices, specs and drawings.

Settings are per PC (`settings.json` in the data folder).

## Changing the language

Choose 한국어 / English under **Settings → General → 언어 · Language**. The label is in both languages so you can find it from either screen.

- After a change you are asked whether to save, then the screen reloads and reopens the drawing you had open. Menus and dialogs switch to the same language.
- Screen text, errors and notices, PDF headings and title block labels, and CSV column names appear in the chosen language, and built-in devices you place get their names in that language.
- **Drawing data stays as it is.** Device names, locations and notes you entered don't change; categories and signal names are translated on screen only. A drawing made in Korean works in the English screen and the other way round.
- CSV is read in both languages. Device library and cable list CSVs exported in English can be imported in the Korean screen (column names, discontinued status, port notation such as `HDMI Output×2`), and the other way round.
- This manual follows the language too: **Help → User manual** (F1) opens the English manual in the English screen. You can switch with 한국어 / English at the top right of the manual.

Another language can be added with one more translation file. See [Contributing → English](../../../CONTRIBUTING.md#english).
