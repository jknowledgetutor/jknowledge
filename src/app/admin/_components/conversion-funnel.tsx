// Server-safe presentational funnel — proportional bars, no chart lib needed.
// Stages are independent counts (not a strict AND-funnel), each shown as a
// share of the first stage. Forest Ink green is allowed here: DESIGN.md lists
// progress bars as a sanctioned use.

export type FunnelStage = { label: string; count: number }

export function ConversionFunnel({ stages }: { stages: FunnelStage[] }) {
  const base = stages[0]?.count || 1

  return (
    <div className="space-y-4">
      {stages.map((s) => {
        const pct = Math.round((s.count / base) * 100)
        return (
          <div key={s.label}>
            <div className="mb-1.5 flex items-baseline justify-between text-sm">
              <span className="font-medium text-gray-700">{s.label}</span>
              <span className="tabular-nums text-gray-500">
                {s.count.toLocaleString("th-TH")} คน · {pct}%
              </span>
            </div>
            <div className="h-3 w-full overflow-hidden rounded-full bg-gray-100">
              <div
                className="h-full rounded-full bg-green-600 transition-[width]"
                style={{ width: `${Math.min(100, pct)}%` }}
              />
            </div>
          </div>
        )
      })}
    </div>
  )
}
