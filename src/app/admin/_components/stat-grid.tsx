// Presentational stat cards for the admin dashboard. Server-safe (no client
// hooks) — just renders numbers passed from the page.

export type Stat = { label: string; value: string | number; hint?: string }

export function StatGrid({ stats }: { stats: Stat[] }) {
  return (
    <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
      {stats.map((s) => (
        <div
          key={s.label}
          className="rounded-2xl border border-gray-100 bg-white p-4 text-center"
        >
          <p className="text-2xl font-bold tabular-nums text-gray-900">{s.value}</p>
          <p className="mt-1 text-xs font-medium text-gray-500">{s.label}</p>
          {s.hint && <p className="mt-0.5 text-[11px] text-gray-400">{s.hint}</p>}
        </div>
      ))}
    </div>
  )
}

export function SectionTitle({ children }: { children: React.ReactNode }) {
  return <h2 className="mb-3 text-lg font-bold text-gray-900">{children}</h2>
}
