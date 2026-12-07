import assert from 'node:assert/strict'
import { test } from 'node:test'
import {
  getIndianMobileValidationError,
  isValidIndianMobile,
  normalizeIndianMobile,
} from '../../shared/indianMobile.js'

test('Indian mobile validation accepts valid numbers and normalizes spaces and hyphens', () => {
  assert.equal(isValidIndianMobile('9876543210'), true)
  assert.equal(isValidIndianMobile('6123456789'), true)
  assert.equal(normalizeIndianMobile(' 98765-43210 '), '9876543210')
  assert.equal(isValidIndianMobile(' 98765-43210 '), true)
})

test('Indian mobile validation rejects wrong lengths, prefixes, characters, and repeated digits', () => {
  const invalidNumbers = [
    '987654321',
    '98765432109',
    '98765432109876',
    '5123456789',
    '0123456789',
    '98765abc10',
    '98765+3210',
    '0000000000',
    '9999999999',
    '6666666666',
  ]

  for (const number of invalidNumbers) {
    assert.equal(isValidIndianMobile(number), false, `${number} should be rejected`)
    assert.notEqual(getIndianMobileValidationError(number), '')
  }
})
