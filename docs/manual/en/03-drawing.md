# 3. Drawing a diagram

<!-- repo-only -->
[← The screen](02-screen.md) · [Contents](README.md) · [Next: Devices and connectors →](04-devices.md)
<!-- /repo-only -->

The basics: place devices, then drag from an output port to an input port to connect a cable.

## Placing devices

- Drag a device from the device list on the left onto the drawing.
- Or **double-click** an empty area of the drawing, or press **Ctrl+K**, to open quick add. Search by name, model or category and press Enter to place the device there.

![Quick add](images/02-quickadd.png)

## Device properties

Click a device to see its properties on the right.

![Device properties](images/03-device-props.png)

| Item | Description |
|---|---|
| Name, model | Shown in the header of the device box |
| Replace… | Changes the device to another model. Cables stay on ports with the same name (or, if there is none, the port with the same signal and position) |
| ◆ Register as spec… | Registers this device as a model in the [device library](04-devices.md#device-library) |
| Location, page | The location text appears in the box; changing the page moves the device to that page |
| Patch panel | A device whose inputs and outputs with the same number are paired ([patch bays](05-checks.md#patch-bays)) |
| Ports | Direction (IN · OUT · IO◀ · IO▶), name and signal. Add with **+ Input / + Output**, delete with ×, open [details](04-devices.md#port-details) with ⋯ |
| Real port layout | Place ports on a photo of the device ([real port layout](04-devices.md#real-port-layout)) |
| Grounding, branch harness, terminal block | [Electrical items](04-devices.md) |
| Asset info | Asset No., serial, IP address, power (W), part No., firmware |
| Rack position | Rack, start U, height U ([rack layout](06-layout.md#rack-layout)) |
| ★ Save to library | Saves this device's setup to the device library |

Port directions:

- **IN** input — dot on the left of the box
- **OUT** output — dot on the right of the box
- **IO◀ / IO▶** bidirectional — for connections without a direction, such as USB, LAN or harnesses. The dot appears on the left / right

## Connecting cables

Drag the output dot on the right of a device onto the input dot on the left of another device to create a cable. Cable numbers (`C-001`, `C-002` …) are assigned automatically.

- Only matching signals connect.
- Input and IO ports take one cable each. An output port can feed several cables (DC distribution, for example).
- With **Allow connecting different signals** on in the legend, you can also connect different signals such as HDMI → SDI. Such cables are drawn dashed with ⚠ and "converter needed", and their count appears in the bottom list.
- Devices shown as icon or compact open up briefly when you drag a cable over them, so you can drop it on the port you want.

## Cable properties

Click a cable (the line or its number label) to see its properties on the right.

![Cable properties](images/05-cable-props.png)

| Item | Description |
|---|---|
| Cable No. | Assigned automatically; you can change it |
| Length (m) | A number here counts toward the length totals per signal. Values marked "≈" are [lengths estimated from the scale](06-layout.md#estimating-cable-lengths) |
| Cable type | Pick from the list for the signal or type your own (CAT6, active optical HDMI (AOC) and so on) |
| From / to connector | Taken from the port connectors automatically |
| Wire size, rated current | Used by the [power check](05-checks.md#power--check-tab) |
| Wiring table | From pin → to pin ([wiring table](04-devices.md#cable-wiring-table)) |
| Remarks | Cable route, label position and so on |
| Needs on-site check | For connections drawn from guesswork, not from documents. Drawn as an orange dashed line with "?", and the CSV gets an "On-site check" column |

## Signal path highlight

When you select one device, only the signal paths coming into it and going out of it stay visible; everything else fades. When something fails you can see at once "where does the signal on this screen come from". Turn it on and off with **Highlight signal path** in the legend.

![Signal path highlight](images/03-device-selected.png)

Paths continue through patch panels and adapters. A cable that is bidirectional (IO) at both ends has no known direction, so the highlight stops one step further.

## Editing

| Action | How | Notes |
|---|---|---|
| Undo / redo | Ctrl+Z / Ctrl+Y | Up to 100 steps. A drag or a run of typing counts as one step |
| Select several | Shift+click, Shift+drag, Ctrl+A | Move, delete or duplicate together |
| Copy, cut, paste | Ctrl+C / X / V | The selected devices and the cables between them. Pasted cables get new numbers |
| Duplicate | Ctrl+D | Copy + paste |
| Delete | Delete | Deleting a device also deletes its cables |
| Auto layout | Ctrl+Shift+L | Rearranges the current page so signals flow from left to right |

While the cursor is in a text field, Ctrl+Z, C and V edit the text.

## Multiple pages

A drawing can have several sheets (pages), and cables that run between pages are kept as they are. For example, an "Equipment room" page and a "Main hall video wall" page.

![A drawing with several pages](images/19-kvm.png)

- **Add a page**: **+ Page** in the page tabs below the drawing
- **Rename**: double-click the tab
- **Delete**: × on the current tab — the devices and cables on that page are deleted too
- **Move between pages**: Ctrl+PageDown / Ctrl+PageUp
- **Move devices to another page**: change "Page" in the device properties. For several devices, use "Move selected devices to a page". Cables stay connected.

A cable that continues on another page is shown as a dashed box (**→ page · device · port**). Clicking the box jumps to that page and selects the device at the other end. In the cable list, [page name] is added next to the device name.
