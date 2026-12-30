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

function halfShift(w, h) {
  return { x: Math.floor(w / 2), y: Math.floor(h / 2) }
}

// Center the join between pixels across the seam, and the selected pixel
// along it. Use the same integer midpoint as half shift and center sampling.
function centerPairOffset(direction, index, w, h) {
  const center = halfShift(w, h)
  if (direction === 'lr') center.y -= index
  else center.x -= index
  return center
}

function wrap(pixel, length) {
  return ((pixel % length) + length) % length
}

// Keep a negative direction in the controls. Only raster coordinates wrap
// into the positive range. Round ties symmetrically for left/up drags.
function signedOffset(value, length) {
  const magnitude = Math.round(Math.abs(value))
  if (!Number.isSafeInteger(magnitude)) return null
  return Math.sign(value) * (magnitude % length) || 0
}

function dragOffset(start, dx, dy, rect, w, h) {
  if (!rect.width || !rect.height) return start
  const x = signedOffset(dx * w / rect.width, w)
  const y = signedOffset(dy * h / rect.height, h)
  return {
    x: signedOffset(start.x + x, w),
    y: signedOffset(start.y + y, h),
  }
}

// The preview and PNG share one integer-only, unscaled draw. Clear the
// previous frame first so partially transparent pixels never accumulate.
function paintShift(ctx, image, offset) {
  const { width: w, height: h } = image
  const x = wrap(offset.x, w), y = wrap(offset.y, h)
  ctx.clearRect(0, 0, w, h)
  ctx.drawImage(image, x, y)
  if (x) ctx.drawImage(image, x - w, y)
  if (y) ctx.drawImage(image, x, y - h)
  if (x && y) ctx.drawImage(image, x - w, y - h)
}

function sourcePosition(pixel, length, mode, offset = Math.floor(length / 2)) {
  if (mode === 0) return wrap(pixel - offset, length)
  if (mode === 1) return wrap(pixel, length)
  return pixel < length ? pixel : 2 * length - pixel - 1
}

function pickPixel(fx, fy, w, h, mode, offset) {
  const scale = [1, 3, 2][mode]
  const pixel = (fraction, length) =>
    Math.min(length * scale - 1, Math.max(0, Math.floor(fraction * length * scale)))
  const viewX = pixel(fx, w), viewY = pixel(fy, h)
  return {
    x: sourcePosition(viewX, w, mode, offset.x),
    y: sourcePosition(viewY, h, mode, offset.y),
    viewX, viewY,
  }
}

function guideLines(length, mode, offset) {
  if (mode === 1) return [length, 2 * length]
  if (mode === 2) return [length]
  if (length === 1) return []
  const join = wrap(offset, length)
  // With no shift on this axis, the two edges lie on opposite borders.
  return join === 0 ? [0, length] : [join]
}

function guidePoints(direction, index, w, h, mode, offset = halfShift(w, h)) {
  if (mode === 2 || !direction) return []
  const lr = direction === 'lr'
  const across = lr ? w : h
  const along = lr ? h : w
  const positions = []
  function add(x, y) {
    positions.push(lr ? [x, y] : [y, x])
  }
  for (const join of guideLines(across, mode, lr ? offset.x : offset.y)) {
    if (mode === 0) add(join, wrap(index + (lr ? offset.y : offset.x), along) + 0.5)
    else for (let j = 0; j < 3; j++) add(join, j * along + index + 0.5)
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
    halfShift, centerPairOffset, wrap, signedOffset, dragOffset, paintShift, pickPixel, guideLines,
  }
