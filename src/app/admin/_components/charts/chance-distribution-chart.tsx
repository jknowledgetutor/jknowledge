"use client"

import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, Cell, ResponsiveContainer } from "recharts"
import type { ChanceDistribution } from "@/server/admin-metrics"

// Same semantic mapping as CHANCE_CONFIG (src/utils/analyze.ts), just as hex —
// Recharts can't consume Tailwind classes. "Low" stays a calm slate, never red
// (No Red Alarm Rule — low chance ≠ failure).
const CHANCE_COLOR: Record<"high" | "competitive" | "low", string> = {
  high: "#16a34a",
  competitive: "#eab308",
  low: "#94a3b8",
}

const CHANCE_LABEL: Record<"high" | "competitive" | "low", string> = {
  high: "โอกาสสูง",
  competitive: "แข่งขันได้",
  low: "โอกาสน้อย",
}

export function ChanceDistributionChart({ dist }: { dist: ChanceDistribution }) {
  const data = (["high", "competitive", "low"] as const).map((chance) => ({
    chance,
    label: CHANCE_LABEL[chance],
    count: dist[chance],
  }))

  if (dist.total === 0) {
    return (
      <div className="flex h-[160px] items-center justify-center rounded-xl border border-dashed border-gray-200 bg-gray-50 text-center">
        <p className="text-sm text-gray-400">ยังไม่มีข้อมูล</p>
      </div>
    )
  }

  return (
    <ResponsiveContainer width="100%" height={160}>
      <BarChart data={data} layout="vertical" margin={{ top: 0, right: 16, left: 0, bottom: 0 }}>
        <CartesianGrid strokeDasharray="3 3" stroke="#f0f0f0" horizontal={false} />
        <XAxis type="number" allowDecimals={false} tick={{ fontSize: 11, fill: "#9ca3af" }} tickLine={false} axisLine={false} />
        <YAxis
          type="category"
          dataKey="label"
          tick={{ fontSize: 12, fill: "#374151" }}
          tickLine={false}
          axisLine={false}
          width={80}
        />
        <Tooltip
          cursor={{ fill: "#f9fafb" }}
          contentStyle={{ fontSize: 12, borderRadius: 8, border: "1px solid #e5e7eb" }}
        />
        <Bar dataKey="count" radius={[0, 6, 6, 0]} barSize={22}>
          {data.map((d) => (
            <Cell key={d.chance} fill={CHANCE_COLOR[d.chance]} />
          ))}
        </Bar>
      </BarChart>
    </ResponsiveContainer>
  )
}
