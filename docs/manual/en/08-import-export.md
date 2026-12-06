# 8. Import and export

<!-- repo-only -->
[← Drawing vault and projects](07-vault.md) · [Contents](README.md) · [Next: Settings and language →](09-settings.md)
<!-- /repo-only -->

## At a glance

| Format | Menu or button | Contents |
|---|---|---|
| `.wdg` drawing file | To file (Ctrl+Shift+S), Open file (Ctrl+Shift+O) | Pages, devices, cables, racks, notes, backgrounds and all drawing info (JSON) |
| PDF | **Export PDF** (Ctrl+P) | Drawing + title block per page, cable list (+ patch paths), device list, rack layout, power · check, pinout · wiring, terminal diagram. A3 or A4 landscape |
| PNG | **PNG** (Ctrl+E) | Image of the current page |
| SVG | **SVG** | Vector of the current page. Text stays editable in Illustrator or Inkscape |
| DXF | **DXF** | The current page for AutoCAD and other CAD programs |
| CSV | **Export CSV (Excel)** on the bottom lists | The list on the current tab. Korean text displays correctly in Excel |
| CSV → drawing | File → **Create drawing from cable list CSV...** | Creates devices and cables automatically from an Excel cable list |

Outputs carry no program logo or maker credit. The title block holds only what you entered in Drawing info.

## PDF

![First PDF page](images/pdfpage-1.png)

Enter what goes into the PDF title block in **Drawing info** on the right, with nothing selected: project, drawing number, revision, site, author, PDF paper (A3 or A4 landscape). If you have issued revisions, a revision table is added ([issuing revisions](07-vault.md#issuing-revisions)).

List pages follow the drawing pages.

![PDF cable list page](images/pdfpage-4.png)

## DXF (AutoCAD)

**DXF** on the toolbar or **File → Export as DXF (AutoCAD)...** saves the current page as DXF (R12) that opens in AutoCAD, BricsCAD, DraftSight and LibreCAD.

| Layer | Contents |
|---|---|
| WD_DEVICE | Device boxes, dividers, port dots |
| WD_DEVICE_TEXT | Device names, models, locations, port names |
| WD_CABLE | Cable lines (signal colors; LAN and others dashed) |
| WD_CABLE_LABEL | Cable numbers and lengths |
| WD_NOTE | Note shapes and safety symbols |

- Korean and other non-ASCII text is written in AutoCAD Unicode notation and shows as is; the text style uses Malgun Gothic. On PCs without Malgun Gothic, the CAD program substitutes a font.
- On a page without a scale, 1 unit = one grid unit at 100% zoom. SCALE it in CAD as needed.
- A page with a [scale set](06-layout.md#setting-the-scale) is exported at **real size in mm**.
- Real photos and background images are not included in DXF (you are told how many were left out). Pages are exported one at a time.

## Creating a drawing from CSV

Save the cable list you kept in Excel as CSV and import it: devices, ports and cables are created automatically and laid out on a new page. **File → Create drawing from cable list CSV...**

![A drawing made from CSV](images/23-csv.png)

| Column | Required | Example | Description |
|---|---|---|---|
| From device | Required | Slot server | An existing device with the same name is reused |
| From port | Required | HDMI OUT 1 | Missing ports are added automatically |
| To device | Required | DID controller | |
| To port | Required | HDMI IN 1 | If the input port already has a cable, the row is skipped |
| Cable No. | Optional | C-001, K-1 | Assigned automatically if missing or duplicated |
| Signal | Optional | HDMI, SDI, LAN, fiber | Guessed from the port name if missing; otherwise HDMI |
| Cable type | Optional | CAT6 | |
| From connector, To connector | Optional | HDMI-A, BNC | The signal's default connector if missing |
| Length (m) | Optional | 12 | "12m" works too; only the number is read |
| Remarks | Optional | Behind rack | |

- Both Excel's default CSV encoding (CP949 for Korean Windows) and UTF-8 are read, and comma or tab separators are detected.
- Column names work in English and Korean (for example `출발 장비` for From device).
- A cable list CSV exported from this program can be imported again as is.
- Skipped rows are listed afterwards with their row numbers and reasons.

Example files in the repository: [`cable-list-example.csv`](../../../cable-list-example.csv) (English, UTF-8) and [`케이블목록-예시.csv`](../../../케이블목록-예시.csv) (Korean, CP949)

## Exchanging with other PCs

| What | How |
|---|---|
| One drawing | `.wdg` file (Ctrl+Shift+S → Ctrl+Shift+O on the receiving PC) |
| Device library and connectors | [Library bundle (.wdlib)](04-devices.md#device-library-bundle-wdlib) |
| The whole vault | [Vault backup](07-vault.md#backup) |
| Settings | Copy `settings.json` from the data folder shown on Settings → Info |

## Safe saving and recovery

- Files are written to a temporary file first and then swapped in, so an error while saving never damages the existing file.
- If the program closes unexpectedly, your last working state is recovered at the next start.
