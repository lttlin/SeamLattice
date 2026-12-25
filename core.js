'use strict'

// Compare the visible RGB channels on both black and white. Keep the larger
// difference so that a change in coverage is visible even with black ink.
function pixelGap(a, b, i) {
  let black = 0
  let white = 0
  const alphaA = a[i + 3]
  const alphaB = b[i + 3]
  for (let c = i; c < i + 3; c++) {
    const delta = a[c] * alphaA - b[c] * alphaB
    black += Math.abs(delta)
    white += Math.abs(delta - 255 * (alphaA - alphaB))
  }
  return Math.max(black, white) / (3 * 255)
}

function edgeProfile(a, b) {
  const gaps = []
  let sum = 0
  for (let i = 0; i < a.length; i += 4) {
    const gap = pixelGap(a, b, i)
    gaps.push(gap)
    sum += gap
  }
  // Collapse only adjacent exact ties. Rounded labels can conceal small differences.
  const runs = []
  for (let index = 0; index < gaps.length; index++) {
    const gap = gaps[index]
    if (gap === 0) continue
    if (gap === gaps[index - 1]) runs.at(-1).end = index
    else runs.push({ gap, index, end: index })
  }
  runs.sort((a, b) => b.gap - a.gap || a.index - b.index)
  return { gaps, peaks: runs.slice(0, 5), mean: sum / gaps.length }
}

function mismatch(a, b) {
  return edgeProfile(a, b).mean.toFixed(1)
}

// In a repeat the last column/row of one tile precedes the first of the next.
function edgePair(direction, index, w, h) {
  return direction === 'lr'
    ? [[w - 1, index], [0, index]]
    : [[index, h - 1], [index, 0]]
}

function inspectEdges(w, h, read) {
  return {
    lr: w > 1 ? edgeProfile(read(w - 1, 0, 1, h), read(0, 0, 1, h)) : null,
    tb: h > 1 ? edgeProfile(read(0, h - 1, w, 1), read(0, 0, w, 1)) : null,
  }
}

// Half shift moves the source origin by floor(size / 2), also for odd sizes.
function sourcePosition(pixel, length, mode) {
  if (mode === 0) return (pixel + length - Math.floor(length / 2)) % length
  if (mode === 1) return pixel % length
  return pixel < length ? pixel : 2 * length - pixel - 1
}

function guidePoints(direction, index, w, h, mode) {
  if (mode === 2 || !direction) return []
  const lr = direction === 'lr'
  const across = lr ? w : h
  const along = lr ? h : w
  const positions = []
  function add(x, y) {
    positions.push(lr ? [x, y] : [y, x])
  }
  if (mode === 0) {
    add(Math.floor(across / 2), (index + Math.floor(along / 2)) % along + 0.5)
  } else {
    for (let i = 1; i <= 2; i++)
      for (let j = 0; j < 3; j++) add(i * across, j * along + index + 0.5)
  }
  return positions
}

// Two adjacent source rectangles for a magnified, unreflected repeat.
// Clamp the window at corners instead of inventing pixels beyond the image.
function detailWindow(direction, index, w, h) {
  const lr = direction === 'lr'
  const depth = Math.min(lr ? w : h, lr ? 6 : 4)
  const length = lr ? h : w
  const span = Math.min(length, lr ? 7 : 13)
  const start = Math.max(0, Math.min(index - Math.floor(span / 2), length - span))
  return { depth, span, start }
}

if (typeof module !== 'undefined')
  module.exports = {
    mismatch, edgeProfile, inspectEdges, edgePair, sourcePosition, guidePoints, detailWindow,
  }
