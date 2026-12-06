# 7. Drawing vault and projects

<!-- repo-only -->
[← Layout and annotation](06-layout.md) · [Contents](README.md) · [Next: Import and export →](08-import-export.md)
<!-- /repo-only -->

## Drawing vault

The desktop program stores every drawing in the vault on the PC (`library.db`, a single SQLite file). Every save adds a version, and you can compare with or go back to older versions. `.wdg` files are for exchanging drawings with other PCs.

![Drawing vault](images/08-vault.png)

| Feature | Shortcut | Description |
|---|---|---|
| Save | Ctrl+S | Saves to the vault as a new version. No version is made if nothing changed. The note is written automatically from the changes (for example devices +2 · cables +3 −1). If the drawing is linked to a `.wdg` file, the file is updated too |
| Save version with note | Ctrl+Alt+S | Write a note and save (Ctrl+Enter) |
| Drawing vault | Ctrl+O | Search by title, drawing number or site; open, status, trash, author name, vault backup |
| Open file (.wdg) | Ctrl+Shift+O | Opens a file received from another PC. Saving puts it in the vault |
| Export to file (.wdg) | Ctrl+Shift+S | A file to send to another PC |

- Drawings deleted from the vault go to the trash. From the trash, **Restore** or **Delete permanently**.
- A `.wdg` file carries its vault id, so when an edited file comes back and is saved, it continues as the next version of the same drawing.
- Photos are not stored again for every version (the same photo is stored once), and version contents are compressed.

### Version history

In **Version** (Ctrl+H), selecting a version shows the devices and cables changed in that version and how it differs from the current screen.

![Version history](images/09-versions.png)

- **Revert** loads that version's contents onto the screen. Saving adds it as a new version; the existing versions stay.
- Double-click a note to edit it.
- Note changes and (in the Pro edition) 3D layout changes appear in the comparison too.

### Backup

Each PC has its own vault. Don't put it on a network share for several people to use at once.

**Automatic backup** (v1.31, on from the start): a backup file is made only when the vault has changed:

- a few seconds after the program starts (if there are changes not yet backed up, for example after a crash)
- at the set interval while running (every 4 hours by default)
- when the program closes

Backup files are named `wiring-vault-auto-date-time.db`. One file holds the whole vault (all drawings, versions and photos) plus copies of the device library, connectors, My devices and settings. Each backup is checked for damage after it is made, and if making it fails, the previous backups stay as they are.

Set the folder, interval and how many to keep on the [Settings → Backup tab](09-settings.md#backup-tab). The default folder is `backups` inside the data folder, which is lost along with the PC if it breaks, so **changing it to a USB stick or NAS (shared folder) is recommended**. If the folder can't be written (the USB stick was removed, for example), you are told once on screen and the reason appears on the Backup tab.

**Manual backup**: **Back up vault…** at the bottom of the vault window, or **File → Back up vault...**, makes one wherever you choose. Manual backups are never deleted automatically.

### Restoring from a backup

**File → Restore from Backup...**, or **Restore from backup…** on the Settings → Backup tab.

1. If there is an unsaved drawing, you are asked whether to save it first.
2. Pick a backup file (.db). It is checked to be a vault backup, undamaged, and not made by a newer version of the program.
3. You see when the backup was made, the number of drawings and versions, and some drawing names, and are asked to confirm. You can tick **Also restore the equipment library, connectors and settings from this backup** (by default only the vault is restored).
4. Before anything is replaced, the current vault is kept in the backup folder as `wiring-vault-before-restore-date-time.db`. If you change your mind, restore from that file.
5. The screen reloads with an empty drawing and opens the vault window. Pick the restored drawing to open it.

## Projects

Group drawings by job. The left side of the vault lists "All · projects · Unassigned".

| Task | Where |
|---|---|
| Create or edit a project | **+ New project** in the vault / select a project and **Edit info** — code (prefix of drawing numbers, for example MH26), name, site, client, status, period, manager, title block defaults for new drawings (author, checked, approved, paper), drawing number format and disciplines |
| New drawing in a project | Select the project, then **+ New drawing in this project** — drawing number, site and author are filled in |
| Put the current drawing in a project | Click an empty area, then choose project and discipline in Drawing info on the right. If it already has a drawing number, you are asked whether to change it. **Renumber drawing** assigns a new one |
| Move several drawings | Tick them in the vault list → choose a project (or Unassigned) under "Move to" below |
| Drawing status | Status column in the list: Draft · In review · Approved · Void (no new version is made) |

**Drawing number format**: `{code}` project code, `{disc}` discipline, `{seq:3}` three-digit sequence within the discipline → `MH26-AV-001` by default. Without a discipline, `MH26-001`.

**Cable numbers do not repeat within a project.** New connections, pasted cables and CSV imports continue from the highest number used by other drawings in the same project. When a drawing is added to a project and numbers clash, you are asked whether to renumber only the clashes; wire numbers (`C-012-1`) change with them. Any remaining clashes show up as **Renumber only clashes** in Drawing info and as a warning at the head of the project in the vault.

- The "Project · site" field of the PDF title block gets the project code, name, client and site, and the checked/approved defaults of the revision window come from the project.
- The project itself lives in the vault; drawing files carry only a copy for the title block. A drawing received from another PC joins the project with the same code if there is one; otherwise a project is created from the copy.
- A project that still has drawings can't be deleted. Set finished jobs to "Closed" (they appear dimmed in the list).

## Issuing revisions

Each time you change a drawing and send it out again, issue a revision, and the PDF gets a revision table above the title block.

![Issuing a revision](images/10-revisions.png)

1. Click an empty area of the drawing and press **Revision history · issue** in "Drawing info" on the right. It also opens from **File → Revision issue · history...** (Ctrl+Shift+R) or the version history window.
2. The symbol is suggested automatically (A → B, 0 → 1, R3 → R4). The first issue keeps the current revision.
3. "Changes" is filled in automatically by comparing with the version where the last revision was issued (for example devices +2 · cables changed 3). Rewrite it so it reads well.
4. Check the author, checked and approved names and press **Issue Rev B**. It is saved to the vault as a new version, marked "Issued" in the version history.

- PDF title block: a revision table above it (latest 3, newest on top), and the current revision's author, checked, approved and issue date in the title block. With 4 or more, a "Revision history" page is added.
- Records can be edited or deleted in the table at the bottom of the window, and Ctrl+Z undoes. A symbol that already exists is not accepted.
- Records are saved inside the drawing file and travel with it to other PCs.
- If you only change the revision field by hand without issuing, the title block shows the author and the date (today).
