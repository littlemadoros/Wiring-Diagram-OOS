# 1. Installation and first start

<!-- repo-only -->
[← Contents](README.md) · [Next: The screen →](02-screen.md)
<!-- /repo-only -->

## Supported systems

<!-- standard-only -->
| Operating system | Files |
|---|---|
| Windows 10 and 11 (64-bit) | `WiringDiagram-<version>-portable.exe` (runs without installing), `WiringDiagram-Setup-<version>.exe` (installer) |
| Ubuntu 22.04 or later (64-bit) | `wiring-diagram_<version>_amd64.deb`, `WiringDiagram-<version>-x86_64.AppImage` |

Download the program from [Releases](https://github.com/littlemadoros/Wiring-Diagram-OOS/releases) on GitHub, or build it yourself as described in [Building from source](#building-from-source). Once downloaded, it runs without internet.
<!-- /standard-only -->
<!-- pro-only
| Operating system | Files |
|---|---|
| Windows 10 and 11 (64-bit) | `WiringDiagram-Pro-<version>-portable.exe` (runs without installing), `WiringDiagram-Pro-Setup-<version>.exe` (installer) |
| Ubuntu 22.04 or later (64-bit) | `wiring-diagram-pro_<version>_amd64.deb`, `WiringDiagram-Pro-<version>-x86_64.AppImage` |

Get the program from your supplier. Once downloaded, it runs without internet. It uses the same data folder as the open edition, so the drawing vault and device library you used there carry straight over.
-->

## Windows

**Portable**: double-click `…-portable.exe` and it starts. It unpacks itself on every start, so starting takes a few seconds. You can carry it on a USB stick.

**Installer**: `…-Setup-….exe` adds the program to the Start menu and lets you open `.wdg` files by double-clicking them.

If "Windows protected your PC" (SmartScreen) appears the first time, choose **More info → Run anyway**. The warning appears because the program is not code-signed.

## Ubuntu

<!-- standard-only -->
```bash
sudo apt install ./wiring-diagram_<version>_amd64.deb
```

Start it from "Wiring Diagram" in the app menu, or with `wiring-diagram` in a terminal. To remove it: `sudo apt remove wiring-diagram`.
<!-- /standard-only -->
<!-- pro-only
```bash
sudo apt install ./wiring-diagram-pro_<version>_amd64.deb
```

Start it from "장비 배선도 Pro" in the app menu, or with `wiring-diagram-pro` in a terminal. It replaces the open edition if that is installed. To remove it: `sudo apt remove wiring-diagram-pro`.
-->

For the AppImage, make it executable (`chmod +x`) and run it. If Korean text shows as boxes (□), install Korean fonts with `sudo apt install fonts-noto-cjk`.

## First start

The first time, the example drawing **"Main hall video wall wiring diagram"** opens. It has 9 devices, 18 cables, 2 pages and 2 racks, which makes it a good place to look around. You can open it again at any time with **File → Open sample drawing**.

The screen starts in Korean. To switch to English, see [Settings → General → Language](09-settings.md#changing-the-language).

## Where data is stored

The drawing vault, device library and settings are stored in the user data folder on the PC ("장비 배선도"). The exact location is shown on the **Settings → Info** tab, where "Open folder" opens it.

| OS | Location (usually) |
|---|---|
| Windows | `%APPDATA%\장비 배선도` |
| Ubuntu | `~/.config/장비 배선도` |

The drawing vault is backed up automatically (by default to `backups` in the data folder). To use a USB or NAS folder instead, see [Vault backup](07-vault.md#backup). To move your device list to another PC, use a [device library bundle](04-devices.md#device-library-bundle-wdlib).

<!-- standard-only -->
## Building from source

Node.js 22 or later is required.

```bash
git clone https://github.com/littlemadoros/Wiring-Diagram-OOS.git
cd Wiring-Diagram-OOS
npm install
npm run dev:desktop    # development mode (code changes apply immediately)
npm run dist:win       # Windows installer + portable → release/
npm run dist:linux     # Ubuntu deb + AppImage → release/
```

Internet is needed only while building. Copy the built program to PCs on the closed network.

`npm run build:single` makes a single file you open in a browser (`dist/index.html`). It is for viewing the screens; file features such as the drawing vault and saving PDFs work only in the desktop program.
<!-- /standard-only -->
