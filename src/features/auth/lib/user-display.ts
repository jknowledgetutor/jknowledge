import type { User } from "@supabase/supabase-js"

export interface UserDisplay {
  /** Raw metadata fields (what the edit-name form prefills) */
  firstName: string
  lastName:  string
  /** "first last", else Google's full_name, else "" */
  fullName:  string
  /** first_name, else the first word of fullName — for greetings */
  givenName: string
  initials:  string
  avatarUrl: string | null
}

const str = (v: unknown) => (typeof v === "string" ? v.trim() : "")

/** One reading of Supabase user_metadata (Google sets full_name/picture, our form sets first/last). */
export function getUserDisplay(user: Pick<User, "user_metadata" | "email">): UserDisplay {
  const meta = user.user_metadata ?? {}
  const firstName = str(meta.first_name)
  const lastName = str(meta.last_name)
  const fullName = [firstName, lastName].filter(Boolean).join(" ") || str(meta.full_name)
  return {
    firstName,
    lastName,
    fullName,
    givenName: firstName || fullName.split(" ")[0] || "",
    initials: (fullName[0] ?? user.email?.[0] ?? "U").toUpperCase(),
    avatarUrl: str(meta.avatar_url) || str(meta.picture) || null,
  }
}
