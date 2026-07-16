"use client"

import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer } from "recharts"

type TopFaculty = { facultyId: string; name: string; university: string; count: number }

export function TopFacultiesChart({ faculties }: { faculties: TopFaculty[] }) {
  if (faculties.length === 0) {
    return (
      <div className="flex h-[160px] items-center justify-center rounded-xl border border-dashed border-gray-200 bg-gray-50 text-center">
        <p className="text-sm text-gray-400">ยังไม่มีข้อมูล</p>
      </div>
    )
  }

  // Chart reads top-to-bottom by rank, so reverse for Recharts' bottom-up vertical layout.
  const data = [...faculties]
    .reverse()
    .map((f) => ({ label: `${f.university} · ${f.name}`, count: f.count }))

  return (
    <ResponsiveContainer width="100%" height={Math.max(160, data.length * 32)}>
      <BarChart data={data} layout="vertical" margin={{ top: 0, right: 16, left: 0, bottom: 0 }}>
        <CartesianGrid strokeDasharray="3 3" stroke="#f0f0f0" horizontal={false} />
        <XAxis type="number" allowDecimals={false} tick={{ fontSize: 11, fill: "#9ca3af" }} tickLine={false} axisLine={false} />
        <YAxis
          type="category"
          dataKey="label"
          tick={{ fontSize: 11, fill: "#374151" }}
          tickLine={false}
          axisLine={false}
          width={180}
          tickFormatter={(v: string) => (v.length > 26 ? `${v.slice(0, 26)}…` : v)}
        />
        <Tooltip
          cursor={{ fill: "#f9fafb" }}
          contentStyle={{ fontSize: 12, borderRadius: 8, border: "1px solid #e5e7eb" }}
        />
        <Bar dataKey="count" fill="#16a34a" radius={[0, 6, 6, 0]} barSize={16} />
      </BarChart>
    </ResponsiveContainer>
  )
}
