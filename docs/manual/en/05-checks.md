# 5. Checks and signal tracing

<!-- repo-only -->
[← Devices and connectors](04-devices.md) · [Contents](README.md) · [Next: Layout and annotation →](06-layout.md)
<!-- /repo-only -->

## Power · check tab

The **Power · check** tab at the bottom checks the drawing using the values you entered. Clicking an item selects that device or cable.

![Power · check tab](images/21-check.png)

| Level | What is checked |
|---|---|
| Error | AC/DC mismatch, voltage mismatch, power port connected to a signal port, overload, fuse or breaker rating exceeded, cable rated current exceeded. In the drawing, cables get ⚡ and devices a red outline |
| Warning | Over 80% of the rating, protection larger than the supply rating, frequency mismatch, earth resistance over 100 Ω, pin errors in pinouts or wiring tables |
| Info | Consumption current not entered, no grounding information on an AC device |

- **Load calculation**: loads are added up along chains such as distribution board → PDU → device. AC→DC power supplies are converted by power (85% efficiency). When only power (W) is entered, the current is estimated and marked "estimated".
- **Signal converters**: devices whose input and output signals differ are listed together.
- Power that runs through terminal blocks is left out of the voltage and load calculation and is reported as info on the check tab.
- Connectors or pins missing from a harness, no internal wiring, harness connectors without cables, three or more wires on one side of a terminal, and jumper terminal numbers out of range also appear here.

The more values you enter, the more accurate the checks. Enter voltage and current of power ports in the [port details](04-devices.md#port-details). Built-in devices (sensors, readers and so on) come with typical values.

## Device list tab

Shows all devices, quantity per model and power totals, and exports them to CSV. The number of devices without power values is shown too.

## Patch bays

A patch panel is a device whose rear (input) and front (output) with the same number are paired. Signal path highlight and patch paths follow these pairs.

- **Place**: HDMI patch panel, SDI patch bay or LAN patch panel from the **Patch** group in the device list. Any other device behaves the same way when you turn on **Patch panel** in its properties.
- **Connect**: source device → panel rear n, panel front n → destination device.
- **Patch paths tab**: source → panels passed through (numbers) → destination, cable numbers and total length. Paths that end at a panel are shown separately.
- **Tidy A/B numbers** (or **Edit → Tidy patch cable numbers**): renames the cables of one path as `C-010-A → C-010-B → C-010-C`. The first cable's number is the base.

## Pinout · wiring tab

Shows pinouts and wiring tables at a glance. The **Far end** column shows which pin of which device each pin reaches, following cable wiring tables, harness wiring and terminal blocks (for example `Distribution board CB1-L → X1:1 → Power supply AC IN-L`).

- Cables without a wiring table are followed pin number to pin number and marked with `*`.
- Paths up to a port without a pinout are shown as `-? (no pinout)`.

The CSV and PDF include connector part numbers, far ends and harness wiring.

## Needs on-site check

For a connection drawn from guesswork because there were no documents, turn on **Needs on-site check** in the cable properties. It is drawn as an orange dashed line with a "? … check" label, and the count appears above the cable list. Turn it off once confirmed on site.
