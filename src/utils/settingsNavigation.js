export const settingsSectionIds = new Set([
  'profile',
  'security',
  'notifications',
  'appearance',
])
export const adminSettingsSectionIds = new Set([
  'general',
  'admin-profile',
  'account-security',
  'email-2fa',
  'sessions',
  'notifications',
  'appearance',
  'support',
])

export function resolveSettingsSection(search) {
  const section = new URLSearchParams(search).get('section')
  return settingsSectionIds.has(section) ? section : 'profile'
}

export function resolveAdminSettingsSection(search) {
  const section = new URLSearchParams(search).get('section')
  return adminSettingsSectionIds.has(section) ? section : 'general'
}

export function settingsSectionUrl(currentUrl, section) {
  if (!settingsSectionIds.has(section)) {
    throw new Error('Invalid settings section.')
  }

  const url = new URL(currentUrl)
  if (section === 'profile') url.searchParams.delete('section')
  else url.searchParams.set('section', section)
  return `${url.pathname}${url.search}${url.hash}`
}

export function adminSettingsSectionUrl(currentUrl, section) {
  if (!adminSettingsSectionIds.has(section)) {
    throw new Error('Invalid admin settings section.')
  }

  const url = new URL(currentUrl)
  if (section === 'general') url.searchParams.delete('section')
  else url.searchParams.set('section', section)
  return `${url.pathname}${url.search}${url.hash}`
}

export async function changePasswordAndNavigate(changePassword, passwords, navigate) {
  const result = await changePassword(passwords)
  navigate('security', { replace: true })
  return result
}
