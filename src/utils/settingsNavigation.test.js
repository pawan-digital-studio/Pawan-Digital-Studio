import assert from 'node:assert/strict'
import { test } from 'node:test'
import {
  adminSettingsSectionUrl,
  changePasswordAndNavigate,
  resolveAdminSettingsSection,
  resolveSettingsSection,
  settingsSectionUrl,
} from './settingsNavigation.js'

test('settings deep links resolve known sections and safely fall back to Profile', () => {
  assert.equal(resolveSettingsSection('?section=security'), 'security')
  assert.equal(resolveSettingsSection('?section=appearance'), 'appearance')
  assert.equal(resolveSettingsSection('?section=admin'), 'profile')
  assert.equal(resolveSettingsSection(''), 'profile')
})

test('admin settings sections resolve and keep their current route', () => {
  assert.equal(resolveAdminSettingsSection('?section=sessions'), 'sessions')
  assert.equal(resolveAdminSettingsSection('?section=unknown'), 'general')
  assert.equal(
    adminSettingsSectionUrl(
      'https://studio.example/admin/settings?next=%2Fchat#security',
      'support',
    ),
    '/admin/settings?next=%2Fchat&section=support#security',
  )
  assert.equal(
    adminSettingsSectionUrl('https://studio.example/admin/settings?section=support', 'general'),
    '/admin/settings',
  )
})

test('settings section navigation preserves unrelated query values and page fragments', () => {
  assert.equal(
    settingsSectionUrl('https://studio.example/account?next=%2Fchat#security', 'security'),
    '/account?next=%2Fchat&section=security#security',
  )
  assert.equal(
    settingsSectionUrl('https://studio.example/account?section=security#profile', 'profile'),
    '/account#profile',
  )
  assert.throws(
    () => settingsSectionUrl('https://studio.example/account', 'admin'),
    /Invalid settings section/,
  )
})

test('successful password change navigates to Security and failed change does not navigate', async () => {
  const navigations = []
  const navigate = (...args) => navigations.push(args)
  const passwords = { currentPassword: 'old', newPassword: 'new' }
  const response = { message: 'Password changed successfully.' }

  assert.equal(
    await changePasswordAndNavigate(async () => response, passwords, navigate),
    response,
  )
  assert.deepEqual(navigations, [['security', { replace: true }]])

  navigations.length = 0
  await assert.rejects(
    changePasswordAndNavigate(async () => { throw new Error('Rejected.') }, passwords, navigate),
    /Rejected/,
  )
  assert.deepEqual(navigations, [])
})
