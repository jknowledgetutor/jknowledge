import type { Metadata } from "next"
import type { ReactNode } from "react"
import Header from "@/components/layout/header"
import { requireAdmin } from "@/lib/admin"

export const metadata: Metadata = {
  title: "Admin — Jknowledge",
  robots: { index: false, follow: false },
}

export default async function AdminLayout({ children }: { children: ReactNode }) {
  // Authoritative gate for every page under /admin. Non-admins get notFound().
  await requireAdmin()

  return (
    <div className="flex min-h-screen flex-col">
      <Header />
      <main className="flex-1 bg-gray-50">
        <div className="mx-auto max-w-5xl px-4 py-8">{children}</div>
      </main>
    </div>
  )
}
