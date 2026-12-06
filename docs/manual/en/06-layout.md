# 6. Layout and annotation

<!-- repo-only -->
[← Checks and signal tracing](05-checks.md) · [Contents](README.md) · [Next: Drawing vault and projects →](07-vault.md)
<!-- /repo-only -->

## Rack layout

Switch with **Rack layout** (Ctrl+2) on the toolbar. Go back with **Wiring diagram** (Ctrl+1).

![Rack layout](images/07-rack.png)

1. Create a rack with **Add rack** and set its name, location and height (42U by default).
2. Drag devices from "Devices not in a rack" on the left onto the U slots you want. Green means the spot is free; red means it overlaps another device or runs outside the rack.
3. Drag devices inside a rack to move them; drag one onto the list on the left to take it out of the rack.

You can also enter rack, start U and height U directly under "Rack position" in the device properties. If you choose only the rack, the device goes into the first free spot from the top. Racked devices show their position in the wiring diagram too, like "▤ Rack1 U34–35", and the PDF gets a rack layout page.

## Zone boxes

Boxes that group devices visually, such as a cabinet, a logic box or an equipment room. **Zone** on the toolbar, or **View → Add zone box**.

- Drag a box to move it; with it selected, drag a corner to resize.
- Change its name and color on the right.
- Moving a box does not move the devices inside it.

## Notes

Put explanatory text, callouts, arrows, shapes, safety symbols and photos on the drawing. Notes have no ports or connections, so they are not part of the device list, cable list or electrical checks.

<img src="images/18-note-menu.png" alt="Notes menu" width="240">

| Kind | Use |
|---|---|
| Text box | Multi-line explanations such as work order or cautions |
| Callout | A note pointing at a device (tail up, down, left or right) |
| Arrow · line | Pointing, dividers. Enter an angle (quick buttons for 0, 45, 90°) |
| Rectangle · rounded rectangle · circle | Marking areas, highlight circles. They sit behind devices by default |
| 15 symbols | Warning, electric shock, hot surface, static, ground, protective earth (PE), fuse, breaker, power, lock (LOTO), prohibited, information, OK, faulty, check point |
| Image | Site photos, layout sketches (reduced automatically when saved) |

- Pick one from **Notes ▾** on the toolbar and it is placed in the middle of the screen. Drag it to move; drag a corner to resize.
- On the right, change the text, font size, line and text color, fill, dashes, stacking order (above / below devices), position and size.
- **Duplicate** makes another one; Delete removes it.
- Notes are saved per page and appear in PNG, SVG, PDF and DXF.

## Background images and scale

Each page can have one floor plan, layout drawing, site photo or cabinet drawing under the devices, so you can place devices where they really are.

<img src="images/17-bg-menu.png" alt="Background menu" width="320">

### Adding a background

1. Choose a PDF, PNG or JPG with **Background ▾ → Insert drawing or image…** on the toolbar. For a PDF with several pages, pick the page from the thumbnails.
2. Size and position are set automatically so all devices on the page fit. Drag an empty area to move it and drag a corner to resize (keeping the aspect ratio).
3. In **Background ▾**, choose opacity (10–100%) and grayscale. Grayscale at around 40% is recommended so colored cables stand out.
4. Finally, turn on **Lock**. A locked background ignores clicks and drags, so placing and connecting devices on top of it works as usual.

| Button | What it does |
|---|---|
| Fit to devices | Fits it to the current extent of the devices again |
| Actual size | 1 image pixel = 1 drawing unit |
| Another image… | Swaps the image, keeping the current position and width |
| Remove background | Can be undone with Ctrl+Z |

The background always stays under devices, cables and zones, and appears in PNG, SVG and PDF. The image is stored inside the drawing file, reduced to at most 4000 pixels on the long side.

### Setting the scale

**Background ▾ → Set scale…** → click two points on the background whose distance you know (between columns, a door width) and enter the real distance. Holding Shift keeps the line straight horizontally or vertically. For a PDF background, entering just the **drawing scale 1:N** (for example 1:100) is enough.

With a scale set, a scale bar appears at the bottom left. Resizing the background keeps real sizes (the scale follows). Swapping in another image means setting the scale again.

### Estimating cable lengths

On a page with a scale, **Background ▾ → Estimate cable lengths** fills in the lengths of cables between devices on the same page.

- Estimated length = horizontal + vertical distance between the two devices × scale + slack (1 m by default), rounded up to 0.5 m. It assumes cables run along walls and ceilings with corners.
- By default only cables without a length are filled. With **Also overwrite lengths already entered** on, all of them change.
- Estimated values get `≈` in the drawing labels and the cable list; the mark disappears when you edit the length by hand. Ctrl+Z undoes it.

DXF from a page with a scale is exported at real size in mm ([DXF](08-import-export.md#dxf-autocad)).

## Device display size

With many devices on a floor plan, the port lists make the boxes overlap. Use **Device display: All / Compact / Icon** at the right of the legend to show them smaller.

| Display | Looks like | Use |
|---|---|---|
| All | Every port (default) | Wiring work |
| Compact | Only ports with cables + "Unused ports N" | Tidying a finished drawing |
| Icon | A small chip with only the name; cables attach to its sides | Floor plans, table layouts |

![Icon display](images/22-icon-mode.png)

- With devices selected it applies to them; with nothing selected, to every device on this page.
- Selecting a compact or icon device opens all its ports.
- The display size is saved in the drawing and appears in outputs as shown. Use it per page: icons on a floor plan page, all ports on a wiring page.

## Arrange tools

When two or more devices are selected, arrange tools appear below the drawing.

- **Align**: left, horizontal centers, right, top, vertical centers, bottom
- **Distribute**: horizontally or vertically (three or more devices; the two outermost stay put)
- **Line up**: one horizontal row, one vertical column, grid, upper half-round, lower half-round, circle. Half-rounds place devices starting from the left, like table seats. Roughly place the devices in the area you want, then press it to fit them into that area.

Everything can be undone with Ctrl+Z.
