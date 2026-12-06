# Wiring Diagram User Manual

<!-- repo-only -->
**한국어 설명서: [../README.md](../README.md)**
<!-- /repo-only -->

<img src="../../../build/thefinesoft-logo.png" alt="TheFineSoft" width="240">

Wiring Diagram is a desktop program for drawing the signal connections between devices (HDMI, SDI, LAN, power and more) and producing cable lists, device lists, rack layouts and PDF/DXF drawings from them. It needs no server and no internet, so it works as it is on PCs in closed networks.

This manual covers **v1.32**. Changes are listed in the [changelog](../../../CHANGELOG.md).

Inside the program, **Help → User manual** (F1) opens this same manual without internet. Switch between 한국어 and English at the top right.

![Wiring Diagram main screen](images/01-main.png)

## Contents

1. [Installation and first start](01-install.md) — download, install, first run, where data is stored
2. [The screen](02-screen.md) — toolbar, device list, properties, bottom lists, collapsing side bars
3. [Drawing a diagram](03-drawing.md) — placing devices, connecting cables, editing, multiple pages
4. [Devices and connectors](04-devices.md) — device library, registering devices, port details, connectors and pinouts, harnesses, terminal blocks, wire numbers, real port layout
5. [Checks and signal tracing](05-checks.md) — signal paths, power and checks, patch bays, pin paths
6. [Layout and annotation](06-layout.md) — rack layout, zones, notes, backgrounds and scale, device display size, arrange tools
7. [Drawing vault and projects](07-vault.md) — saving and versions, automatic backup and restore, projects, issuing revisions
8. [Import and export](08-import-export.md) — drawings from CSV, PDF, PNG, SVG, DXF, exchanging files
9. [Settings and language](09-settings.md) — device list, new drawing defaults, theme, automatic backup, 한국어/English
10. [Reference](10-reference.md) — keyboard shortcuts, signal types, file format, troubleshooting

## Five-minute walkthrough

1. When the program starts, the example drawing "Main hall video wall wiring diagram" opens. Look around, then press **New drawing** (Ctrl+N).
2. Drag "Media player" and "Matrix switcher 4×4" from the device list on the left onto the drawing.
3. Drag the media player's **HDMI OUT dot on the right** onto the matrix's **HDMI IN dot on the left**. Cable `C-001` appears.
4. Click the cable and enter a length (for example 5) on the right. It shows up in the cable list below right away.
5. **Save** (Ctrl+S) puts the drawing into the drawing vault as version 1.
6. **Export PDF** (Ctrl+P) produces the drawing with a title block and cable list.

## Open edition and Pro edition

<!-- pro-only
The Pro edition is the open edition plus the **3D layout**; see [chapter 11](11-3d.pro.md). It opens drawings made in the open edition as they are, and 3D data is kept when a Pro drawing is opened in the open edition.
-->
<!-- standard-only -->
The open edition has every feature except the 3D layout, which is part of the commercial Pro edition. When you open a drawing made in Pro with the open edition, "3D layout n · Pro" appears at the top, and the 3D data stays intact even if you edit and save the drawing.
<!-- /standard-only -->

## Questions and contributing

<!-- standard-only -->
- Bugs and suggestions: GitHub [Issues](https://github.com/littlemadoros/Wiring-Diagram-OOS/issues)
<!-- /standard-only -->
- Contact: [littlemadoros@makerjeju.com](mailto:littlemadoros@makerjeju.com)
<!-- repo-only -->
- You can improve this manual too. See the [contributing guide](../../../CONTRIBUTING.md#english). Screenshots are retaken with `tools/manual-shots` ([reference](10-reference.md#retaking-the-manual-screenshots)).
<!-- /repo-only -->

<!-- standard-only -->
By TheFineSoft · Planning Littlemadoros · Copyright © 2026 TheFineSoft · Source code [MPL-2.0](../../../LICENSE)
<!-- /standard-only -->
<!-- pro-only
By TheFineSoft · Planning Littlemadoros · Copyright © 2026 TheFineSoft
-->
