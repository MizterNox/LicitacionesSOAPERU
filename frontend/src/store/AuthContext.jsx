import { createContext, useContext, useState, useEffect, useCallback } from 'react'
import { apiFetch, authApi, tokenStore, refreshAccessToken, SESSION_EXPIRED_EVENT } from '../lib/api.js'
import { configureSupabase, getSupabase, getAuthConfig, clearOAuthLocation, setSupabaseSession, usesSupabaseSession } from '../lib/supabase.js'

const AuthContext = createContext(null)

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null)
  const [token, setToken] = useState(null)
  const [isLoading, setIsLoading] = useState(true)
  const [isAuthModalOpen, setIsAuthModalOpen] = useState(false)
  const [authModalTab, setAuthModalTab] = useState('login')
  const [sessionNotice, setSessionNotice] = useState(null)
  const [googleEnabled, setGoogleEnabled] = useState(false)

  const clearSession = useCallback(() => {
    tokenStore.clear()
    setToken(null)
    setUser(null)
  }, [])
  const applySession = useCallback(data => {
    tokenStore.set(data.access_token)
    setToken(data.access_token)
    setUser(data.user)
    setSessionNotice(null)
    setIsAuthModalOpen(false)
    return data.user
  }, [])
  const syncSupabaseSession = useCallback(async session => {
    setSupabaseSession(true)
    tokenStore.set(session.access_token)
    const data = await apiFetch('/api/v1/auth/supabase', {method:'POST'})
    return {access_token:session.access_token, user:data.user}
  }, [])

  useEffect(() => {
    let active = true
    let subscription
    let revision = 0
    const sync = async (session, version) => {
      try {
        const data = await syncSupabaseSession(session)
        if (active && version === revision) applySession(data)
      } catch (error) {
        if (active && version === revision) {
          clearSession()
          setSessionNotice(error.message || 'No se pudo sincronizar la cuenta.')
          setIsAuthModalOpen(true)
        }
      } finally { if (active && version === revision) setIsLoading(false) }
    }
    const initialize = async () => {
      try {
        const config = await apiFetch('/api/v1/auth/config')
        if (!active) return
        const client = configureSupabase(config)
        setGoogleEnabled(config.googleEnabled === true)
        if (client) {
          const {data} = client.auth.onAuthStateChange((event, session) => {
            if (!active) return
            if (event === 'SIGNED_OUT') {
              revision++
              if (usesSupabaseSession()) clearSession()
              return
            }
            if (session && event !== 'INITIAL_SESSION') {
              const version = ++revision
              // The SDK holds its session lock here. Schedule API work outside this callback.
              setTimeout(() => { if (active && version === revision) sync(session, version) }, 0)
            }
          })
          subscription = data.subscription
          const {data:sessionData, error} = await client.auth.getSession()
          if (!active) return
          const oauthError = new URL(window.location.href).searchParams.has('error')
          clearOAuthLocation()
          if (error || oauthError) throw Error('No se pudo completar el acceso con Google. Intenta nuevamente.')
          if (sessionData.session) {
            await sync(sessionData.session, ++revision)
            return
          }
          if (config.mode === 'supabase') return
        }
        const restored = await refreshAccessToken({silent:true})
        if (active && restored?.access_token) applySession(restored)
      } catch (error) {
        if (active) {
          clearSession()
          setSessionNotice(error.message || 'No se pudo comprobar la sesión. Recarga la página.')
        }
      } finally { if (active) setIsLoading(false) }
    }
    initialize()
    return () => { active = false; revision++; subscription?.unsubscribe() }
  }, [applySession, clearSession, syncSupabaseSession])

  useEffect(() => {
    const expired = () => {
      clearSession()
      setSessionNotice('Tu sesión ha expirado. Inicia sesión nuevamente para continuar.')
      setAuthModalTab('login')
      setIsAuthModalOpen(true)
    }
    window.addEventListener(SESSION_EXPIRED_EVENT, expired)
    return () => window.removeEventListener(SESSION_EXPIRED_EVENT, expired)
  }, [clearSession])

  const login = async (email, password) => {
    if (getAuthConfig().mode !== 'supabase') {
      setSupabaseSession(false)
      return applySession(await authApi.login({email,password}))
    }
    const {data,error} = await getSupabase().auth.signInWithPassword({email,password})
    if (error) throw Error('No se pudo iniciar sesión. Comprueba el correo, la contraseña y su confirmación.')
    return applySession(await syncSupabaseSession(data.session))
  }
  const register = async (email, password, nombre) => {
    if (getAuthConfig().mode !== 'supabase') {
      setSupabaseSession(false)
      return applySession(await authApi.register({email,password,nombre}))
    }
    const {data,error} = await getSupabase().auth.signUp({email,password,options:{
      data:{full_name:nombre}, emailRedirectTo:window.location.origin+'/dashboard',
    }})
    if (error) throw Error('No se pudo completar el registro. Revisa los datos o utiliza Google.')
    if (!data.session) {
      setSessionNotice('Revisa tu correo y confirma tu cuenta antes de iniciar sesión.')
      setAuthModalTab('login')
      return null
    }
    return applySession(await syncSupabaseSession(data.session))
  }
  const loginWithGoogle = async () => {
    if (!googleEnabled || !getSupabase()) throw Error('El acceso con Google todavía no está configurado.')
    const {error} = await getSupabase().auth.signInWithOAuth({provider:'google', options:{
      redirectTo:window.location.origin+'/dashboard', queryParams:{prompt:'select_account'},
    }})
    if (error) throw Error('No se pudo abrir el acceso con Google. Intenta nuevamente.')
  }
  const logout = async () => {
    try {
      if (getSupabase()) {
        const {error} = await getSupabase().auth.signOut({scope:'local'})
        if (error) setSessionNotice('No se pudo confirmar el cierre remoto. Intenta nuevamente.')
      }
      await authApi.logout()
    } finally { clearSession() }
  }
  const openAuthModal = (tab='login') => { setAuthModalTab(tab); setIsAuthModalOpen(true) }
  const closeAuthModal = () => { setIsAuthModalOpen(false); setSessionNotice(null) }

  return <AuthContext.Provider value={{user, token, isAuthenticated:!!user, isAdmin:user?.rol === 'admin',
    isLoading, login, register, logout, loginWithGoogle, googleEnabled, isAuthModalOpen,
    openAuthModal, closeAuthModal, authModalTab, setAuthModalTab, sessionNotice}}>{children}</AuthContext.Provider>
}
export function useAuth() {
  const context = useContext(AuthContext)
  if (!context) throw Error('useAuth debe usarse dentro de un AuthProvider')
  return context
}
