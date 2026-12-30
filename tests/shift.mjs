import assert from 'node:assert/strict'
import test from 'node:test'
import core from '../core.js'

const {
  halfShift, centerPairOffset, wrap, signedOffset, dragOffset, paintShift, guideLines, guidePoints,
  pickPixel, sourcePosition, edgePair,
} = core

test('offset controls keep signs, drop full turns and use whole working pixels', () => {
  assert.deepEqual(halfShift(5, 3), { x: 2, y: 1 })
  assert.deepEqual(halfShift(1, 8), { x: 0, y: 4 })
  assert.equal(signedOffset(801, 800), 1)
  assert.equal(signedOffset(-1601, 800), -1)
  assert.equal(signedOffset(-1200, 600), 0)
  assert.equal(signedOffset(-15, 1), 0)
  assert.equal(signedOffset(-1.5, 5), -2)
  assert.equal(signedOffset(1.5, 5), 2)
  for (const n of [NaN, Infinity, -Infinity, Number.MAX_SAFE_INTEGER + 1])
    assert.equal(signedOffset(n, 7), null)
  assert.equal(wrap(-1601, 800), 799)
})

test('drag displacement scales on each axis from the initial pointer position', () => {
  const start = { x: 3, y: -2 }
  const bounds = { width: 256, height: 128 }
  assert.deepEqual(dragOffset(start, 32, -16, bounds, 800, 600), { x: 103, y: -77 })
  assert.deepEqual(dragOffset(start, -256, 128, bounds, 800, 600), start)
  assert.deepEqual(dragOffset(start, 0, 0, bounds, 800, 600), start)
  assert.deepEqual(dragOffset(start, -128, 64, bounds, 7, 5), { x: -1, y: 1 })
  assert.deepEqual(dragOffset(start, 40, 40, { width: 0, height: 2 }, 7, 5), start)
})

// A tiny integer raster with only the operations permitted in a shifted PNG.
// Its pixels start dirty to catch leftover alpha when the preview is redrawn.
function raster(image, offset) {
  const { width: w, height: h, pixels } = image
  const result = Array(w * h).fill('old pixel')
  const ctx = {
    clearRect(...rect) {
      assert.deepEqual(rect, [0, 0, w, h])
      result.fill(null)
    },
    drawImage(tile, dx, dy, ...extra) {
      assert.equal(tile, image)
      assert.deepEqual(extra, [])
      assert.ok(Number.isInteger(dx) && Number.isInteger(dy))
      for (let y = 0; y < h; y++) {
        for (let x = 0; x < w; x++) {
          const u = x + dx, v = y + dy
          if (u < 0 || u >= w || v < 0 || v >= h) continue
          assert.equal(result[v * w + u], null, 'each destination is written once')
          result[v * w + u] = pixels[y * w + x]
        }
      }
    },
  }
  paintShift(ctx, image, offset)
  return result
}

test('shifted output wraps both axes without resampling, losing alpha or changing the source', () => {
  const pixels = Array.from({ length: 15 }, (_, i) => [i, 40, 80, i * 17])
  const image = { width: 5, height: 3, pixels }
  const before = structuredClone(pixels)
  const result = raster(image, { x: -1, y: 1 })
  assert.deepEqual(result.map(rgba => rgba[0]), [
    11, 12, 13, 14, 10,
    1, 2, 3, 4, 0,
    6, 7, 8, 9, 5,
  ])
  assert.deepEqual(result[9], [0, 40, 80, 0])
  assert.deepEqual(result[3], [14, 40, 80, 238])
  assert.deepEqual(raster({ ...image, pixels: result }, { x: 1, y: -1 }), before)
  assert.deepEqual(pixels, before)
})

test('every shifted sample and seam ring agrees with the drawn source pixels', () => {
  for (const [w, h] of [[5, 3], [4, 7], [1, 1], [1, 5], [9, 1], [2, 2]]) {
    const pixels = Array.from({ length: w * h }, (_, i) => [i % w, Math.floor(i / w)])
    for (const x of [-2 * w - 1, -1, 0, 1, w, w + 2]) {
      for (const y of [-h - 2, -1, 0, 1, h, h + 3]) {
        const offset = { x, y }
        const view = raster({ width: w, height: h, pixels }, offset)
        const at = (u, v) => view[wrap(v, h) * w + wrap(u, w)]
        for (let v = 0; v < h; v++) {
          for (let u = 0; u < w; u++) {
            const sample = pickPixel((u + 0.5) / w, (v + 0.5) / h, w, h, 0, offset)
            assert.deepEqual([sample.x, sample.y], at(u, v))
            assert.equal(wrap(sample.x + offset.x, w), u)
            assert.equal(wrap(sample.y + offset.y, h), v)
          }
        }
        for (const direction of ['lr', 'tb']) {
          const lr = direction === 'lr'
          for (let i = 0; i < (lr ? h : w); i++) {
            const rings = guidePoints(direction, i, w, h, 0, offset)
            const size = lr ? w : h
            assert.equal(rings.length, size === 1 ? 0 : (lr ? x : y) % size === 0 ? 2 : 1)
            for (const [cx, cy] of rings) {
              const u = Math.floor(cx), v = Math.floor(cy)
              const pair = lr ? [at(u - 1, v), at(u, v)] : [at(u, v - 1), at(u, v)]
              assert.deepEqual(pair, edgePair(direction, i, w, h))
            }
          }
        }
      }
    }
  }
})

test('valley offsets place the original joins, selected row and center sample precisely', () => {
  const offset = { x: -111, y: 150 }
  assert.deepEqual(halfShift(800, 600), { x: 400, y: 300 })
  assert.deepEqual(guideLines(800, 0, offset.x), [689])
  assert.deepEqual(guideLines(600, 0, offset.y), [150])
  assert.deepEqual(guidePoints('lr', 466, 800, 600, 0, offset), [[689, 16.5]])
  assert.deepEqual(pickPixel(0.5, 0.5, 800, 600, 0, offset),
    { viewX: 400, viewY: 300, x: 511, y: 150 })
  assert.deepEqual(guideLines(800, 0, 0), [0, 800])
  assert.deepEqual(guideLines(600, 0, -600), [0, 600])
})

test('centering uses the exact valley row or column, including the end of a ranked range', () => {
  assert.deepEqual(centerPairOffset('lr', 466, 800, 600), { x: 400, y: -166 })
  assert.deepEqual(centerPairOffset('lr', 470, 800, 600), { x: 400, y: -170 })
  assert.deepEqual(centerPairOffset('tb', 511, 800, 600), { x: -111, y: 300 })
})

test('the two central samples straddle the chosen seam on odd and single-axis tiles', () => {
  for (const [w, h, direction] of [[5, 3, 'lr'], [3, 7, 'tb'], [2, 1, 'lr'], [1, 3, 'tb']]) {
    const lr = direction === 'lr'
    const pixels = Array.from({ length: w * h }, (_, i) => [i % w, Math.floor(i / w)])
    const x = Math.floor(w / 2), y = Math.floor(h / 2)
    for (const index of [0, (lr ? h : w) - 1]) {
      const offset = centerPairOffset(direction, index, w, h)
      const view = raster({ width: w, height: h, pixels }, offset)
      const middle = y * w + x
      assert.deepEqual([view[middle - (lr ? 1 : w)], view[middle]], edgePair(direction, index, w, h))
      assert.deepEqual(guidePoints(direction, index, w, h, 0, offset),
        [lr ? [x, y + 0.5] : [x + 0.5, y]])
    }
  }
})

test('repeat and mirror samples ignore stored shifts and clamp clicks on the outer border', () => {
  const offset = { x: -31, y: 7 }
  assert.deepEqual(pickPixel(1, 1, 5, 3, 1, offset), { x: 4, y: 2, viewX: 14, viewY: 8 })
  assert.deepEqual(pickPixel(1, 1, 5, 3, 2, offset), { x: 0, y: 0, viewX: 9, viewY: 5 })
  assert.deepEqual(pickPixel(-0.1, 0, 5, 3, 0, offset), { x: 1, y: 2, viewX: 0, viewY: 0 })
  assert.equal(sourcePosition(6, 5, 2, offset.x), 3)
  assert.deepEqual(guideLines(5, 2, offset.x), [5])
  assert.deepEqual(guideLines(5, 1, offset.x), [5, 10])
  assert.deepEqual(guidePoints('tb', 1, 5, 3, 1, offset), guidePoints('tb', 1, 5, 3, 1))
})
