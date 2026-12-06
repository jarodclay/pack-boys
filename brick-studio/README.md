# Brick Studio (PACK BOYS)

Turn a photo, a description or a scene file into a buildable brick model with:

- a step-by-step instruction booklet (cover, numbered bag pages, steps with a parts callout, sub-builds, finished model, parts index), saved as a PDF;
- pieces sorted into numbered bags in build order, with a sorting checklist and printable bag labels;
- a full parts list with part images, a BrickLink wanted list, CSV spreadsheets and an LDraw `.ldr` model for BrickLink Studio, LDCad or LeoCAD;
- an interactive 3D model you can turn and play back step by step.

Fan-designed and unofficial: not affiliated with, sponsored or endorsed by the LEGO Group or any film, TV or landmark rights holder.

## Ways to make a set

| Mode | What happens | Needs Claude |
| --- | --- | --- |
| From a photo | Claude studies the picture and writes a scene design; the engine turns it into real bricks | yes |
| Describe a scene | Same, from words | yes |
| Photo mosaic | The photo is matched to brick colours and built as 1 × 1 tiles on 16 × 16 plates | no |
| Import a scene file | Paste a scene JSON (from the Files tab or written by hand) | no |

Inside Claude (the published artifact) the design step uses the viewer's own Claude account. Run elsewhere, it can use an Anthropic API key entered in Settings; the key stays in that browser.

Thirteen built-in starter sets show what the engine can do, led by the Hexapod Desert Strider: an original six-legged walker of about 1,000 pieces in seven bags, with each leg as its own sub-build. Your own sets are kept in your browser.

## How it works

```
photo / text ──► Claude ──► scene spec (JSON) ──► compile ──► voxels + direct parts
                                                     │
                       brick packer (interlocking bond, real part sizes)
                                                     │
                     step planner (layers, sub-builds) ──► bag planner
                                                     │
          three.js renderer ──► booklet pages ──► PDF · parts · bags · LDraw · BrickLink
```

- `src/engine/compile.js`: scene elements (buildings, towers, roofs, domes, hills, water, trees, lamps, fences, voxel sculptures and more) to voxels and parts.
- `src/engine/builder.js`: voxel grid and the greedy brick packer (prefers large parts, staggers seams, normalises brick courses).
- `src/engine/steps.js`: build steps, sub-assemblies with callouts, numbered bags.
- `src/render/*`: part geometry, instruction renderer (outlined, booklet style), 3D viewer.
- `src/booklet/pages.js`: A4 landscape instruction pages.
- `src/export/exports.js`: CSV, BrickLink XML, LDraw, zip, PDFs.
- `src/ai/designer.js`: the prompt and scene-spec reference Claude designs against.
- `src/scenes/library.js`, `src/scenes/walker.js`: built-in starter sets.

## Develop

```
npm install
npm run dev      # http://127.0.0.1:5173
npm run build    # dist/index.html, one self-contained file
```

`test/library.html` renders box art for every built-in set; `test/pages.html` renders sample booklet pages.

## Known limits

- Part and colour IDs for BrickLink and LDraw are best-effort; check slope rotations and door offsets in Studio before ordering.
- The engine does not yet check every piece for physical connection; designs from Claude are compiled as written.
- Models are built from the shapes the engine knows (bricks, plates, tiles, slopes, round parts, cones, arches, windows, doors, fences). Special printed or moulded pieces are not used.
