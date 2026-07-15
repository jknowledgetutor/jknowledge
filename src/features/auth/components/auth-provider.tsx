"use client"

import {
  createContext,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react"
import type { User } from "@supabase/supabase-js"
import { createClient } from "@/lib/supabase/client"
import { migrateAnonymousData } from "@/features/auth/lib/post-auth"

interface AuthContextValue {
  user: User | null
  /** false until the first getUser() resolves — gate UI on this to avoid a signed-out flash */
  isLoaded: boolean
  isSignedIn: boolean
}

const AuthContext = createContext<AuthContextValue>({
  user: null,
  isLoaded: false,
  isSignedIn: false,
})

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null)
  const [isLoaded, setIsLoaded] = useState(false)
  const migratedRef = useRef(false)

  useEffect(() => {
    const supabase = createClient()

    supabase.auth.getUser().then(({ data }) => {
      setUser(data.user)
      setIsLoaded(true)
    })

    const { data: sub } = supabase.auth.onAuthStateChange((event, session) => {
      setUser(session?.user ?? null)
      setIsLoaded(true)
    })

    // OAuth returns with a full page load — /auth/callback appends
    // ?auth_event=signed_in so we know to run anonymous-data migration here
    // (password flows call migrateAnonymousData inline before redirecting).
    const params = new URLSearchParams(window.location.search)
    if (params.get("auth_event") === "signed_in" && !migratedRef.current) {
      migratedRef.current = true
      void migrateAnonymousData().finally(() => {
        params.delete("auth_event")
        const query = params.toString()
        const clean = `${window.location.pathname}${query ? `?${query}` : ""}${window.location.hash}`
        window.history.replaceState(null, "", clean)
      })
    }

    return () => sub.subscription.unsubscribe()
  }, [])

  const value = useMemo(
    () => ({ user, isLoaded, isSignedIn: !!user }),
    [user, isLoaded]
  )

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export function useAuth() {
  return useContext(AuthContext)
}

/** Renders children only when signed in (drop-in for Clerk <Show when="signed-in">). */
export function SignedIn({ children }: { children: React.ReactNode }) {
  const { isLoaded, isSignedIn } = useAuth()
  if (!isLoaded || !isSignedIn) return null
  return <>{children}</>
}

/** Renders children only when signed out (drop-in for Clerk <Show when="signed-out">). */
export function SignedOut({ children }: { children: React.ReactNode }) {
  const { isLoaded, isSignedIn } = useAuth()
  if (!isLoaded || isSignedIn) return null
  return <>{children}</>
}
