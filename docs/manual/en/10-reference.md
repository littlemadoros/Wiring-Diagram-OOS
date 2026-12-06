# 10. Reference

<!-- repo-only -->
[← Settings and language](09-settings.md) · [Contents](README.md)
<!-- /repo-only -->

## Keyboard shortcuts

| Shortcut | Action |
|---|---|
| Ctrl+N | New drawing |
| Ctrl+O | Drawing vault |
| Ctrl+Shift+O | Open file (.wdg) |
| Ctrl+S | Save (new version in the vault) |
| Ctrl+Alt+S | Save version with note |
| Ctrl+Shift+S | Export to file (.wdg) |
| Ctrl+H | Version history |
| Ctrl+Shift+R | Revision issue · history |
| Ctrl+P | Export PDF |
| Ctrl+E | Export PNG |
| F1 | User manual (inside the program, no internet needed) |
| Ctrl+, | Settings |
| Ctrl+Z / Ctrl+Y | Undo / redo |
| Ctrl+C / Ctrl+X / Ctrl+V | Copy / cut / paste |
| Ctrl+D | Duplicate |
| Ctrl+A | Select everything on the current page |
| Delete | Delete the selection |
| Ctrl+K, double-click an empty area | Quick add device |
| Ctrl+Shift+L | Auto layout |
| Ctrl+1 / Ctrl+2 | Wiring diagram / rack layout |
| Ctrl+PageDown / Ctrl+PageUp | Next / previous page |
| Ctrl+L | Collapse/expand bottom lists |
| Ctrl+Shift+[ / Ctrl+Shift+] | Collapse/expand left / right bar |
| Ctrl+Shift+\ | Collapse/expand all |
| Shift+click, Shift+drag | Select several |

## Signal types

| Group | Signals |
|---|---|
| Video | HDMI, DP, DVI, VGA, SDI, HDBaseT, LVDS, eDP |
| Data and control | LAN, fiber, USB, RS-232, RS-485, IR, Wiegand, I/O harness, switch, contact DI/DO, analog (4-20mA, 0-10V) |
| Audio | Audio, S/PDIF |
| Power and other | Power, DC power, LED/lighting, terminal, RF coax, ground |

Signals to tell apart from video, such as LAN, RS-232, IR and power, are drawn dashed. The legend shows only signals used in the drawing.

## File format

`.wdg` is a JSON text file. The current format version is **8**.

| Format | Program | Added |
|---|---|---|
| 8 | v1.16 | 3D layouts (scenes, Pro edition) |
| 7 | v1.10 | Device spec copies (specs), linking devices to specs |
| 6 | v1.9 | Notes |
| 5 | v1.4 | Zone boxes (zones) |
| 4 | v1.3 | Multiple pages |
| 3 | v1.2 | Racks, asset info |
| 2 | v1.1 | Cable specs, drawing info |
| 1 | v1.0 | First format |

Older formats are converted automatically when opened. Files in a newer format don't open in older programs, so keep the program version the same on PCs that share drawings.

## Troubleshooting

| Problem | Solution |
|---|---|
| A security warning appears on Windows and it won't run | The program is not code-signed. **More info → Run anyway** |
| Korean text shows as boxes (□) on Ubuntu | `sudo apt install fonts-noto-cjk` |
| The AppImage or development mode fails with a "sandbox" error on Ubuntu | Installing the `.deb` handles this automatically. For development mode: `ELECTRON_DISABLE_SANDBOX=1 npm run dev:desktop` |
| "Unsupported file version" | The file was saved by a newer program. Update the program |
| A cable won't connect | The signals differ or the input port already has a cable. To connect different signals, turn on **Allow connecting different signals** in the legend |
| Devices can't be placed on the background | The background isn't locked. **Background ▾ → Lock** |
| Vault and PDF don't work in the browser version | File features work only in the desktop program |
| The program closed suddenly | Start it again and your last working state is recovered. Check the vault's version history too |
| The vault is damaged or a drawing was deleted by mistake | Choose an automatic backup with File → **Restore from Backup...**. The current vault is kept separately before it is replaced |
| "Automatic backup failed" notice | Check that the backup folder (USB, NAS) is connected. The reason appears on the Settings → Backup tab |

<!-- standard-only -->
If that doesn't help, describe the problem and the version (Help → Info) in [Issues](https://github.com/littlemadoros/Wiring-Diagram-OOS/issues). Please remove site information before posting.
<!-- /standard-only -->
<!-- pro-only
If that doesn't help, send the problem and the version (Help → Info) to [littlemadoros@makerjeju.com](mailto:littlemadoros@makerjeju.com).
-->

<!-- repo-only -->
## Retaking the manual screenshots

The manual screenshots are taken by a script. Retake them when the screens change.

```bash
npx vite build
xvfb-run -a -s "-screen 0 1920x1200x24" npx electron --no-sandbox tools/manual-shots                  # Korean → docs/manual/images
SHOTS_LANG=en xvfb-run -a -s "-screen 0 1920x1200x24" npx electron --no-sandbox tools/manual-shots    # English → docs/manual/en/images
```

On Windows, run `npx electron tools/manual-shots` without `xvfb-run …` (set `SHOTS_LANG=en` for English). `pdfpage-*.png` are made by the script exporting a PDF and converting it with `pdftoppm` (poppler-utils). The Korean `24-english.png` is taken by the screen test `tests/e2e/e2e29`.

The manual inside the program (Help → User manual) is generated from these Markdown files at build time by `tools/manual.mjs`. Text wrapped in `repo-only` comments appears only on GitHub. Both languages must have the same chapters, and broken links, anchors or images stop the build.
<!-- /repo-only -->
