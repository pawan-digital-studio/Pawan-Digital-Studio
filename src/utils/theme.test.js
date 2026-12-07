import assert from 'node:assert/strict'
import { test } from 'node:test'
import {
  applyTheme,
  normalizeThemePreference,
  readStoredThemePreference,
  resolveTheme,
  storeThemePreference,
} from './theme.js'

test('theme preferences resolve to explicit light and dark modes', () => {
  assert.equal(resolveTheme('light', true), 'light')
  assert.equal(resolveTheme('dark', false), 'dark')
})

test('system preference follows the device theme and invalid values fall back safely', () => {
  assert.equal(resolveTheme('system', true), 'dark')
  assert.equal(resolveTheme('system', false), 'light')
  assert.equal(normalizeThemePreference('unknown'), 'system')
})

test('applying a theme updates the document before rendering', () => {
  const root = { dataset: {}, style: {} }
  assert.equal(applyTheme(root, 'system', true), 'dark')
  assert.deepEqual(root.dataset, {
    themePreference: 'system',
    theme: 'dark',
  })
  assert.equal(root.style.colorScheme, 'dark')
})

test('guest theme selections persist locally and invalid saved values fall back to system', () => {
  const values = new Map()
  const storage = {
    getItem: (key) => values.get(key) ?? null,
    setItem: (key, value) => values.set(key, value),
  }

  assert.equal(storeThemePreference(storage, 'dark'), 'dark')
  assert.equal(readStoredThemePreference(storage), 'dark')
  storeThemePreference(storage, 'invalid')
  assert.equal(readStoredThemePreference(storage), 'system')
})
