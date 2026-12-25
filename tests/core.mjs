import assert from 'node:assert/strict'
import test from 'node:test'
import core from '../core.js'
const { mismatch } = core
test('SeamLattice · mismatch', () => {
  assert.equal(mismatch([0, 0, 0, 255], [255, 255, 255, 255]), '255.0')
  assert.equal(mismatch([0, 0, 0, 0], [255, 255, 255, 0]), '0.0')
})
