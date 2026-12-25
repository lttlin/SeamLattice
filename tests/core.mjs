import assert from 'node:assert/strict'
import test from 'node:test'
import core from '../core.js'
const { mismatch } = core
test('SeamLattice · mismatch', () => {
  assert.equal(mismatch([0, 0, 0, 255], [255, 255, 255, 255]), '255.0')
  assert.equal(mismatch([0, 0, 0, 0], [255, 255, 255, 0]), '0.0')
})

const { edgeProfile, inspectEdges, edgePair, sourcePosition, guidePoints, detailWindow } = core
const black = [0, 0, 0, 255]
const white = [255, 255, 255, 255]
const clear = [0, 0, 0, 0]
const gray = value => [value, value, value, 255]

test('opaque RGB and transparent pixels compare on both backgrounds', () => {
  assert.equal(mismatch(black, [255, 0, 0, 255]), '85.0')
  assert.equal(mismatch(black, clear), '255.0')
  assert.equal(mismatch(clear, [0, 0, 0, 128]), '128.0')
  assert.equal(mismatch([250, 42, 53, 0], [0, 198, 255, 0]), '0.0')
  assert.equal(mismatch([255, 0, 0, 128], [0, 0, 0, 128]), '42.7')
  const a = [...clear, ...clear], b = [...black, ...white]
  assert.equal(mismatch(a, b), '255.0') // choose a background per pair
  assert.equal(mismatch(a, b), mismatch(b, a))
})

test('rank nonzero positions by exact gap, combining adjacent ties only', () => {
  const values = [4, 8, 8, 8, 0, 5, 8, 0, 7, 9, 1, 2]
  const profile = edgeProfile(values.flatMap(gray), values.flatMap(() => black))
  assert.deepEqual(profile.gaps, values)
  assert.equal(profile.mean, values.reduce((a, b) => a + b) / values.length)
  assert.deepEqual(profile.peaks, [
    { index: 9, end: 9, gap: 9 },
    { index: 1, end: 3, gap: 8 },
    { index: 6, end: 6, gap: 8 },
    { index: 8, end: 8, gap: 7 },
    { index: 5, end: 5, gap: 5 },
  ])
  const faint = edgeProfile([1, 0, 0, 1, 2, 0, 0, 1], [0, 0, 0, 1, 0, 0, 0, 1])
  assert.ok(faint.mean > 0 && faint.mean < 0.1)
  assert.deepEqual(faint.peaks.map(p => p.index), [1, 0])
  assert.deepEqual(edgeProfile(clear, clear).peaks, [])
})

function analyze(rows) {
  return inspectEdges(rows[0].length, rows.length, (x, y, width, height) => {
    assert.ok(width === 1 || height === 1)
    return rows.slice(y, y + height).flatMap(row => row.slice(x, x + width).flatMap(gray))
  })
}

test('a 5 × 3 tile compares corresponding rows and columns in repeat order', () => {
  const result = analyze([
    [0, 0, 0, 0, 0],
    [0, 0, 0, 0, 240],
    [0, 0, 0, 100, 0],
  ])
  assert.deepEqual(result.lr.gaps, [0, 240, 0])
  assert.equal(result.lr.mean, 80)
  assert.deepEqual(result.tb.gaps, [0, 0, 0, 100, 0])
  assert.equal(result.tb.mean, 20)
  assert.deepEqual(edgePair('lr', 1, 5, 3), [[4, 1], [0, 1]])
  assert.deepEqual(edgePair('tb', 3, 5, 3), [[3, 2], [3, 0]])
})

test('a single row or column offers only a distinct pair, 1 × 1 offers none', () => {
  assert.deepEqual(analyze([[1]]), { lr: null, tb: null })
  const col = analyze([[255], [1], [0]])
  assert.equal(col.lr, null)
  assert.deepEqual(col.tb.gaps, [255])
  const row = analyze([[255, 128, 0]])
  assert.deepEqual(row.lr.gaps, [255])
  assert.equal(row.tb, null)
})

test('marker centers map back to the selected index in each shifted or tiled copy', () => {
  for (const [w, h] of [[5, 3], [2, 4], [1, 5], [6, 1], [21, 10]]) {
    for (const d of ['lr', 'tb']) {
      const [across, along] = d === 'lr' ? [w, h] : [h, w]
      if (across === 1) continue
      for (let i = 0; i < along; i++) {
        for (const mode of [0, 1]) {
          const markers = guidePoints(d, i, w, h, mode)
          assert.equal(markers.length, mode ? 6 : 1)
          for (const [x, y] of markers) {
            const [join, center] = d === 'lr' ? [x, y] : [y, x]
            assert.equal(sourcePosition(Math.floor(center), along, mode), i)
            assert.equal(sourcePosition(join - 1, across, mode), across - 1)
            assert.equal(sourcePosition(join, across, mode), 0)
          }
        }
        assert.deepEqual(guidePoints(d, i, w, h, 2), [])
        assert.equal(sourcePosition(2 * along - 1 - i, along, 2), i)
      }
    }
  }
})

test('magnified crops include the chosen pixel even on corners and narrow inputs', () => {
  for (const [w, h] of [[1, 2], [2, 1], [9, 3], [1400, 99], [40, 1400]]) {
    for (const d of ['lr', 'tb']) {
      const [across, along] = d === 'lr' ? [w, h] : [h, w]
      for (const i of [0, Math.floor(along / 2), along - 1]) {
        const { span, start, depth } = detailWindow(d, i, w, h)
        assert.ok(start >= 0 && start + span <= along)
        assert.ok(start <= i && i < start + span)
        assert.ok(depth >= 1 && depth <= across)
      }
    }
  }
})
