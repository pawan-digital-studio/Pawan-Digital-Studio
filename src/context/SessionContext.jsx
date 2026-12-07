import {
  useCallback,
  useEffect,
  useMemo,
  useState,
} from 'react'
import { SessionContext } from './sessionContext.js'
import { authRequest } from '../utils/authApi.js'
import { normalizeThemePreference } from '../utils/theme.js'
import { useTheme } from './useTheme.js'

export function SessionProvider({ children }) {
  const { setThemePreference } = useTheme()
  const [user, setUser] = useState(null)
  const [loading, setLoading] = useState(true)
  const [sessionError, setSessionError] = useState('')

  useEffect(() => {
    let active = true
    authRequest('/me')
      .then((result) => {
        if (!active) return
        setUser(result.user)
        setThemePreference(normalizeThemePreference(result.user.themePreference))
        setSessionError('')
      })
      .catch((error) => {
        if (!active) return
        if (error.status === 401) {
          setUser(null)
          setSessionError('')
        } else {
          setSessionError(error.message)
        }
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => { active = false }
  }, [setThemePreference])

  const signIn = useCallback(async (credentials) => {
    const result = await authRequest('/login', {
      method: 'POST',
      body: credentials,
    })
    if (result.requiresTwoFactor) {
      setSessionError('')
      return result
    }

    setUser(result.user)
    setThemePreference(normalizeThemePreference(result.user.themePreference))
    setSessionError('')
    return result.user
  }, [setThemePreference])

  const signInWithGoogle = useCallback(async (credential) => {
    const result = await authRequest('/google', {
      method: 'POST',
      body: { credential },
    })
    if (result.requiresTwoFactor) {
      setSessionError('')
      return result
    }
    setUser(result.user)
    setThemePreference(normalizeThemePreference(result.user.themePreference))
    setSessionError('')
    return result.user
  }, [setThemePreference])

  const completeTwoFactorLogin = useCallback(async (code) => {
    const result = await authRequest('/2fa/verify-login', {
      method: 'POST',
      body: { code },
    })
    setUser(result.user)
    setThemePreference(normalizeThemePreference(result.user.themePreference))
    setSessionError('')
    return result.user
  }, [setThemePreference])

  const signOut = useCallback(async () => {
    await authRequest('/logout', { method: 'POST' })
    setUser(null)
  }, [])

  const updateProfile = useCallback(async (profile) => {
    const result = await authRequest('/me', {
      method: 'PATCH',
      body: profile,
    })
    setUser(result.user)
    return result.user
  }, [])

  const changePassword = useCallback(async (passwords) => {
    return authRequest('/change-password', {
      method: 'POST',
      body: passwords,
    })
  }, [])

  const updateThemePreference = useCallback(async (value) => {
    const nextPreference = normalizeThemePreference(value)
    const previousPreference = user?.themePreference || 'system'
    setThemePreference(nextPreference)

    if (!user) return nextPreference

    try {
      const result = await authRequest('/theme', {
        method: 'PATCH',
        body: { themePreference: nextPreference },
      })
      setUser((currentUser) => currentUser
        ? { ...currentUser, themePreference: result.themePreference }
        : currentUser)
      return result.themePreference
    } catch (error) {
      setThemePreference(previousPreference)
      throw error
    }
  }, [setThemePreference, user])

  const value = useMemo(() => ({
    user,
    setUser,
    loading,
    sessionError,
    signIn,
    signInWithGoogle,
    completeTwoFactorLogin,
    signOut,
    updateProfile,
    changePassword,
    updateThemePreference,
  }), [
    changePassword,
    completeTwoFactorLogin,
    loading,
    sessionError,
    signIn,
    signInWithGoogle,
    signOut,
    updateProfile,
    updateThemePreference,
    user,
  ])

  return <SessionContext.Provider value={value}>{children}</SessionContext.Provider>
}
