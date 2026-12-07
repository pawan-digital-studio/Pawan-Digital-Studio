import assert from 'node:assert/strict'
import { test } from 'node:test'
import { resolveAppRoute } from './routes.js'

test('resolves customer, account, admin, and authentication routes', () => {
  assert.deepEqual(resolveAppRoute('/chat'), { type: 'chat' })
  assert.deepEqual(resolveAppRoute('/support/'), { type: 'chat' })
  assert.deepEqual(resolveAppRoute('/settings'), { type: 'account' })
  assert.deepEqual(resolveAppRoute('/admin'), { type: 'admin-dashboard' })
  assert.deepEqual(resolveAppRoute('/admin/dashboard'), { type: 'admin-dashboard' })
  assert.deepEqual(resolveAppRoute('/admin/settings'), { type: 'admin-settings' })
  assert.deepEqual(resolveAppRoute('/admin/support'), { type: 'admin-support' })
  assert.deepEqual(resolveAppRoute('/verify-2fa'), { type: 'two-factor' })
  assert.deepEqual(resolveAppRoute('/reset-password/'), { type: 'reset-password' })
})

test('resolves project pages and marks unknown or malformed routes as not found', () => {
  assert.deepEqual(resolveAppRoute('/projects/brand-site'), {
    type: 'case-study',
    slug: 'brand-site',
  })
  assert.deepEqual(resolveAppRoute('/missing-page'), { type: 'not-found' })
  assert.deepEqual(resolveAppRoute('/projects/%E0%A4%A'), { type: 'not-found' })
})

test('resolves home project query routes without changing normal home routing', () => {
  assert.deepEqual(resolveAppRoute('/'), { type: 'home' })
  assert.deepEqual(resolveAppRoute('/', '?demo=sample'), { type: 'demo', slug: 'sample' })
  assert.deepEqual(
    resolveAppRoute('/', '?case-study=sample'),
    { type: 'case-study', slug: 'sample' },
  )
})
