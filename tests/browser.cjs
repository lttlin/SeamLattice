// Optional offline integration check. Pass a Chrome / Chromium executable.
// A private pipe keeps the session separate from any running browser.
const assert = require('node:assert/strict')
const { spawn } = require('node:child_process')
const { mkdtempSync, rmSync } = require('node:fs')
const { join } = require('node:path')
const { pathToFileURL } = require('node:url')

async function run(executable) {
  if (!executable) throw Error('Usage: node tests/browser.cjs <Chrome executable>')
  const profile = mkdtempSync(join(__dirname, '.seamlattice-browser-'))
  const chrome = spawn(executable, [
    '--headless', '--remote-debugging-pipe', '--user-data-dir=' + profile,
    '--no-first-run', '--no-default-browser-check', '--disable-background-networking',
    '--disable-sync', '--host-resolver-rules=MAP * ~NOTFOUND', 'about:blank',
  ], { stdio: ['ignore', 'ignore', 'ignore', 'pipe', 'pipe'] })
  const closed = new Promise(resolve => chrome.once('close', resolve))
  const pending = new Map()
  const errors = []
  let id = 0, buffer = '', sessionId

  // DevTools pipe messages are NUL-delimited JSON on descriptors 3 and 4.
  function send(method, params = {}) {
    return new Promise((resolve, reject) => {
      const request = { method, params, id: ++id, sessionId }
      const timeout = setTimeout(() => reject(Error('Timeout in ' + method)), 15000)
      pending.set(request.id, reply => {
        clearTimeout(timeout)
        pending.delete(request.id)
        if (reply.error) reject(Error(reply.error.message))
        else resolve(reply.result)
      })
      chrome.stdio[3].write(JSON.stringify(request) + '\0')
    })
  }
  chrome.on('error', error => {
    for (const done of pending.values()) done({ error })
  })
  chrome.stdio[4].setEncoding('utf8')
  chrome.stdio[4].on('data', chunk => {
    const frames = (buffer + chunk).split('\0')
    buffer = frames.pop()
    for (const frame of frames) {
      const msg = JSON.parse(frame)
      pending.get(msg.id)?.(msg)
      if (msg.method === 'Runtime.exceptionThrown')
        errors.push(msg.params.exceptionDetails.exception?.description)
      if (msg.method === 'Network.requestWillBeSent' &&
          /^https?:/.test(msg.params.request.url)) errors.push('Unexpected network request')
    }
  })

  async function evaluate(expression) {
    const response = await send('Runtime.evaluate', {
      expression, awaitPromise: true, returnByValue: true,
    })
    if (response.exceptionDetails) throw Error(response.exceptionDetails.exception.description)
    return response.result.value
  }
  async function open(file) {
    await send('Page.navigate', { url: pathToFileURL(join(__dirname, '..', file)).href })
    for (let i = 0; i < 100; i++) {
      await new Promise(resolve => setTimeout(resolve, 20))
      if (await evaluate('document.readyState === "complete" && !!document.querySelector("#art")'))
        return
    }
    throw Error('Page did not load')
  }
  async function press(key, windowsVirtualKeyCode) {
    for (const type of ['keyDown', 'keyUp']) {
      await send('Input.dispatchKeyEvent', {
        type, key, code: key, windowsVirtualKeyCode,
        text: key === 'Enter' && type === 'keyDown' ? '\r' : '',
      })
    }
  }

  async function checkPeakNames() {
    for (const locale of ['en', 'zh-Hans', 'zh-Hant', 'ja', 'ko', 'es']) {
      for (const direction of ['lr', 'tb']) {
        const rows = await evaluate(`(${readPeaks})('${locale}', '${direction}')`)
        assert.equal(rows.length, 5)
        if (direction === 'lr') assert.ok(rows.some(row => row.visible.includes('Y=466–470')))
        const { nodes } = await send('Accessibility.getFullAXTree')
        const buttons = nodes.filter(node => node.role.value === 'button')
        for (const { visible, edge, axis, gap } of rows) {
          const name = buttons.find(node => node.name.value.startsWith(visible))?.name.value
          assert.ok(name, `${locale} ${direction} missing visible label ${visible}`)
          assert.ok(name.includes(edge) && name.includes(axis) && name.includes(gap), name)
        }
        await press('Enter', 13)
        assert.ok(await evaluate(`document.activeElement.matches('#peaks button[aria-pressed="true"]')
          && document.activeElement.dataset.index === document.querySelector('#position').value`))
      }
    }
  }

  try {
    const { targetId } = await send('Target.createTarget', { url: 'about:blank' })
    sessionId = (await send('Target.attachToTarget', { targetId, flatten: true })).sessionId
    await send('Runtime.enable')
    await send('Network.enable')
    await send('Page.enable')
    await send('Page.addScriptToEvaluateOnNewDocument', {
      source: "Object.defineProperty(navigator, 'languages', {configurable:true, value:['fr','zh-Hant-CN']})",
    })
    await open('index.html')
    assert.equal(await evaluate('document.documentElement.lang'), 'zh-Hant')
    for (const width of [320, 390, 1360]) {
      await send('Emulation.setDeviceMetricsOverride', {
        width, height: 844, deviceScaleFactor: 1, mobile: false,
      })
      await evaluate('(' + checkLanguages + ')()')
      await checkPeakNames()
    }
    await open('index.html')
    assert.equal(await evaluate('document.documentElement.lang'), 'es')
    await evaluate("document.querySelector('#tb').focus()")
    await press('Enter', 13)
    await press('Tab', 9)
    assert.ok(await evaluate("document.activeElement.matches('#peaks button')"))
    await press('Tab', 9)
    await press('Enter', 13)
    assert.ok(await evaluate("document.querySelector('#position').value === document.activeElement.dataset.index"))
    await evaluate('(' + checkImage + ')()')
    await send('Page.addScriptToEvaluateOnNewDocument', {
      source: "Object.defineProperty(window,'localStorage',{get(){throw Error('no storage')}})",
    })
    await open('dist/index.html')
    await evaluate('(' + checkLanguages + ')()')
    assert.deepEqual(errors, [])
    console.log('SeamLattice offline browser checks passed')
  } finally {
    if (chrome.pid && chrome.exitCode === null) {
      sessionId = undefined
      await send('Browser.close').catch(() => chrome.kill())
    }
    const timer = setTimeout(() => chrome.kill(), 2000)
    await closed
    clearTimeout(timer)
    rmSync(profile, { recursive: true, force: true, maxRetries: 4 })
  }
}

// The following functions execute in the isolated page.
function readPeaks(locale, direction) {
  const picker = document.querySelector('#lang')
  picker.value = locale
  picker.dispatchEvent(new Event('change'))
  document.getElementById(direction).click()
  const buttons = [...document.querySelectorAll('#peaks button')]
  buttons.find(button => button.getAttribute('aria-pressed') === 'false').focus()
  return buttons.map(button => ({
    visible: button.innerText.replace(/\s+/g, ' ').trim(),
    edge: document.querySelector('#' + direction + ' [data-t]').textContent,
    axis: document.querySelector('#position').getAttribute('aria-label'),
    gap: document.querySelector('#pair [data-t="gap"]').textContent,
  }))
}

function checkLanguages() {
  const picker = document.querySelector('#lang')
  for (const option of picker.options) {
    picker.value = option.value
    picker.dispatchEvent(new Event('change'))
    const expected = option.value === 'auto' ? 'zh-Hant' : option.value
    if (document.documentElement.lang !== expected) throw Error('Wrong language ' + expected)
    if (document.body.scrollWidth > innerWidth) throw Error('Overflow in ' + expected)
  }
}

async function checkImage() {
  const el = id => document.getElementById(id)
  function expect(value, message) {
    if (!value) throw Error(message)
  }
  const pick = (id, value) => {
    el(id).value = value
    el(id).dispatchEvent(new Event('change'))
  }
  const choose = async file => {
    const data = new DataTransfer()
    data.items.add(file)
    el('file').files = data.files
    await el('file').onchange({ target: el('file') })
  }
  async function fixture(w, h) {
    const tile = document.createElement('canvas')
    tile.width = w
    tile.height = h
    const ctx = tile.getContext('2d')
    ctx.fillRect(0, 0, w, h)
    if (w === 1) ctx.clearRect(0, h - 1, 1, 1)
    else {
      ctx.fillStyle = '#fff'
      ctx.fillRect(4, 1, 1, 1)
      ctx.fillStyle = '#f00'
      ctx.fillRect(3, 2, 1, 1)
    }
    const blob = await new Promise(resolve => tile.toBlob(resolve))
    return new File([blob], 'synthetic.png', { type: 'image/png' })
  }

  expect(el('tb').getAttribute('aria-pressed') === 'true', 'Keyboard direction')
  const odd = await fixture(5, 3)
  await choose(odd)
  expect(el('position').value === '3', 'Top/bottom maximum')
  el('lr').click()
  pick('mode', '1')
  pick('lang', 'en')
  expect(el('lrMean').textContent === '85.0' && el('tbMean').textContent === '17.0', 'Means')
  expect(el('position').value === '1' && el('art').width === 15, 'Selection after translation')
  expect(el('pointA').textContent === 'Right (4, 1)', 'Source coordinates')
  el('lines').click()
  expect(!el('guides').childElementCount, 'Hidden guides')
  el('lines').click()
  expect(el('guides').querySelectorAll('line').length === 4, 'Repeated guides')

  // Capture the generated blob in memory so nothing reaches Downloads.
  let png
  const createURL = URL.createObjectURL
  URL.createObjectURL = blob => {
    png = blob
    return createURL.call(URL, blob)
  }
  HTMLAnchorElement.prototype.click = () => {}
  await el('save').onclick()
  const bitmap = await createImageBitmap(png)
  expect(bitmap.width === 10 && bitmap.height === 6, 'Mirror dimensions')
  const ctx = document.createElement('canvas').getContext('2d')
  ctx.drawImage(bitmap, 0, 0)
  bitmap.close()
  for (let x = 0; x < 10; x++) {
    for (let y = 0; y < 6; y++) {
      const sx = Math.min(x, 9 - x), sy = Math.min(y, 5 - y)
      const expected = sx === 4 && sy === 1 ? '255,255,255,255'
        : sx === 3 && sy === 2 ? '255,0,0,255' : '0,0,0,255'
      expect(ctx.getImageData(x, y, 1, 1).data.join() === expected, 'Unexpected export pixel')
    }
  }
  await choose(new File(['bad'], 'bad.png', { type: 'image/png' }))
  expect(el('status').textContent && el('art').width === 15, 'Keep last image on failure')
  const decode = window.createImageBitmap
  let rejectOld
  window.createImageBitmap = () => new Promise((_, reject) => { rejectOld = reject })
  const pending = choose(odd)
  expect(el('save').disabled, 'Loading')
  window.createImageBitmap = decode
  await choose(await fixture(1, 4))
  rejectOld(Error('old file'))
  await pending
  expect(!el('status').textContent && !el('save').disabled, 'Ignore stale error')
  expect(el('lr').disabled && el('tbMean').textContent === '255.0', 'Alpha against black')
  await choose(await fixture(1, 1))
  expect(el('detail').hidden && el('tb').disabled && el('lr').disabled, 'Single pixel')
  el('demo').click()
  expect(!el('detail').hidden && !el('tb').disabled && !el('lr').disabled, 'Sample recovery')
  pick('lang', 'auto')
  expect(!localStorage.length, 'Preference removed')
  Object.defineProperty(navigator, 'languages', { value: ['ko-KR'] })
  dispatchEvent(new Event('languagechange'))
  expect(document.documentElement.lang === 'ko', 'Follow browser language')
}

run(process.argv[2]).catch(error => {
  console.error(error)
  process.exitCode = 1
})
