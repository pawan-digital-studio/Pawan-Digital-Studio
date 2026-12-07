import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useState,
} from 'react'
import { ThemeContext } from './themeContext.js'
import {
  applyTheme,
  normalizeThemePreference,
  readStoredThemePreference,
  storeThemePreference,
} from '../utils/theme.js'

function getInitialPreference() {
  const earlyPreference = document.documentElement.dataset.themePreference
  if (earlyPreference) return normalizeThemePreference(earlyPreference)

  try {
    return readStoredThemePreference(window.localStorage)
  } catch {
    return 'system'
  }
}

export function ThemeProvider({ children }) {
  const [preference, setPreferenceState] = useState(getInitialPreference)
  const [systemPrefersDark, setSystemPrefersDark] = useState(
    () => window.matchMedia('(prefers-color-scheme: dark)').matches,
  )
  const [storageError, setStorageError] = useState('')

  useEffect(() => {
    const mediaQuery = window.matchMedia('(prefers-color-scheme: dark)')
    const handleChange = (event) => setSystemPrefersDark(event.matches)
    mediaQuery.addEventListener('change', handleChange)
    return () => mediaQuery.removeEventListener('change', handleChange)
  }, [])

  useLayoutEffect(() => {
    applyTheme(document.documentElement, preference, systemPrefersDark)
  }, [preference, systemPrefersDark])

  const setThemePreference = useCallback((value) => {
    const nextPreference = normalizeThemePreference(value)
    setPreferenceState(nextPreference)
    try {
      storeThemePreference(window.localStorage, nextPreference)
      setStorageError('')
    } catch {
      setStorageError('This browser could not save the theme on this device.')
    }
    return nextPreference
  }, [])

  const value = useMemo(() => ({
    preference,
    resolvedTheme: systemPrefersDark && preference === 'system'
      ? 'dark'
      : preference === 'system' ? 'light' : preference,
    setThemePreference,
    storageError,
  }), [preference, setThemePreference, storageError, systemPrefersDark])

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>
}
