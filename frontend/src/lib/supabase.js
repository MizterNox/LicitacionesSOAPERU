import { createClient } from '@supabase/supabase-js'

let client = null
let config = { mode: 'legacy', enabled: false }
let supabaseSession = false

export function configureSupabase(next) {
  config = next
  supabaseSession = next.mode === 'supabase'
  if (next.enabled && !client) {
    client = createClient(next.url, next.publishableKey, {
      auth: { flowType: 'pkce', detectSessionInUrl: true, persistSession: true, autoRefreshToken: true },
    })
  }
  return client
}

export const getSupabase = () => client
export const getAuthConfig = () => config
export const usesSupabaseSession = () => supabaseSession
export const setSupabaseSession = value => { supabaseSession = value }

// Callback contains a short-lived PKCE code, never a backend JWT or a credential in the query.
export function clearOAuthLocation() {
  const url = new URL(window.location.href)
  for (const name of ['code', 'error', 'error_code', 'error_description']) url.searchParams.delete(name)
  window.history.replaceState({}, '', url.pathname + url.search + url.hash)
}
