# 2. The screen

<!-- repo-only -->
[← Installation and first start](01-install.md) · [Contents](README.md) · [Next: Drawing a diagram →](03-drawing.md)
<!-- /repo-only -->

![The whole screen](images/01-main.png)

| Where | Name | What it does |
|---|---|---|
| Top | Toolbar | Switch views, file, edit and output buttons |
| Below it | Legend | Signal colors used in the drawing, signal path highlight, allow connecting different signals, device display size |
| Left | Device list (palette) | Devices to drag onto the drawing, grouped by category |
| Center | Drawing (canvas) | Devices and cables, with page tabs at the bottom |
| Right | Properties | Information about what you selected; "Drawing info" when nothing is selected |
| Bottom | Bottom lists | Tabs such as Cable list, Device list and Power · check |

## Toolbar

![Toolbar](images/01-toolbar.png)

| Button | What it does |
|---|---|
| Wiring diagram / Rack layout | Switch views (Ctrl+1 / Ctrl+2). The number next to Rack layout is the number of racks |
| New drawing | Empty drawing (Ctrl+N) |
| Vault | [Drawing vault](07-vault.md) (Ctrl+O) |
| Save | Save to the vault as a new version (Ctrl+S) |
| Version | [Version history](07-vault.md#version-history) (Ctrl+H) |
| To file | Export to a `.wdg` file (Ctrl+Shift+S) |
| ↶ ↷ | Undo / redo (Ctrl+Z / Ctrl+Y) |
| Auto layout | Rearrange devices so signals flow left → right (Ctrl+Shift+L) |
| Zone | Add a [zone box](06-layout.md#zone-boxes) |
| Notes ▾ | [Text boxes, callouts, arrows, symbols](06-layout.md#notes) |
| Background ▾ | [Background image or PDF, scale](06-layout.md#background-images-and-scale) |
| Connector | [Connector library](04-devices.md#connector-library) |
| Library | [Device library](04-devices.md#device-library) |
| ⚙ | [Settings](09-settings.md) (Ctrl+,): Device list · General · Backup · Info |
| PNG · SVG · DXF · Export PDF | [Export](08-import-export.md) |

The left end of the toolbar shows the drawing title and whether it is saved. When there are unsaved changes, ● appears in front of the window title, and the program asks whether to save before closing or opening another drawing.

## Device list (left)

Devices are shown in category groups: My devices, Spec, Sources, PC · peripherals, Convert/split, Adapters, Transmission, Switching, Patch, Display, Casino, Audio, Network/power, Sensors, RFID, Electrical.

Buttons at the top:

- **+ Add**: create a new device ([Registering a device](04-devices.md#registering-a-device))
- **Library**: [Device library](04-devices.md#device-library)
- **Bundle**: exchange [library bundles](04-devices.md#device-library-bundle-wdlib)
- **Edit list**: choose which devices appear ([Settings → Device list](09-settings.md#device-list-tab))

## Properties (right)

- With a device selected: **Device properties** — name, model, location, page, ports, electrical and asset information
- With a cable selected: **Cable properties** — number, length, type, connectors, wiring table
- With nothing selected: **Drawing info** — project, drawing number, revision, site, author, PDF paper, how to use, and **Open user manual (F1)**

At the bottom right are the version, credits and the contact email address. Clicking the address opens your mail program.

## Bottom lists

![Bottom lists](images/06-bottom.png)

| Tab | Contents |
|---|---|
| Cable list | Number, signal, type, from, to, length, remarks. Counts and total length per signal at the top |
| Device list | All devices, quantity per model, power totals |
| Power · check | Electrical and signal check results ([chapter 5](05-checks.md#power--check-tab)) |
| Patch paths | Paths through patch panels (when the drawing has patch panels) |
| Pinout · wiring | Pinouts, wiring tables and pin paths (when there are pinouts) |
| Terminal diagram | Connections per terminal block (when there are terminal blocks) |

Clicking a row selects that device or cable in the drawing. **Export CSV (Excel)** at the top right saves the current tab as CSV.

## Collapsing the side bars

To give the drawing more room, collapse the left, right and bottom bars. Click the small handles (‹ › ⌄) at the left edge, the right edge and the bottom center of the drawing; click the "Device", "Properties" or "List" tab left in their place to open them again.

| Action | Shortcut |
|---|---|
| Bottom lists | Ctrl+L |
| Left device list | Ctrl+Shift+[ |
| Right properties | Ctrl+Shift+] |
| Collapse/expand all | Ctrl+Shift+\ |

The collapsed state is remembered on this PC for the next start.

## Moving and zooming

- Drag an empty area to move the drawing. Zoom with the mouse wheel.
- The **+ − ⛶** buttons at the bottom left zoom in, zoom out and fit everything.
- Click the small map (minimap) at the bottom right to move around. You can turn it off in Settings.
