# Brick Studio (PACK BOYS)

Turn a photo, a description or a scene file into a buildable brick model with:

- a step-by-step instruction booklet (cover, numbered bag pages, steps with a parts callout, sub-builds, finished model, parts index), saved as a PDF;
- pieces sorted into numbered bags in build order, with a sorting checklist and printable bag labels;
- a full parts list with part images, a BrickLink wanted list, CSV spreadsheets and an LDraw `.ldr` model for BrickLink Studio, LDCad or LeoCAD;
- a 3D build on a turntable you can spin a full 360 degrees, played back piece by piece like a stop-motion film, page by page through the booklet;
- a build check that confirms every piece clips onto the model as it goes down, with a physics simulation of the build and the finished model.

Fan-designed and unofficial: not affiliated with, sponsored or endorsed by the LEGO Group or any film, TV or landmark rights holder.

## Ways to make a set

| Mode | What happens | Needs Claude |
| --- | --- | --- |
| From a photo | Claude studies the picture and writes a scene design; the engine turns it into real bricks | yes |
| Describe a scene | Same, from words | yes |
| Photo mosaic | The photo is matched to brick colours and built as 1 × 1 tiles on 16 × 16 plates | no |
| Import a scene file | Paste a scene JSON (from the Files tab or written by hand) | no |

Inside Claude (the published artifact) the design step uses the viewer's own Claude account. Run elsewhere, it can use an Anthropic API key entered in Settings; the key stays in that browser.

Thirteen built-in starter sets show what the engine can do, led by the Hexapod Desert Strider: a six-legged walker of about 1,000 pieces in seven bags, with each leg as its own sub-build. Your own sets are kept in your browser.

There is no restriction on subject: Claude is asked to build whatever is described or photographed, from real places to vehicles, characters and settings from film, TV and games, as faithfully as bricks allow.

## How it works

```
photo / text ──► Claude ──► scene spec (JSON) ──► compile ──► voxels + direct parts
                                                     │
                       brick packer (interlocking bond, real part sizes)
                                                     │
                     step planner (layers, sub-builds) ──► bag planner
                                                     │
          three.js renderer ──► booklet pages ──► PDF · parts · bags · LDraw · BrickLink
                                                     │
      build check: studs & sockets ─► piece-by-piece replay ─► clutch loads ─► Rapier physics
```

- `src/engine/compile.js`: scene elements (buildings, towers, roofs, domes, hills, water, trees, lamps, fences, voxel sculptures and more) to voxels and parts.
- `src/engine/builder.js`: voxel grid and the greedy brick packer (prefers large parts, staggers seams, normalises brick courses).
- `src/engine/steps.js`: build steps, sub-assemblies with callouts, numbered bags.
- `src/engine/repair.js`: after packing, re-cuts any piece that would clip onto nothing (and drops tiny loose foliage clumps no cut can save).
- `src/render/*`: part geometry, instruction renderer (outlined, booklet style), the 3D turntable stage (`stage.js`).
- `src/check/*`: the build check (see below).
- `src/booklet/pages.js`: A4 landscape instruction pages.
- `src/export/exports.js`: CSV, BrickLink XML, LDraw, zip, PDFs.
- `src/ai/designer.js`: the prompt and scene-spec reference Claude designs against.
- `src/scenes/library.js`, `src/scenes/walker.js`: built-in starter sets.

## The 3D build

The 3D build tab puts the model on a turntable. Drag sideways to spin it a full 360 degrees (it rolls on a little when you let go), drag up or down to tilt, scroll or pinch to zoom; the arrow keys turn and tilt it too. "Build it" plays the instructions as a stop-motion film at 12 frames a second: each piece drops into place over three frames with a slight hand-placed wobble, step by step, with the booklet page, step, bag and that step's parts shown as it goes. Sub-builds are built in place at the step that attaches them. Step through it page by page with the arrow buttons, scrub to any piece, or jump to the same page in the booklet. It works for every set, mosaics included.

## The build check

Every set, and every design Claude makes, goes through four checks (`src/check/`):

1. **Connections** (`connect.js`, `src/data/studs.js`): every part kind has a map of studs on top and sockets underneath; two pieces are joined where a stud sits in a socket. Glass clips into windows and doors into frames.
2. **Piece by piece**: the instructions are replayed one piece at a time. A piece must clip onto something already built (or the table) when it goes down. Pieces that only lock in at a later step are noted ("hold in place"); pieces that never join the model, and sub-builds that fall apart, are errors.
3. **Clutch loads**: for every joint that is the only link holding part of the model on, the weight hanging off it and its lever arm are compared with what that many studs hold (about 1 N each).
4. **Physics** (`physics.js`, [Rapier](https://rapier.rs)): each group of clipped-together pieces becomes one rigid body, one box per piece, weighted by the piece's mass, on a table under real gravity. The finished model is simulated, and so is every step where something is not yet clipped in (only the loose pieces move there; the model around them is held still, so even a 2,000 piece set takes well under a second). Free-standing models without a display base are also simulated at intervals through the build, to catch a half-built model that tips over. Anything that moves more than 2.4 mm or turns more than 3 degrees is flagged.

The Build check tab shows the verdict and every note, each with "Show in 3D" (the model as it stands at that step, the pieces in red, turned to face you) and a link to the booklet page.

## Develop

```
npm install
npm run dev      # http://127.0.0.1:5173
npm run verify   # the build check on every library set
npm run build    # runs verify first, then writes dist/index.html, one self-contained file
```

`npm run verify` first checks the checker on three small models with a known answer (a balanced column that must pass, an overloaded arm that must topple, a stray brick that must fall), then runs every library set and exits non-zero if any has an error. `--json report.json` writes the full report, `--only <id>` checks one set and `--no-physics` skips the simulation. The same step runs in GitHub Actions on every push that touches `brick-studio/` (`.github/workflows/brick-studio-verify.yml`) and uploads the report.

`test/library.html` renders box art for every built-in set; `test/pages.html` renders sample booklet pages.

## Known limits

- Part and colour IDs for BrickLink and LDraw are best-effort; check slope rotations and door offsets in Studio before ordering.
- The physics pass uses a box per piece and rigid stud joints; how hard a joint can be pulled is judged by the clutch-load estimate, not simulated.
- "Hold in place" notes are real: in a few sets a piece goes down a step or two before the piece that locks it in.
- Models are built from the shapes the engine knows (bricks, plates, tiles, slopes, round parts, cones, arches, windows, doors, fences). Special printed or moulded pieces are not used.
