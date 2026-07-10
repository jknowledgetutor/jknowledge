// Plain module (NOT "use server") so both client components and the server
// action can import the actual array. A "use server" file may only export async
// functions — importing a const from one gives the client a broken reference.

// Cache tags that exist in unstable_cache() definitions across queries.ts +
// mbti-queries.ts. Keep in sync if new tags are introduced.
export const CACHE_TAGS = ["tcas-scores", "faculties", "universities", "mbti"] as const
export type CacheTag = (typeof CACHE_TAGS)[number]
