# Wildcat Baseball Earrings

Five dangle earrings in the school colors: maroon, white, black, and gray.

![all five designs](previews/all_designs.png)

| # | Design | Size (W × H) | Weight (PLA) | What it is |
|---|---|---|---|---|
| 1 | **Roaring Wildcat** | 34 × 40 mm | 1.9 g | The school logo, traced detail for detail from the image |
| 2 | **Clawed Baseball** | 30 × 33 mm | 1.8 g | A baseball with three wildcat claw slashes cut all the way through |
| 3 | **Wildcat Paw** | 30 × 30 mm | 1.5 g | A paw print whose main pad is a baseball |
| 4 | **Crossed Bats** | 27 × 35 mm | 1.3 g | Two maroon bats with a baseball resting between them |
| 5 | **Baseball Heart** | 30 × 28 mm | 1.5 g | A heart-shaped baseball with maroon stitches |

All five are 2.6 mm thick at the center and 1.4 mm thick at the edge. Each has a
gray tab at the top with a 1.6 mm hole for the 4 mm jump rings. The tab sits
directly above the earring's balance point, so the earring hangs straight.

Each design has a close-up in [`previews/`](previews/) showing the multi-color
version, a tilted view of the relief, and a single-color print.

The Roaring Wildcat keeps every detail of the logo: the eye and brow, the
lower eyelid, the snout and mouth lines, the tongue, the teeth and the gray fur
shading. Lines too fine to print as drawn are thickened just enough to print
(to 0.36 mm), and the outlines are smoothed. Here it is next to the logo, at
the same scale:

![the logo next to the earring](previews/1_roaring_wildcat_vs_logo.png)

## Which file to print

Each design has its own folder, and each folder holds the same kinds of file:

| Your printer | File | How |
|---|---|---|
| Multi-color (Bambu AMS, Prusa MMU, Creality CFS, tool changer) | `<design>_pair.3mf` | Opens as a pair of earrings, with 4 parts each. Give each part the filament it is named after: **Gray**, **Black**, **Maroon**, **White**. |
| Multi-color, using STLs | `parts/<design>_gray.stl`, `_black.stl`, `_maroon.stl`, `_white.stl` | Load all four at once. When the slicer asks whether to load them as one object with multiple parts, choose **Yes**. Then give each part its color. This loads one earring, so make a copy for the second. |
| Single nozzle, 4 colors by filament swaps | `<design>_single_color.stl` | See [Colors without a multi-color printer](#colors-without-a-multi-color-printer). |
| Single color | `<design>_single_color.stl` | The design is raised in steps, so it still shows up in one color. Pick a color like maroon or silver, and touch up with paint pens if you like. Print two. |

In the `.3mf`, earring **B** is a mirror image of earring **A**. For designs 1 and 2,
that means the cats face opposite ways. Put **A** on her left ear and **B** on her
right, and both wildcats roar toward her face. Swap them to have the cats roar
outward. Designs 3, 4, and 5 are symmetric, so A and B are the same.

In the multi-color version, every color runs the full thickness of the earring.
The back therefore shows the same design, mirrored, which suits an earring that
can turn around.

## Colors without a multi-color printer

Every color sits at its own height. That means a single-nozzle printer can print
all four colors from `<design>_single_color.stl` by changing filament three times:

| Start with | Change to **black** at | Change to **maroon** at | Change to **white** at |
|---|---|---|---|
| Gray | 1.4 mm | 1.8 mm | 2.2 mm |

In Bambu Studio, OrcaSlicer, or PrusaSlicer, open the layer preview, select the first
layer *above* each height, and add a color change (M600 / filament change) there.
Use a layer height of **0.2 mm**, **0.1 mm** or **0.08 mm**, so that the color changes
land exactly on layer boundaries.

The front comes out in full color. Two things differ from the multi-color print:
the back and the lower edge are gray, and the gray fur shading inside the
wildcat's head prints white.

## Print settings

- Lay them flat, back side down. They load that way. No supports.
- Layer height: 0.2 mm is fine. 0.1 mm or 0.08 mm makes the small logo
  details sharper.
- A 0.4 mm nozzle is fine. In designs 2–5 every color stripe is at least
  0.45 mm wide. The Roaring Wildcat's finest lines (eyelid, brow, snout and
  mouth lines) are 0.36 mm, a bit under the nozzle width. To print them, set
  the wall generator to **Arachne**: in Bambu Studio and OrcaSlicer it is
  *Quality → Wall generator*, and in PrusaSlicer it is *Print Settings →
  Layers and perimeters → Perimeter generator*. Check the logo's lines in the
  slicer's preview before printing.
- PLA or PETG. Print both earrings on one plate.
- If the 1.6 mm hole prints a little tight, clear it with a needle or a
  1.5 mm drill bit turned by hand.

## Putting them together

1. Open a jump ring by twisting the ends apart sideways (front-to-back). Don't
   pull the ends apart, because that bends the ring out of round.
2. Thread the ring through the earring's hole and the loop at the bottom of
   the ear wire. Twist the ring closed.
3. Push a clear rubber back onto the ear wire once it's in her ear.

**To make them face forward:** with **one** jump ring, a flat earring ends up
turned sideways to her face. That is just how the links line up. For a
forward-facing earring, either:

- use **two** jump rings linked together, or
- skip the jump ring and hang the earring straight from the ear wire's own
  loop: open the loop sideways, slip it through the hole, and close it.

## Changing the designs

All sizes are in the **PARAMETERS** block at the top of `make_wildcat_earrings.py`:

- `LOGO_HEIGHT`, `BALL_DIAMETER`, `PAW_PAD`, `BAT_LENGTH`, `HEART_WIDTH` set the size of each design.
- `HOLE_DIAMETER` and `TAB_WALL` set the jump-ring hole.
- `HEIGHTS` sets each color's height. `MIN_FEATURE` sets the thinnest stripe that is kept.
- `LOGO_MIN_LINE` sets how thick the logo's finest lines are made. Raise it to
  0.45 if your slicer drops them, at the cost of slightly bolder lines.

To resize, prefer changing the size in the script over scaling in the slicer.
If you do scale in the slicer, scale only X and Y, keep Z at 100%, and stay
above about 80%, or the hole and the thin logo stripes get too small.

To rebuild:

```bash
pip install numpy scipy shapely scikit-image pillow trimesh opencv-python-headless
```

```bash
python3 make_wildcat_earrings.py
```

```bash
python3 render_previews.py
```

`wildcat_logo.png` is the logo the first design is traced from. Swap in a
different image to trace a different logo.
