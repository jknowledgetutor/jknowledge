/**
 * Dates shown to users are always in Thai time. Without an explicit timeZone,
 * Intl formats in the runtime's zone — UTC on the server, +7 in the browser —
 * which shows wrong hours and causes hydration mismatches in client components.
 */
export const THAI_TZ = "Asia/Bangkok"

const dateShort = new Intl.DateTimeFormat("th-TH", { timeZone: THAI_TZ, day: "numeric", month: "short", year: "numeric" })
const dateLong = new Intl.DateTimeFormat("th-TH", { timeZone: THAI_TZ, day: "numeric", month: "long", year: "numeric" })
const dateTime = new Intl.DateTimeFormat("th-TH", {
  timeZone: THAI_TZ, day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit",
})
const dayMonth = new Intl.DateTimeFormat("th-TH", { timeZone: THAI_TZ, day: "numeric", month: "short" })
const isoDay = new Intl.DateTimeFormat("en-CA", { timeZone: THAI_TZ }) // en-CA → YYYY-MM-DD

export const formatThaiDate = (d: Date) => dateShort.format(d)
export const formatThaiDateLong = (d: Date) => dateLong.format(d)
export const formatThaiDateTime = (d: Date) => dateTime.format(d)
export const formatThaiDayMonth = (d: Date) => dayMonth.format(d)

/** "YYYY-MM-DD" of the Thai calendar day this moment falls on. */
export const thaiDayKey = (d: Date) => isoDay.format(d)

/** The UTC instant at which a Thai calendar day ("YYYY-MM-DD") starts. */
export const thaiDayStart = (key: string) => new Date(`${key}T00:00:00+07:00`)

/** Thai day key `n` days before `key`. */
export function shiftDayKey(key: string, n: number): string {
  const d = new Date(`${key}T00:00:00Z`)
  d.setUTCDate(d.getUTCDate() - n)
  return d.toISOString().slice(0, 10)
}
