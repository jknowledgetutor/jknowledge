// One-off: grant the "admin" role to a Supabase Auth user via app_metadata.
// Usage: npx tsx scripts/set-admin-role.ts <email>
import { createClient } from "@supabase/supabase-js"

function createAdminClient() {
  const secretKey = process.env.SUPABASE_SECRET_KEY
  if (!secretKey) throw new Error("SUPABASE_SECRET_KEY is not set")
  return createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, secretKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  })
}

async function main() {
  const email = process.argv[2]
  if (!email) {
    console.error("Usage: npx tsx scripts/set-admin-role.ts <email>")
    process.exit(1)
  }

  const supabase = createAdminClient()

  // auth.admin has no "get by email" — page through listUsers to find it.
  let user
  for (let page = 1; !user; page++) {
    const { data, error } = await supabase.auth.admin.listUsers({ page, perPage: 200 })
    if (error) throw error
    user = data.users.find(u => u.email === email)
    if (data.users.length < 200) break
  }
  if (!user) {
    console.error(`No user found with email ${email}`)
    process.exit(1)
  }

  const { data, error } = await supabase.auth.admin.updateUserById(user.id, {
    app_metadata: { ...user.app_metadata, role: "admin" },
  })
  if (error) throw error

  console.log(`OK — ${email} (${user.id}) is now admin.`)
  console.log("app_metadata:", data.user.app_metadata)
}

main().catch(err => {
  console.error(err)
  process.exit(1)
})
