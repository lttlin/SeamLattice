# SeamLattice

Move the edges of a texture to the middle, then inspect the exact pixels that meet when it repeats.

[简体中文](README.zh-CN.md)  ·  [Find the broken horizon ↗](https://lttlin.github.io/SeamLattice/)

![Tile seam inspector](docs/preview.png)

## Find the broken horizon

1. Start with the valley sample in **Half shift**. Choose **Left / right**. The dashed vertical line marks the join.
2. In **Largest gaps**, choose `Y=466–470`. The ring marks the first row in that range. The close-up shows the rightmost pixel at `(799, 466)` beside the leftmost one at `(0, 466)`.
3. Step through the range with **−** and **+**, use the arrow keys in the coordinate field, or type a row number. You can also click a row in the preview. The readout gives both coordinates, the RGBA values (0–255) and the difference.
4. Turn off **Show guides and markers** to follow the horizon through the join. Try **3 × 3 repeat**, then **Mirror** to judge whether the symmetry suits the material.

## Inspect your own tile

Open a local PNG, JPEG or WebP up to 16 MB. Images stay in your browser. If a file cannot be decoded, the previous image and inspection remain available. When you open several images quickly, the most recent request wins.

| Edge pair | Join in a repeat | Position to inspect |
| --- | --- | --- |
| Left / right | Vertical, right edge beside the next left edge | Row Y, counting down |
| Top / bottom | Horizontal, bottom edge above the next top edge | Column X, counting right |

Coordinates start at `(0, 0)` in the upper left of the **working image**, even after shifting or repeating. The half shift uses whole pixels and rounds down for odd dimensions. Images longer than 1,400 pixels on either side are scaled proportionally. Check the dimensions under the preview before transferring coordinates to an editor.

Each direction has its own mean and remembers its selected position. The list shows up to five largest nonzero differences for that direction. Adjacent positions with exactly the same difference share a range. Ties are ordered by position. Selecting a range jumps to its start. A single row or column permits just one comparison across its longer side. A 1 × 1 image has no distinct edges to compare.

### How to read the numbers

For each pair of outermost pixels, SeamLattice composites both pixels on black, then on white. For each background it averages the absolute differences in the three RGB channels and keeps the larger of the two averages. This detects changes in opacity even for black pixels and ignores hidden colors in fully transparent pixels. The direction score averages these pair values on a 0–255 scale.

A smaller score means closer visible edge colors. **Even zero cannot guarantee a continuous pattern.** A line or change in texture just inside the edge may still be visible.

### What is in the PNG?

**Save mirrored PNG** creates a 2 × 2 arrangement of reflected copies of the working image, with twice its width and height. Guides, rings and the close-up stay out of the file. Mirror preview joins each edge to its reflection. It shows the join lines without the position rings, while the measurements and close-up still compare the original opposite edges.

## Languages and privacy

The language menu offers Auto, English, 简体中文, 繁體中文, 日本語, 한국어 and Español. Auto follows the browser's language preferences and falls back to English. Explicit Chinese script tags take precedence over regions. Hong Kong, Macao and Taiwan default to Traditional Chinese.

Switching languages preserves the image, preview and selections. Only a manual choice is saved in local storage under `SeamLattice.language`. Auto removes that preference and follows browser language changes again. With storage unavailable, the selection still works for the current page.

## Run and test

Double-click `index.html` to run offline. No installation, server or external libraries are required.

- With Node.js 22 or newer, run `npm test` for the edge, coordinate and language tests.
- Run `npm run build` to copy the static site to `dist/`.
- Optionally, after building, run `node tests/browser.cjs "<Chrome or Chromium executable>"` with the path to an installed browser. This opens local files in a temporary headless profile, checks mobile and desktop layouts, keyboard controls, language changes, image loading and PNG pixels, then removes the profile.

Inspiration · [storytold/photocraft](https://github.com/storytold/photocraft). The implementation and sample data here are independent.

[Walkthrough](https://lttlin.github.io/tools/seamlattice/) · [MIT](LICENSE)
