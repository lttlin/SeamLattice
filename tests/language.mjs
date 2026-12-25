import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import i18n from '../i18n.js'

const { resolveLanguage, messages } = i18n
const locales = ['en', 'zh-Hans', 'zh-Hant', 'ja', 'ko', 'es']
const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8')

test('choose the first supported browser language, then language, then English', () => {
  for (const [tag, expected] of [
    ['en-AU', 'en'], ['ja-JP', 'ja'], ['ko_KR', 'ko'], ['ES-419', 'es'],
    ['es-MX', 'es'], ['zh', 'zh-Hans'], ['zh-CN', 'zh-Hans'], ['zh-SG', 'zh-Hans'],
    ['zh-tw', 'zh-Hant'], ['zh_HK', 'zh-Hant'], ['zh-MO', 'zh-Hant'],
    ['zh-Hant-CN', 'zh-Hant'], ['zh-hans-TW', 'zh-Hans'], ['zh-Hans-HK', 'zh-Hans'],
    ['zh-Hans-MO', 'zh-Hans'], ['zh-CN-x-hk', 'zh-Hans'],
  ]) {
    assert.equal(resolveLanguage(['de', tag, 'en'], 'ko'), expected, tag)
  }
  assert.equal(resolveLanguage(['fr', 'pt'], 'ko-KR'), 'ko')
  assert.equal(resolveLanguage(undefined, 'ja'), 'ja')
  assert.equal(resolveLanguage(['fr'], 'ar'), 'en')
  assert.equal(resolveLanguage(), 'en')
})

test('one native language selector and complete translations with matching placeholders', () => {
  const select = html.match(/<select id="lang"[^>]*>([\s\S]*?)<\/select>/g)
  assert.equal(select.length, 1)
  assert.deepEqual([...select[0].matchAll(/value="([^"]+)"/g)].map(m => m[1]), ['auto', ...locales])
  assert.deepEqual(Object.keys(messages), locales)
  const keys = Object.keys(messages.en).sort()
  for (const [, key] of html.matchAll(/data-(?:t|label)="([^"]+)"/g)) {
    assert.ok(keys.includes(key), key)
  }
  const slots = text => (text.match(/\{\w+\}/g) || []).sort()
  for (const [locale, dictionary] of Object.entries(messages)) {
    assert.deepEqual(Object.keys(dictionary).sort(), keys, locale)
    for (const key of keys) {
      assert.ok(dictionary[key].trim(), locale + '.' + key)
      assert.deepEqual(slots(dictionary[key]), slots(messages.en[key]), locale + '.' + key)
    }
  }
})
