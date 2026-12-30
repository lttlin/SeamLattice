'use strict'

const $ = id => document.getElementById(id)
const art = $('art')
const position = $('position')
const lang = $('lang')
const mode = () => Number($('mode').value)
$('touchOption').hidden = !(navigator.maxTouchPoints || matchMedia('(any-pointer: coarse)').matches)
let locale, formatNumber
let source, src, profiles, direction, selected, originalSize, fileName
let offset, picked, drag, previousView
let suppressClick = false
let epoch = 0
let loadStatus = ''
let exportStatus = ''

function t(key, values = {}) {
  return messages[locale][key].replace(/\{(\w+)\}/g, (_, name) => values[name])
}

function gapText(n) {
  return n > 0 && n < 0.1 ? '<' + formatNumber.format(0.1) : formatNumber.format(n)
}

function setLanguage() {
  locale = lang.value === 'auto'
    ? resolveLanguage(navigator.languages, navigator.language)
    : lang.value
  document.documentElement.lang = locale
  formatNumber = new Intl.NumberFormat(locale, {
    minimumFractionDigits: 1, maximumFractionDigits: 1,
  })
  document.querySelector('meta[name=description]').content = t('intro')
  document.querySelectorAll('[data-t]').forEach(el => el.textContent = t(el.dataset.t))
  document.querySelectorAll('[data-label]').forEach(el => el.setAttribute('aria-label', t(el.dataset.label)))
  if (source) refreshText()
}

try {
  const pref = localStorage.getItem(languageKey)
  if (Object.hasOwn(messages, pref)) lang.value = pref
} catch { /* Local files and private windows may block storage. */ }
lang.onchange = () => {
  try {
    if (lang.value === 'auto') localStorage.removeItem(languageKey)
    else localStorage.setItem(languageKey, lang.value)
  } catch { /* Keep the selection for this page. */ }
  setLanguage()
}
window.addEventListener('languagechange', () => {
  if (lang.value === 'auto') setLanguage()
})

function canvas(w, h) {
  const c = document.createElement('canvas')
  c.width = w
  c.height = h
  return c
}

function useImage(image, name, size) {
  const { width: w, height: h } = image
  const ctx = image.getContext('2d', { willReadFrequently: true })
  const edges = inspectEdges(w, h, (...args) => ctx.getImageData(...args).data)
  endDrag()
  clearReturnView()
  source = image
  src = ctx
  offset = halfShift(w, h)
  picked = null
  profiles = edges
  fileName = name
  originalSize = size
  if (!profiles[direction]) direction = edges.lr ? 'lr' : edges.tb ? 'tb' : null
  selected = {
    lr: edges.lr?.peaks[0]?.index ?? 0,
    tb: edges.tb?.peaks[0]?.index ?? 0,
  }
  loadStatus = exportStatus = ''
  drawPreview()
  refreshText()
}

function sample() {
  epoch++
  $('file').value = ''
  const image = canvas(800, 600)
  const g = image.getContext('2d', { willReadFrequently: true })
  const col = g.createLinearGradient(0, 0, 0, 600)
  col.addColorStop(0, '#36325f')
  col.addColorStop(0.55, '#ff9867')
  col.addColorStop(1, '#fae492')
  g.fillStyle = col
  g.fillRect(0, 0, 800, 600)
  g.fillStyle = '#fff8b8'
  g.beginPath()
  g.arc(511, 222, 121, 0, Math.PI * 2)
  g.fill()
  let r = 94
  function noise() {
    r = (Math.imul(1664525, r) + 1013904223) >>> 0
    return r / 4294967296
  }
  for (let i = 0; i < 5; i++) {
    g.fillStyle = ['#cb6561', '#9d455a', '#70305a', '#392955', '#181735'][i]
    g.beginPath()
    g.moveTo(-1, 601)
    let y = 0
    for (let x = -1; x < 802; x += 2) {
      y = y * 0.928 + (noise() - 0.5) * 11
      const h =
        288 +
        72 * i +
        Math.sin(x / 106 + i * 4) * 66 +
        Math.sin(x / 43 + i) * 16 +
        y
      g.lineTo(x, h)
      if (i > 2 && noise() > 0.6) {
        const t = 22 + noise() * 44
        g.lineTo(x + 4, h - t)
        g.lineTo(x + 11, h + 3)
      }
    }
    g.lineTo(803, 601)
    g.fill()
  }
  useImage(image, '', null)
}

$('demo').onclick = sample
$('open').onclick = () => $('file').click()
$('file').onchange = async event => {
  const file = event.target.files[0]
  if (!file) return
  event.target.value = ''
  const request = ++epoch
  loadStatus = 'loading'
  showStatus()
  let bitmap
  try {
    if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type) ||
        file.size > 16000000 || !file.size) throw Error()
    bitmap = await createImageBitmap(file)
    if (request !== epoch) return
    const { width, height } = bitmap
    const scale = Math.min(1, 1400 / Math.max(width, height))
    const image = canvas(
      Math.max(1, Math.round(width * scale)),
      Math.max(1, Math.round(height * scale)),
    )
    image.getContext('2d', { willReadFrequently: true })
      .drawImage(bitmap, 0, 0, image.width, image.height)
    useImage(image, file.name, scale < 1 ? [width, height] : null)
  } catch {
    if (request !== epoch) return
    loadStatus = 'invalid'
    showStatus()
  } finally {
    bitmap?.close()
  }
}

function showStatus() {
  $('status').textContent = loadStatus ? t(loadStatus) : ''
  $('exportStatus').textContent = exportStatus ? t(exportStatus) : ''
  $('exportStatus').classList.toggle('ready', exportStatus === 'ready')
  const busy = loadStatus === 'loading' || exportStatus === 'saving'
  $('save').disabled = $('saveShift').disabled = busy
}

function mirror(ctx, image) {
  for (let i = 0; i < 4; i++) {
    ctx.save()
    const x = i % 2, y = i >> 1
    ctx.translate(2 * image.width * x, 2 * image.height * y)
    ctx.scale(x ? -1 : 1, y ? -1 : 1)
    ctx.drawImage(image, 0, 0)
    ctx.restore()
  }
}

async function savePNG(shifted) {
  const image = source
  const button = shifted ? $('saveShift') : $('save')
  const wasFocused = document.activeElement === button
  const scale = shifted ? 1 : 2
  exportStatus = 'saving'
  showStatus()
  try {
    const c = canvas(image.width * scale, image.height * scale)
    if (shifted) paintShift(c.getContext('2d'), image, offset)
    else mirror(c.getContext('2d'), image)
    const blob = await new Promise(resolve => c.toBlob(resolve, 'image/png'))
    if (source !== image) return
    if (!blob) throw Error()
    const link = document.createElement('a')
    const url = URL.createObjectURL(blob)
    link.href = url
    link.download = shifted ? 'seam-lattice-shifted.png' : 'seam-lattice.png'
    setTimeout(() => URL.revokeObjectURL(url), 30000)
    link.click()
    exportStatus = 'ready'
  } catch {
    if (source === image) exportStatus = 'exportError'
  }
  showStatus()
  if (wasFocused && document.activeElement === document.body && source === image)
    button.focus({ preventScroll: true })
}
$('save').onclick = () => savePNG(false)
$('saveShift').onclick = () => savePNG(true)

function drawPreview() {
  const { width: w, height: h } = source
  const m = mode()
  const scale = [1, 3, 2][m]
  art.width = scale * w
  art.height = scale * h
  $('surface').style.setProperty('--ratio', w / h)
  const ctx = art.getContext('2d')
  if (m === 0) paintShift(ctx, source, offset)
  else if (m === 2) mirror(ctx, source)
  else {
    for (let i = 0; i < 3; i++)
      for (let j = 0; j < 3; j++)
        ctx.drawImage(source, i * w, j * h)
  }
  $('mirrorNote').hidden = m !== 2
  $('lines').disabled = !direction && m === 0
  $('shiftExport').hidden = $('shiftControls').hidden = m !== 0
  $('offsetX').disabled = w === 1
  $('offsetY').disabled = h === 1
  $('halfShift').disabled = $('zeroShift').disabled = $('touchDrag').disabled = !direction
  art.classList.toggle('movable', m === 0 && !!direction)
  art.tabIndex = m === 0 ? 0 : -1
  art.setAttribute('aria-describedby', m === 0 ? 'caption shiftHint shiftKeys shiftStatus' : 'caption')
  syncOffset()
}

function updateShiftHint() {
  const touch = $('touchDrag').checked
  art.classList.toggle('touch-drag', mode() === 0 && !!direction && touch)
  const hint = $('touchOption').hidden ? 'shiftHint' : touch ? 'dragHint' : 'scrollHint'
  $('shiftHint').textContent = t(direction ? hint : 'tiny')
}

function syncOffset(editing) {
  if (editing !== 'x') $('offsetX').value = offset.x
  if (editing !== 'y') $('offsetY').value = offset.y
  const description = 'X=' + offset.x + ', Y=' + offset.y + ' ' + t('unit')
  if (!drag && $('shiftStatus').textContent !== description)
    $('shiftStatus').textContent = description
}

function setOffset(next, editing) {
  if (mode() !== 0) return
  const changed = next.x !== offset.x || next.y !== offset.y
  offset = next
  syncOffset(editing)
  if (!changed) return
  clearReturnView()
  if (exportStatus === 'ready') {
    exportStatus = ''
    showStatus()
  }
  paintShift(art.getContext('2d'), source, offset)
  drawGuides()
}

// SVG uses preview percentages for positions and screen pixels for strokes.
// Neither the source nor the preview bitmap ever contains a guide.
function drawGuides() {
  const overlay = $('guides')
  overlay.replaceChildren()
  if (!$('lines').checked || $('lines').disabled) return
  const m = mode()
  const { width: w, height: h } = source
  function mark(tag, attrs) {
    const el = document.createElementNS('http://www.w3.org/2000/svg', tag)
    for (const [key, value] of Object.entries(attrs)) el.setAttribute(key, value)
    overlay.append(el)
  }
  const x = px => 100 * px / art.width + '%'
  const y = py => 100 * py / art.height + '%'
  for (const cx of guideLines(w, m, offset.x))
    mark('line', { x1: x(cx), x2: x(cx), y2: '100%' })
  for (const cy of guideLines(h, m, offset.y))
    mark('line', { y1: y(cy), y2: y(cy), x2: '100%' })
  for (const [cx, cy] of guidePoints(direction, selected[direction], w, h, m, offset)) {
    mark('circle', { cx: x(cx), cy: y(cy), r: 8 })
    mark('circle', { cx: x(cx), cy: y(cy), r: 2 })
  }
  if (picked) {
    const px = m === 0 ? wrap(picked.x + offset.x, w) : picked.viewX
    const py = m === 0 ? wrap(picked.y + offset.y, h) : picked.viewY
    mark('rect', {
      id: 'sampleMarker', x: x(px + 0.5), y: y(py + 0.5),
      width: 10, height: 10, transform: 'translate(-5 -5)',
    })
  }
}

function drawZoom(index) {
  const { width: w, height: h } = source
  const lr = direction === 'lr'
  const { depth, span, start } = detailWindow(direction, index, w, h)
  const zoom = $('zoom')
  const cell = 32
  zoom.width = (lr ? 2 * depth : span) * cell
  zoom.height = (lr ? span : 2 * depth) * cell
  const ctx = zoom.getContext('2d')
  ctx.imageSmoothingEnabled = false
  const cols = lr ? depth : span, rows = lr ? span : depth
  for (let i = 0; i < 2; i++) {
    const x = lr ? (i ? 0 : w - depth) : start
    const y = lr ? start : (i ? 0 : h - depth)
    ctx.drawImage(source, x, y, cols, rows,
      lr ? i * depth * cell : 0, lr ? 0 : i * depth * cell, cols * cell, rows * cell)
  }
  if (!$('lines').checked) return
  ctx.strokeStyle = 'rgba(127,127,127,.45)'
  for (let x = 0; x < zoom.width; x += cell)
    for (let y = 0; y < zoom.height; y += cell)
      ctx.strokeRect(x + 0.5, y + 0.5, cell - 1, cell - 1)
  for (const offset of [depth - 1, depth]) {
    const x = (lr ? offset : index - start) * cell
    const y = (lr ? index - start : offset) * cell
    ctx.lineWidth = 4
    ctx.strokeStyle = '#101918'
    ctx.strokeRect(x + 2, y + 2, cell - 4, cell - 4)
    ctx.lineWidth = 2
    ctx.strokeStyle = '#fff'
    ctx.strokeRect(x + 3, y + 3, cell - 6, cell - 6)
  }
}

function dimensions(w, h) {
  return w + ' × ' + h + ' ' + t('unit')
}

function showPixel(x, y, label, pointId, colorId, chipId) {
  const rgba = src.getImageData(x, y, 1, 1).data
  $(pointId).textContent = t(label) + ' (' + x + ', ' + y + ')'
  $(colorId).textContent = 'RGBA ' + rgba.join(', ')
  $(chipId).style.backgroundColor =
    'rgba(' + rgba.slice(0, 3).join(',') + ',' + rgba[3] / 255 + ')'
}

function showSample() {
  $('pixelSample').hidden = !picked
  if (picked) showPixel(picked.x, picked.y, 'samplePoint', 'samplePoint', 'sampleColor', 'sampleChip')
}

function refreshText() {
  const { width: w, height: h } = source
  showStatus()
  $('sourceName').textContent = fileName || t('demo')
  $('sourceName').title = fileName
  $('size').textContent = dimensions(w, h) + (originalSize
    ? ' · ' + t('scaled', { size: dimensions(...originalSize) }) : '')
  $('outputSize').textContent = t('output') + ' · ' + dimensions(w * 2, h * 2)
  $('shiftSize').textContent = t('output') + ' · ' + dimensions(w, h)
  updateShiftHint()
  syncOffset()
  showSample()
  art.setAttribute('aria-label', $('mode').selectedOptions[0].textContent)
  for (const key of ['lr', 'tb']) {
    const edge = profiles[key]
    $(key).disabled = !edge
    $(key).setAttribute('aria-pressed', direction === key)
    $(key + 'Mean').textContent = edge
      ? gapText(edge.mean) : t(key === 'lr' ? 'oneCol' : 'oneRow')
  }
  const profile = profiles[direction]
  $('detail').hidden = !profile
  $('empty').hidden = !!profile?.peaks.length
  $('empty').textContent = profile ? t('equal') : t('tiny')
  $('surface').classList.toggle('interactive', !!profile)
  const lr = direction === 'lr'
  const axis = lr ? 'Y' : 'X'
  const axisName = t(lr ? 'row' : 'column')
  const focusedPeak = document.activeElement.closest('#peaks button')?.dataset.index
  $('peaks').replaceChildren()
  for (const { index, end, gap } of profile?.peaks ?? []) {
    const li = document.createElement('li')
    const button = document.createElement('button')
    button.dataset.index = index
    button.dataset.end = end
    const range = index === end ? '' : '–' + end
    const label = document.createElement('span')
    label.textContent = axis + '=' + index
    if (range) {
      const to = document.createElement('span')
      to.textContent = range
      label.append(to)
    }
    const bar = document.createElement('i')
    bar.style.setProperty('--fill', 100 * gap / 255 + '%')
    const value = document.createElement('b')
    value.textContent = gapText(gap)
    button.append(label, ' ', bar, value)
    // Keep the full visible coordinate and localized score together for voice control.
    button.setAttribute('aria-label',
      [button.textContent, t(direction), axisName, t('gap') + ' / 255'].join(' · '))
    button.onclick = () => selectPoint(index)
    li.append(button)
    $('peaks').append(li)
    if (button.dataset.index === focusedPeak) button.focus({ preventScroll: true })
  }
  if (!profile) {
    $('location').textContent = ''
    drawGuides()
    return
  }
  $('detailTitle').textContent = t(lr ? 'vertical' : 'horizontal')
  $('axis').textContent = axis
  position.setAttribute('aria-label', axisName)
  position.max = profile.gaps.length - 1
  position.disabled = profile.gaps.length === 1
  $('coords').textContent = position.disabled ? t('single') : t('coords', {
    axis: t(lr ? 'rowName' : 'columnName'), max: position.max,
  })
  selectPoint(selected[direction])
}

function selectPoint(index) {
  const lr = direction === 'lr'
  const profile = profiles[direction]
  const max = profile.gaps.length - 1
  if (picked && index !== (lr ? picked.y : picked.x)) {
    picked = null
    showSample()
  }
  selected[direction] = index
  position.value = index
  const focused = document.activeElement
  $('prev').disabled = index === 0
  $('next').disabled = index === max
  if ((focused === $('prev') || focused === $('next')) && focused.disabled)
    position.focus({ preventScroll: true })
  for (const button of $('peaks').querySelectorAll('button')) {
    const { index: start, end } = button.dataset
    button.setAttribute('aria-pressed', index >= Number(start) && index <= Number(end))
  }
  $('location').textContent = t(direction) + ' · ' + (lr ? 'Y=' : 'X=') + index
  $('pairGap').textContent = gapText(profile.gaps[index]) + ' / 255'
  const points = edgePair(direction, index, source.width, source.height)
  const names = lr ? ['right', 'left'] : ['bottom', 'top']
  points.forEach(([x, y], i) => {
    const id = i === 0 ? 'A' : 'B'
    showPixel(x, y, names[i], 'point' + id, 'color' + id, 'chip' + id)
  })
  $('zoom').setAttribute('aria-label', t('zoom') + ' · ' + $('location').textContent)
  drawGuides()
  drawZoom(index)
}

for (const key of ['lr', 'tb']) {
  $(key).onclick = () => {
    if (direction !== key) clearReturnView()
    direction = key
    refreshText()
  }
}

function clearReturnView() {
  previousView = null
  $('restoreView').hidden = true
}

function renderMode() {
  drawPreview()
  updateShiftHint()
  art.setAttribute('aria-label', $('mode').selectedOptions[0].textContent)
  drawGuides()
}
$('mode').onchange = () => {
  endDrag()
  clearReturnView()
  picked = null
  showSample()
  renderMode()
}

$('centerPair').onclick = () => {
  if (!direction) return
  endDrag()
  // Re-centering another row or column keeps the original return point.
  previousView ??= { mode: mode(), offset }
  $('restoreView').hidden = false
  $('mode').value = '0'
  offset = centerPairOffset(direction, selected[direction], source.width, source.height)
  renderMode()
  art.scrollIntoView({ block: 'nearest' })
}
$('restoreView').onclick = () => {
  if (!previousView) return
  endDrag()
  $('mode').value = previousView.mode
  offset = previousView.offset
  clearReturnView()
  renderMode()
  $('centerPair').focus({ preventScroll: true })
  art.scrollIntoView({ block: 'nearest' })
}
$('lines').onchange = () => {
  drawGuides()
  if (direction) drawZoom(selected[direction])
}
$('halfShift').onclick = () => setOffset(halfShift(source.width, source.height))
$('zeroShift').onclick = () => setOffset({ x: 0, y: 0 })
$('touchDrag').onchange = updateShiftHint

for (const axis of ['x', 'y']) {
  const field = $(axis === 'x' ? 'offsetX' : 'offsetY')
  function apply(commit) {
    const value = field.valueAsNumber
    if (!commit && !Number.isSafeInteger(value)) return
    const length = axis === 'x' ? source.width : source.height
    const next = signedOffset(value, length) ?? offset[axis]
    setOffset({ ...offset, [axis]: next }, commit ? null : axis)
  }
  field.oninput = () => apply(false)
  field.onchange = field.onblur = () => apply(true)
  field.onkeydown = event => {
    if (event.key === 'Enter') apply(true)
    if (event.key === 'Escape') field.value = offset[axis]
  }
}

function sampleAt(fx, fy) {
  picked = pickPixel(fx, fy, source.width, source.height, mode(), offset)
  // A sample taken while centered belongs on the first tile when returning
  // to a repeat or mirror, where the previous shift no longer applies.
  if (previousView?.mode) {
    picked.viewX = picked.x
    picked.viewY = picked.y
  }
  showSample()
  if (direction) selectPoint(direction === 'lr' ? picked.y : picked.x)
  else drawGuides()
}

// Use the original CSS bounds and total displacement, not the sum of rounded
// pointer deltas. Tiny movements still count as clicks, including on touch.
art.onpointerdown = event => {
  if (!event.isPrimary || event.button !== 0 || drag) return
  suppressClick = false
  if (mode() !== 0 || !direction) return
  if (event.pointerType === 'touch' && !$('touchDrag').checked) return
  drag = {
    id: event.pointerId, start: offset, rect: art.getBoundingClientRect(),
    x: event.clientX, y: event.clientY, moved: false,
  }
  art.setPointerCapture(event.pointerId)
}
function moveDrag(event) {
  if (!drag || event.pointerId !== drag.id) return
  const dx = event.clientX - drag.x, dy = event.clientY - drag.y
  if (!drag.moved && Math.hypot(dx, dy) < 4) return
  drag.moved = true
  art.classList.add('dragging')
  setOffset(dragOffset(drag.start, dx, dy, drag.rect, source.width, source.height))
}
function endDrag(cancel = false) {
  if (!drag) return
  const { id, moved, start } = drag
  drag = null
  suppressClick = moved || cancel
  art.classList.remove('dragging')
  if (art.hasPointerCapture(id)) art.releasePointerCapture(id)
  if (cancel) setOffset(start)
  else syncOffset()
}
art.onpointermove = moveDrag
art.onpointerup = event => {
  if (event.pointerId !== drag?.id) return
  moveDrag(event)
  endDrag()
}
art.onpointercancel = art.onlostpointercapture = event => {
  if (event.pointerId === drag?.id) endDrag(true)
}
window.addEventListener('blur', () => endDrag(true))
window.addEventListener('keydown', event => {
  if (event.key === 'Escape' && drag) endDrag(true)
})
art.onclick = event => {
  if (suppressClick) return
  const rect = art.getBoundingClientRect()
  sampleAt((event.clientX - rect.left) / rect.width, (event.clientY - rect.top) / rect.height)
}
art.onkeydown = event => {
  if (mode() !== 0 || event.altKey || event.ctrlKey || event.metaKey) return
  if (drag) return
  if (event.key === 'Enter') {
    event.preventDefault()
    sampleAt(0.5, 0.5)
    return
  }
  const step = event.shiftKey ? 10 : 1
  const dx = event.key === 'ArrowRight' ? step : event.key === 'ArrowLeft' ? -step : 0
  const dy = event.key === 'ArrowDown' ? step : event.key === 'ArrowUp' ? -step : 0
  if ((!dx && !dy) || !direction) return
  event.preventDefault()
  setOffset({
    x: signedOffset(offset.x + dx, source.width),
    y: signedOffset(offset.y + dy, source.height),
  })
}
$('prev').onclick = () => selectPoint(selected[direction] - 1)
$('next').onclick = () => selectPoint(selected[direction] + 1)
position.oninput = () => {
  if (position.value && position.validity.valid) selectPoint(position.valueAsNumber)
}
function commitPosition() {
  if (!direction || position.disabled) return
  const n = position.valueAsNumber
  selectPoint(Number.isFinite(n)
    ? Math.max(0, Math.min(Number(position.max), Math.round(n)))
    : selected[direction])
}
position.onblur = commitPosition
position.onkeydown = event => {
  if (event.key === 'Enter') commitPosition()
  if (event.key === 'Escape') position.value = selected[direction]
}

setLanguage()
sample()
