"use server"

import { currentUser } from "@clerk/nextjs/server"
import { revalidateTag } from "next/cache"
import { isAdmin } from "@/lib/is-admin"
import { CACHE_TAGS, type CacheTag } from "./cache-tags"

const TAG_SET = new Set<string>(CACHE_TAGS)

export type RevalidateResult = { ok: boolean; revalidatedTags: CacheTag[] }

/**
 * Purge cached queries by tag. Admin-only (re-checked here — never trust the
 * client). Accepts only whitelisted tags so arbitrary strings can't be passed.
 * Used by the admin dashboard after a data import to make new TCAS data live
 * immediately instead of waiting out the 30–60 min revalidate TTL.
 */
export async function revalidateCacheAction(tags: CacheTag[]): Promise<RevalidateResult> {
  const user = await currentUser()
  if (!isAdmin(user)) return { ok: false, revalidatedTags: [] }

  const valid = tags.filter((t): t is CacheTag => TAG_SET.has(t))
  // Next 16 requires a stale-window profile as the 2nd arg; "max" = longest
  // stale-while-revalidate window. Works with the unstable_cache tags in queries.ts.
  for (const tag of valid) revalidateTag(tag, "max")

  return { ok: true, revalidatedTags: valid }
}
