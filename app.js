'use strict'
const $ = (id) => document.getElementById(id)
const val = (id) => Number($(id).value)
let cn = navigator.language.toLowerCase().startsWith('zh')
const tr = (en, zh) => (cn ? zh : en)
function update() {
  document.documentElement.lang = tr('en', 'zh')
  $('lang').textContent = tr('中文', 'EN')
  document
    .querySelectorAll('input[type=range]')
    .forEach((el) => ($(el.id + 'Value').textContent = el.value))
  render()
}
function init() {
  $('lang').onclick = () => {
    cn = !cn
    update()
  }
  document.querySelector('main').addEventListener('input', (event) => {
    if (event.target.type !== 'file') update()
  })
  update()
}
function download(name, data, type) {
  const url = URL.createObjectURL(
    data instanceof Blob ? data : new Blob([data], { type }),
  )
  const link = document.createElement('a')
  link.href = url
  link.download = name
  link.click()
  setTimeout(() => URL.revokeObjectURL(url), 30000)
}

const source = document.createElement('canvas')
const src = source.getContext('2d', { willReadFrequently: true })
let invalid = false,
  epoch = 0
function sample() {
  epoch++
  $('file').value = ''
  invalid = false
  source.width = 800
  source.height = 600
  const g = src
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
  update()
}
$('demo').onclick = sample
$('file').onchange = async (e) => {
  const file = e.target.files[0]
  if (!file) return
  const k = ++epoch
  try {
    if (
      !['image/png', 'image/jpeg', 'image/webp'].includes(file.type) ||
      file.size > 16000000
    )
      throw Error()
    const bmp = await createImageBitmap(file)
    if (k !== epoch) {
      bmp.close()
      return
    }
    const s = Math.min(1, 1400 / Math.max(bmp.width, bmp.height))
    source.width = Math.max(1, Math.round(bmp.width * s))
    source.height = Math.max(1, Math.round(bmp.height * s))
    src.drawImage(bmp, 0, 0, source.width, source.height)
    bmp.close()
    invalid = false
  } catch {
    invalid = true
  }
  update()
}
function png(canvas, name) {
  canvas.toBlob((blob) => {
    if (blob) download(name + '.png', blob)
    else $('status').textContent = tr('PNG export failed', 'PNG 导出失败')
  })
}

const art = $('art'),
  g = art.getContext('2d')

function mirror(ctx, src) {
  const w = src.width,
    h = src.height
  for (let i = 0; i < 4; i++) {
    ctx.save()
    const x = i % 2,
      y = i >> 1
    ctx.translate(2 * w * x, 2 * h * y)
    ctx.scale(x ? -1 : 1, y ? -1 : 1)
    ctx.drawImage(src, 0, 0)
    ctx.restore()
  }
}
function render() {
  const w = source.width,
    h = source.height,
    m = val('mode'),
    s = [1, 3, 2][m]
  const p = (...a) => src.getImageData(...a).data
  $('readout').textContent =
    tr('Mean RGB gap', 'RGB 平均差') +
    ' / 255\n↔ ' +
    mismatch(p(0, 0, 1, h), p(w - 1, 0, 1, h)) +
    '   ↕ ' +
    mismatch(p(0, 0, w, 1), p(0, h - 1, w, 1))
  art.width = s * w
  art.height = s * h
  const x = Math.floor(w / 2),
    y = Math.floor(h / 2)
  if (m === 2) mirror(g, source)
  else
    for (let i = 0; i < (m ? 3 : 2); i++)
      for (let j = 0; j < (m ? 3 : 2); j++)
        g.drawImage(
          source,
          m ? i * w : x - w + i * w,
          m ? j * h : y - h + j * h,
        )
  if ($('lines').checked) {
    g.strokeStyle = '#c4f56e'
    g.lineWidth = Math.max(1, art.width / 550)
    g.setLineDash([5 * g.lineWidth, 3 * g.lineWidth])
    g.beginPath()
    for (let i = 1; i < Math.max(2, s); i++) {
      g.moveTo(m ? w * i : x, 0)
      g.lineTo(m ? w * i : x, art.height)
      g.moveTo(0, m ? h * i : y)
      g.lineTo(art.width, m ? h * i : y)
    }
    g.stroke()
  }
  $('status').textContent = invalid
    ? tr(
        'Unsupported file. Previous image retained.',
        '文件不受支持，已保留原图',
      )
    : tr('Mirror output  ', '导出尺寸  ') + 2 * w + ' × ' + 2 * h
}
$('save').onclick = () => {
  const c = document.createElement('canvas')
  c.width = source.width * 2
  c.height = source.height * 2
  mirror(c.getContext('2d'), source)
  png(c, 'seam-lattice')
}
sample()

init()
