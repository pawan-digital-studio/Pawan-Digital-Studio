export const themeStorageKey = 'pds-theme-preference'
export const themePreferences = Object.freeze(['light', 'dark', 'system'])

export function normalizeThemePreference(value) {
  return themePreferences.includes(value) ? value : 'system'
}

export function readStoredThemePreference(storage) {
  try {
    return normalizeThemePreference(storage.getItem(themeStorageKey))
  } catch {
    return 'system'
  }
}

export function storeThemePreference(storage, value) {
  const preference = normalizeThemePreference(value)
  storage.setItem(themeStorageKey, preference)
  return preference
}

export function resolveTheme(preference, systemPrefersDark) {
  const normalizedPreference = normalizeThemePreference(preference)
  return normalizedPreference === 'system'
    ? systemPrefersDark ? 'dark' : 'light'
    : normalizedPreference
}

export function applyTheme(documentElement, preference, systemPrefersDark) {
  const normalizedPreference = normalizeThemePreference(preference)
  const resolvedTheme = resolveTheme(normalizedPreference, systemPrefersDark)
  documentElement.dataset.themePreference = normalizedPreference
  documentElement.dataset.theme = resolvedTheme
  documentElement.style.colorScheme = resolvedTheme
  return resolvedTheme
}
