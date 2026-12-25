# SeamLattice

Move the edges of a texture to the middle and see exactly where it breaks.

[简体中文](README.zh-CN.md)  ·  [Find the broken horizon ↗](https://lttlin.github.io/SeamLattice/)

![Tile seam inspector](docs/preview.png)

## Find the broken horizon

1. Start on Half shift with the valley image.
2. Hide the guides. Follow the horizon across the central join.
3. Compare the repeat with Mirror. Check whether the symmetry suits your material.

## Inspect your own tile

Open a PNG and read the horizontal and vertical gaps. A smaller value means closer average edge colors.

The readout measures the average RGB difference between the outermost columns and rows after compositing on black. A visible seam can still exist a few pixels in.

### What is in the PNG?

Four reflected copies of the working image. Guide lines stay in the preview. Large images are reduced to 1,400 pixels on the long edge. Edge scores ignore patterns away from the border.

## Run and test

Open \`index.html\` directly in a browser. With Node.js 22 or newer, run \`npm test\` for the core logic and \`npm run build\` for a static copy in \`dist/\`. No package installation is needed.

Inspiration · [storytold/photocraft](https://github.com/storytold/photocraft). The implementation and sample data here are independent.

[Walkthrough](https://lttlin.github.io/tools/seamlattice/) · [MIT](LICENSE)
