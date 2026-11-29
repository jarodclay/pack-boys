# Wildcat Earrings (4 colors)

Dangle earrings of the West Lake wildcat mascot. The design uses exactly 4 colors,
one per toolhead on a Snapmaker U1.

![preview](preview.png)

**Size:** 32 × 41 mm and 2 mm thick, about 1.8 g each in PLA. A gray loop on the tall
ear has a 1.8 mm hole for a jump ring. The pair is one earring in the logo's
orientation plus a mirrored copy.

## Colors and toolheads

| Tool | Part name | Filament |
|---|---|---|
| 1 | `1 - Gray` | Light gray or silver (outline, loop, and the gray fur accents) |
| 2 | `2 - Black` | Black |
| 3 | `3 - Maroon` | Maroon (a burgundy or wine red works) |
| 4 | `4 - White` | White |

## Which file to print

| File | What it is |
|---|---|
| `wildcat_earrings_two_sided.3mf` | **Recommended.** The colors go all the way through, so the cat looks right from the front and the back. This helps because earrings spin when you wear them. A toolchanger like the U1 doesn't flush filament between colors, so this costs only some tool-change time. |
| `wildcat_earrings_one_sided.3mf` | The colors are only in the top 0.6 mm, over a gray back. This means fewer tool changes and a faster print, but the back is plain gray. |
| `stl/wildcat_1_gray.stl` … `wildcat_4_white.stl` | One two-sided earring with one STL per color, for other slicers. Load all four at once and choose **Yes** to load them as a single object with multiple parts. Mirror a copy to get the second earring. |

## Setting it up in Snapmaker Orca

1. Open the 3MF. It loads as two objects, **Wildcat Earring Left** and **Right**. Each one has four parts named `1 - Gray`, `2 - Black`, `3 - Maroon` and `4 - White`.
2. In the filament list, set filaments 1–4 to the colors in the table above, so they match what is loaded in each toolhead.
3. Expand each object in the object list and give each part the filament whose number starts its name. To do that, right-click the part and choose **Change filament**, or select it and press the number key. The 3MF doesn't save filament assignments, so every part starts on filament 1.
4. Slice. The preview should match the picture above.

## Print settings

- The earrings load lying flat, so no supports are needed.
- A layer height of 0.2 mm is fine because all the detail is in the outline, not in height. For the one-sided file, 0.12–0.16 mm gives the colored face more layers.
- Use the default 0.4 mm nozzles. The thinnest whisker tips are about 0.3 mm wide, and Orca prints them as single thin lines.
- For the one-sided file, turning on **ironing** for the top surface makes the colored face smoother.
- PLA works well. For a smooth back, print on a smooth PEI plate. For a matte back, use a textured one.

## Hardware

- 2 ear wires (fish hooks or lever-backs)
- 2 jump rings, 4–6 mm outer diameter with 0.7–0.8 mm wire, to pass through the 1.8 mm hole

The loop sits on the tall ear and points away from the earring's center of mass. As a
result, it hangs almost upright, with a lean of about 5°.

## Changing it

- **Scale in the slicer:** 120% gives a 39 × 49 mm earring with sharper whiskers. 85% gives a 27 × 35 mm earring. The hole scales with the earring, so don't go below about 80%.
- **Change one setting:** edit the numbers at the top of `make_wildcat_earrings.py` (`CAT_HEIGHT`, `THICKNESS`, `LOOP_HOLE_D`, `FACE_DEPTH` and so on), then rebuild. `logo_source.webp` is the logo the script traces.

  ```bash
  pip install numpy pillow scipy opencv-python-headless shapely trimesh manifold3d
  ```

  ```bash
  python3 make_wildcat_earrings.py
  ```
