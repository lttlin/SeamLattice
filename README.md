# SeamLattice

Slide a texture in either direction, then inspect the exact pixels that meet when it repeats.

[简体中文](README.zh-CN.md)  ·  [Find the broken horizon ↗](https://lttlin.github.io/SeamLattice/)

![Tile seam inspector](docs/preview.png)

<details>
<summary>View the worked example</summary>

![A valley image shifted left and down with the seam guides and a sampled pixel](docs/practice.png)

</details>

## Find the broken horizon

1. Open the valley sample in **Wrap shift** and choose **Left / right**. It starts at a half shift of X = 400 and Y = 300. The dashed vertical line marks the join.
2. In **Largest gaps**, choose `Y=466–470`. The ring marks the first row in that range. The close-up shows the rightmost pixel at `(799, 466)` beside the leftmost one at `(0, 466)`.
3. Choose **Center pair** below the two colors. Wrap shift places row 466 at the center with offsets X = 400 and Y = −166. **Restore view** brings back your previous preview mode and offsets. Changing the offsets, preview mode, edge pair or image manually clears this return point.
4. Step through the range with **−** and **+**, use the arrow keys in the coordinate field, or type a row number. You can also click a row in the preview. The readout gives both coordinates, the RGBA values (0–255) and the difference.
5. Turn off **Show guides and markers** to follow the horizon through the join. Try **3 × 3 repeat**, then **Mirror** to judge whether the symmetry suits the material.

## Move a join and sample its color

Drag the image in **Wrap shift**, or enter signed pixel offsets in X and Y. Positive X moves right and positive Y moves down. Pixels leaving one side reappear on the opposite side. Press Enter or leave a field to round to whole pixels and remove full turns. For example, on the 800-pixel-wide sample, −801 becomes −1.

- **Half shift** moves both joins to the middle, rounding down for odd dimensions. **Reset to zero** restores the working image. When one offset is zero, both outer borders on that axis mark the join.
- **Keyboard** users can focus the preview and use the arrow keys for one pixel or Shift + arrow for ten. Escape cancels a drag. Press Enter to sample the center.
- **Touch** users can scroll over the image by default. Enable **Touch drag** to move the texture in both directions. Turn it off to scroll over the preview again.
- **Click or tap** to read the original working coordinates and RGBA color. The square follows that pixel as you shift the image. The ring tracks the selected seam position. The edge scores and close-up always refer to the original working edges.

Try X = −111 and Y = 150 on the valley sample. The joins move to X = 689 and Y = 150. Focus the preview and press Enter. The center now samples the sun at working pixel `(511, 150)`. Use **Reset to zero** to find the same pixel in place.

Switching preview modes or languages preserves the offsets. Repeat and mirror use the unshifted working image. Loading a new image resets the offsets to half its width and height.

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

### Which PNG should I save?

- **Save shifted PNG** is available in Wrap shift. It saves `seam-lattice-shifted.png` at the working dimensions, preserving transparency. To repair a join, paint over it in an editor, reopen that PNG and enter the negatives of the original offsets to restore the framing. For the example above, enter X = 111 and Y = −150.
- **Save mirrored PNG** saves `seam-lattice.png`, a 2 × 2 arrangement of reflected copies of the unshifted working image, with twice its width and height. Mirror preview joins each edge to its reflection. The measurements still compare the original opposite edges.

Both files exclude guides, markers and sample readouts.

## Languages and privacy

The language menu offers Auto, English, 简体中文, 繁體中文, 日本語, 한국어 and Español. Auto follows the browser's language preferences and falls back to English. Explicit Chinese script tags take precedence over regions. Hong Kong, Macao and Taiwan default to Traditional Chinese.

Switching languages preserves the image, preview and selections. Only a manual choice is saved in local storage under `SeamLattice.language`. Auto removes that preference and follows browser language changes again. With storage unavailable, the selection still works for the current page.

## Run and test

Double-click `index.html` to run offline. No installation, server or external libraries are required.

- With Node.js 22 or newer, run `npm test` for edge, shift, sampling and language tests.
- Run `npm run build` to copy the static site to `dist/`.
- Optionally, after building, run `node tests/browser.cjs "<Chrome or Chromium executable>"` with the path to an installed browser. This opens local files in a temporary headless profile, checks mobile and desktop layouts, keyboard controls, language changes, image loading and PNG pixels, then removes the profile.

Inspiration · [storytold/photocraft](https://github.com/storytold/photocraft). The implementation and sample data here are independent.

[Walkthrough](https://lttlin.github.io/tools/seamlattice/) · [MIT](LICENSE)
