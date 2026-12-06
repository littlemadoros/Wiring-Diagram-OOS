# 4. Devices and connectors

<!-- repo-only -->
[← Drawing a diagram](03-drawing.md) · [Contents](README.md) · [Next: Checks and signal tracing →](05-checks.md)
<!-- /repo-only -->

## Device library

When you use several units of the same model, register the model once in the library and let the devices in your drawings follow it. If you change the model later, you can choose which placed devices take the change.

Open it from: **Library** on the toolbar, **Library** in the device list, or **File → Device library**.

![Device library](images/11-library.png)

| Group | Items | Copied into devices in the drawing |
|---|---|---|
| Identification | Model code (maker-model, automatic), name, maker, model, part No. | Model, part No. |
| Category | Main category (device list group), sub-category | Main category |
| Connections and electrical | Ports and pinouts, power, grounding, rated voltage, power connector | Ports, power, grounding |
| Physical | Rack U, size (W×H×D), real photo, weight | Rack U, size, photo |
| Purchase | Supplier, unit price, ERP item code, warranty | — |
| Status | In use / discontinued, discontinued date, replacement model | — |
| Documents | Manual location, notes | — |

Device name, location, asset No., serial, IP and rack position stay per device; everything else follows the model.

### Registering

- Select a device in the drawing and press **★ Save to library** or **◆ Register as spec…** — the device is linked to version v1 of the model.
- Or create one in the [Register device](#registering-a-device) window.

Registered models appear in their main category group in the device list and in Ctrl+K quick add.

### Editing and applying changes

- Management items such as purchase, status and documents are edited directly in the library window; the version does not change.
- Items copied into devices, such as ports and pinouts, are changed on a device in the drawing; press **Update spec from this device** to make a new version (v2, v3 …).
- Drawings do not change by themselves. Other devices of the same model show **◆ Update**. In the device properties, **Update to v2…** previews the items that change and the cables that would be disconnected, and lets you choose what to apply. One Ctrl+Z undoes it.
- When ports change, cables move to the port with the same name (or, if there is none, the same signal and position); cables without a match are disconnected.
- If you change a model item directly on a linked device, it is recorded as "changed on this device", and updating the model leaves that item alone (a device modified on site). To go back to the model's values, use **Revert to spec…**.

The ◆ Update mark does not appear in PNG, SVG or PDF output.

### Discontinued and replacement models

When you set a model to **Discontinued** in the library, it disappears from the device list, and drawings containing that model show a "devices of discontinued models" notice. If you set a replacement model, **Replace with replacement model** swaps them in one go. Cables on ports with the same name and signal move across, and Ctrl+Z undoes it.

### Search, bulk edit and CSV

- Search by name, code, maker, model, part No., ERP code or supplier, and filter by main category or status.
- Select several models to change discontinued / in use, main category, sub-category or supplier at once.
- **Export CSV…**: one row per model; opens in Excel. When giving it to an outside company, choose "Export without purchase info (supplier, unit price)".
- **Import CSV…**: finds the same model by model code and updates it, or creates a new model when the code is new. Ports are written like `HDMI Output×2, LAN bidirectional×1` and are used only for new models (so the pinouts of existing models are not lost). You don't need to change the "Version" column.
- **Quantity by model CSV…**: model, maker, model name, part No., quantity and page for the current drawing.

### Opening on another PC

Each PC has its own library. A drawing carries a copy of the model version its devices use, so it looks the same on another PC. To keep the libraries of several PCs in step, use a [library bundle](#device-library-bundle-wdlib).

## Registering a device

A device that is not in the device list can be created right away by listing its ports in the Register device window.

Open it from: **+ Add** in the device list, **File → Register device...**, or **Register new device from this one…** in the device properties.

![Register device](images/12-register.png)

1. Start from a similar built-in device or from an empty device.
2. Enter the device name (required), model, category, part No., power, rack height and icon.
3. In the port table, enter direction, name, signal, connector and quantity. A quantity of 4 numbers the ports like "DI 1–4". Power ports take voltage and current. Buttons such as "+ DC 24V input" and "+ Contact input ×4" add common ports quickly.
4. Check the preview on the right and save. You can also tick "Save, then place one on the drawing".

The device is not saved without a name, or when two ports in the same direction have the same name. Enter details such as pinouts after placing the device, with ⋯ on the port, and then **★ Save to library**.

## Port details

Press **⋯** on a port row to open its details.

![Port details](images/04-port-detail.png)

| For | Fields |
|---|---|
| Every port | Connector, signal format (1080p60, 9600 8N1 and so on), pinout (pin, signal name, wire color; you can paste from Excel) |
| Power ports (Power, DC power) | AC/DC, voltage (a range is allowed: 100–240V), current (output = supply rating, input = consumption), frequency, protection (fuse, breaker, RCD, rating in A, specification). Protection on an input port is the device's main fuse |
| Device | Grounding (protective earth PE, functional, signal, none), location, earth resistance, inspection date |

## Connector library

Open it with **Connector** on the toolbar. For each connector, register the name, maker, housing and terminal part numbers, male/female, pin layout (rows × columns) and pin list (pin, signal, wire color).

![Connector library](images/13-connectors.png)

- Built-in connectors: D-sub 9 RS-232, RJ45 T568B, USB-A, HDMI A, IEC C13/C14, XLR, DC jack, Molex Mini-Fit Jr and Micro-Fit 3.0, JST XH, terminal blocks and more. Check part numbers once against the maker's documents.
- Create your own with **Copy and edit**, or register the current pinout with **Save to library** under the port's ⋯.
- Press **…** next to the connector field in the port details to pick one; its pin list and part numbers go into the port. Pin names you already entered can be kept or overwritten.
- The pinout editor shows a front view of the connector's pin layout (with wire colors) on the right.

## Cable wiring table

In the cable properties, **Edit wiring table…** lets you enter from pin → to pin.

- **Auto-wire by pin name** when both ports have pinouts
- **1:1 straight** fills matching numbers
- Each wire can have its own size and wire number

## Breakout harness

A bundle of wires that splits from one connector to several devices is drawn as a harness device: **Electrical → Branch harness** in the device list, or **This device is a harness** in the device properties.

- Ports = the connectors at the ends of the harness.
- In **Edit harness wiring…**, enter "connector-pin → connector-pin". Using the same pin on several rows makes a branch (splice).

## Terminal blocks

Place **Electrical → Terminal block X1** from the device list. It has two ports, outer side and inner side, and pin = terminal number. Outer terminal n and inner terminal n are the same terminal and are connected.

- In the device properties, enter the terminal block name, terminal count, terminal names and jumpers (for example `1-2; 5-7`).
- Terminal block ports accept any signal and several cables. For a multi-core cable, enter "device pin → terminal number" in its wiring table.
- The **Terminal diagram** tab at the bottom lists, for each terminal, the cables, wire numbers, colors and far-end device pins on the outer and inner sides, plus jumpers. It is output as CSV and PDF (one page per terminal block).

## Automatic wire numbers

**File → Auto-number wires...**, or the button on the Pinout · wiring and Terminal diagram tabs.

| Method | Example | Use |
|---|---|---|
| Cable No.-sequence | C-012-1, C-012-2 (harness H1-1) | Find the wire from the cable at a glance |
| Serial No. | W001, W002 | Numbers unique across the whole drawing |
| Potential No. | Connected wires share a number | Control-panel drawing style (grouped through wiring tables, harnesses, the same terminal and jumpers) |

You can fill only empty fields or renumber everything, and you see a preview before applying. **Label list CSV…** holds the wire number, both end labels (for example `Distribution board CB1-L / X1:1`), color and size, ready for a wire label printer. Cables without a wiring table are not included.

## Real port layout

Place the ports on a photo of the back or front of a device at their real positions, and connect cables right on the photo. This helps when finding connectors on a crowded board on site.

1. Select the device and choose **Insert device photo…** under "Real port layout" in its properties (PNG or JPG).
2. In the editor, pick a port in the list on the right and click its spot on the photo. It moves on to the next port automatically.
3. Drag a misplaced dot to move it, or remove it with ×. Zoom to 150–300% when the ports are close together.
4. Save, and the device in the drawing turns into the photo.

- Drag from a dot on the photo to another device's port to connect a cable. Ports not placed on the photo are listed below it.
- Turning off **Show as photo on canvas** brings back the normal box. Cables stay as they are.
- If port names overlap, set **Port names on photo** to numbers only or hidden.
- The photo is reduced to 1600 px on the long side and saved in the drawing file. Saving to the library saves the photo and port positions too.

## Device library bundle (.wdlib)

Exchange the device library, connectors and My devices as one file. Use it to set up a new PC or to keep the device lists of several PCs in step.

Open it from: **Bundle** in the device list, or **File → Export/import device library bundle (.wdlib)...**

![Library bundle](images/14-bundle.png)

- **Export**: choose what to include and add a note (for example "Head office standard devices v3"). Real photos are included.
- **Import**: after you pick a file, it first shows the date and note, and how many items per kind are added, changed or the same. For changed items, choose "Overwrite with imported" or "Keep current (add new items only)".
- Models are stored as versions, so the new version is added and the current one stays. Devices already in drawings take the change separately with the spec update.
- "3D table types" are Pro edition data. The open edition passes them through unchanged.

## Built-in device groups

| Group | Devices |
|---|---|
| Sources | Media player, Operator PC, Camera |
| PC · peripherals | KVM switch 2-port and 4-port, USB 3.0 → HDMI adapter, USB 3.0 → dual HDMI adapter (DisplayLink), USB hub 4-port, Keyboard · mouse, Touch monitor |
| Convert/split | SDI→HDMI converter, HDMI splitter 1×2, 1×4 and 1×8, HDMI → DP converter, DP → HDMI converter, HDMI → VGA converter |
| Adapters | HDMI extension and right-angle adapters, HDMI ↔ DVI adapters, DP, Mini DP and USB-C → HDMI adapters, USB extension adapter, RJ45 coupler, D-sub 9 adapter, Null modem adapter |
| Transmission | HDBaseT transmitter and receiver |
| Switching | Matrix switcher 4×4, Wall controller |
| Patch | HDMI patch panel, SDI patch bay, LAN patch panel |
| Display | LCD, Preview monitor |
| Casino | Angel Eye shoe, Table game PC, Baccarat result display, Dealer monitor, Table limit display, Automatic card shuffler, Roulette wheel (number recognition), Chip sorter, Slot machine, SMIB |
| Audio | Amplifier, Speaker |
| Network/power | Network switch, Power distribution unit (PDU) |
| Sensors | Door sensor, PIR motion sensor, Temperature/humidity sensor (RS-485), Smoke detector, Vibration/shock sensor, Water leak detector, Current sensor (CT), People counter, Sensor I/O module |
| RFID | UHF RFID reader and antenna, Table RFID reader (HF) and antenna, Chip tray RFID antenna, RFID antenna multiplexer, Desktop RFID reader, Access card reader (Wiegand), Access controller |
| Electrical | Distribution board, AC/DC power supply, DC fuse block, Branch harness, Terminal block X1, Earth bar |

Adapters pass signals straight through: signal paths continue through them, and they are not counted as signal converters. A passive DP → HDMI adapter needs a DP++ capable source; if that doesn't work, use an active converter. DisplayLink adapters need the DisplayLink driver on the PC. Ports and power of the casino devices are typical values, so adjust them to the models on your site and save them to the library.
