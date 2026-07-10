import { notFound } from "next/navigation"
import type { Metadata } from "next"
import Link from "next/link"
import Header from "@/components/layout/header"
import { SiteFooter } from "@/components/layout/site-footer"
import { getMBTIProfileByType } from "@/server/mbti-queries"
import { cn } from "@/lib/utils"
import { MBTI_ROLE_META } from "@/types/mbti"
import { Breadcrumb } from "@/components/ui/breadcrumb"
import { Check, X, Brain, BarChart2, GraduationCap, Briefcase, BookOpen, AlertTriangle, Share2, Sparkles } from "lucide-react"
import { MBTIFacultyList, MBTIFacultyListCTA } from "@/features/mbti/components/mbti-faculty-list"
import { MBTICharacter } from "@/features/mbti/components/mbti-character"

interface Props {
  params: Promise<{ type: string }>
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { type } = await params
  const profile = await getMBTIProfileByType(type)
  if (!profile) return {}
  return {
    title: `${profile.type} ${profile.nickname} — บุคลิกภาพ MBTI | Jknowledge`,
    description: profile.tagline + " · " + profile.description.slice(0, 120),
    openGraph: {
      title: `ฉันเป็น ${profile.type} — ${profile.nickname}`,
      description: profile.tagline,
      type: "website",
    },
    twitter: {
      card: "summary",
      title: `ฉันเป็น ${profile.type} — ${profile.nickname}`,
      description: profile.tagline,
    },
  }
}

export const revalidate = 86400

// Pre-build all 16 MBTI type pages at build time → served from CDN edge on first visit
export function generateStaticParams() {
  return [
    "INTJ", "INTP", "ENTJ", "ENTP",
    "INFJ", "INFP", "ENFJ", "ENFP",
    "ISTJ", "ISFJ", "ESTJ", "ESFJ",
    "ISTP", "ISFP", "ESTP", "ESFP",
  ].map((type) => ({ type }))
}

export default async function MBTITypePage({ params }: Props) {
  const { type } = await params
  const profile = await getMBTIProfileByType(type)
  if (!profile) notFound()
  const roleMeta = MBTI_ROLE_META[profile.role]

  return (
    <div className="flex min-h-screen flex-col">
      <Header />

      <main className="flex-1 bg-gray-50">
        {/* Hero banner */}
        <div className="bg-white border-b border-gray-100">
          <div className="mx-auto max-w-2xl px-4 py-8">
            <div className="mb-4">
              <Breadcrumb items={[
                { label: "แนะนำคณะ (MBTI)", href: "/mbti" },
                { label: profile.type },
              ]} />
            </div>

            <div className="text-center">
              <div className="relative mx-auto flex h-56 w-56 items-center justify-center">
                <div className={cn("absolute inset-0 rounded-full blur-2xl", roleMeta.glow)} />
                <Sparkles
                  className={cn("absolute -right-1 top-6 h-5 w-5 motion-safe:animate-idle-breathe", roleMeta.sparkleMain)}
                  style={{ animationDelay: "0.4s" }}
                />
                <Sparkles
                  className={cn("absolute -left-2 bottom-10 h-4 w-4 motion-safe:animate-idle-breathe", roleMeta.sparkleSoft)}
                  style={{ animationDelay: "1.1s" }}
                />
                <MBTICharacter
                  type={profile.type}
                  size={208}
                  priority
                  playful
                  className="relative h-52 w-52"
                />
              </div>
              <div className="mt-2">
                <h1 className={cn("text-5xl font-black tracking-wide", profile.color)}>
                  {profile.type}
                </h1>
                <p className="mt-2 text-xl font-semibold text-gray-800">
                  "{profile.nickname}"
                </p>
                <p className="mt-2 text-sm text-gray-500">{profile.tagline}</p>
                {/* Role badge */}
                <span className={cn(
                  "mt-3 inline-block rounded-full border px-3 py-1 text-xs font-semibold",
                  roleMeta.bg, roleMeta.color
                )}>
                  {roleMeta.label}
                </span>
              </div>

              {/* Strengths */}
              <div className="mt-4 flex flex-wrap justify-center gap-2">
                {profile.strengths.map((s) => (
                  <span
                    key={s}
                    className="inline-flex items-center gap-1 rounded-full bg-green-50 px-3 py-1 text-xs font-medium text-green-700"
                  >
                    <Check className="h-3 w-3" /> {s}
                  </span>
                ))}
              </div>
            </div>
          </div>
        </div>

        <div className="mx-auto max-w-2xl px-4 py-8 space-y-5">
          {/* Description */}
          <div className="rounded-2xl border border-gray-200 bg-white p-6">
            <div className="flex items-center gap-1.5 text-sm font-semibold text-gray-700 mb-3">
              <Brain className="h-4 w-4" />
              บุคลิกภาพ
            </div>
            <p className="text-sm text-gray-700 leading-relaxed">{profile.description}</p>
          </div>

          {/* Weaknesses */}
          <div className="rounded-2xl border border-gray-200 bg-white p-6">
            <div className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-orange-600 mb-3">
              <X className="h-3.5 w-3.5" />
              จุดที่ควรพัฒนา
            </div>
            <div className="flex flex-wrap gap-2">
              {profile.weaknesses.map((w) => (
                <span
                  key={w}
                  className="rounded-full bg-orange-50 px-3 py-1 text-xs font-medium text-orange-700"
                >
                  {w}
                </span>
              ))}
            </div>
          </div>

          {/* Study style */}
          <div className="rounded-2xl border border-gray-200 bg-white p-6">
            <div className="flex items-center gap-1.5 text-sm font-semibold text-gray-700 mb-3">
              <BookOpen className="h-4 w-4" />
              สไตล์การเรียนของคุณ
            </div>
            <p className="text-sm text-gray-700 leading-relaxed">{profile.studyStyle}</p>
          </div>

          {/* Dimension breakdown */}
          <div className="rounded-2xl border border-gray-200 bg-white p-6">
            <div className="flex items-center gap-1.5 text-sm font-semibold text-gray-700 mb-4">
              <BarChart2 className="h-4 w-4" />
              มิติบุคลิกภาพ
            </div>
            <div className="grid grid-cols-4 gap-3">
              {(["EI", "SN", "TF", "JP"] as const).map((dim) => {
                const dominant = profile.type[["EI", "SN", "TF", "JP"].indexOf(dim)]
                const colors: Record<string, string> = {
                  E: "bg-blue-100 text-blue-800", I: "bg-indigo-100 text-indigo-800",
                  S: "bg-yellow-100 text-yellow-800", N: "bg-orange-100 text-orange-800",
                  T: "bg-purple-100 text-purple-800", F: "bg-pink-100 text-pink-800",
                  J: "bg-green-100 text-green-800", P: "bg-teal-100 text-teal-800",
                }
                const labels: Record<string, string> = {
                  E: "ได้พลังจากผู้คน", I: "ได้พลังจากโลกภายใน",
                  S: "ยึดความเป็นจริง", N: "เชื่อในสัญชาตญาณ",
                  T: "ตัดสินด้วยเหตุผล", F: "ตัดสินด้วยความรู้สึก",
                  J: "ชอบความเป็นระเบียบ", P: "ยืดหยุ่นเปิดกว้าง",
                }
                return (
                  <div
                    key={dim}
                    className={cn(
                      "flex flex-col items-center rounded-xl py-3 px-2",
                      colors[dominant]
                    )}
                  >
                    <span className="text-2xl font-black">{dominant}</span>
                    <span className="text-[10px] font-medium mt-1 text-center leading-tight">
                      {labels[dominant]}
                    </span>
                  </div>
                )
              })}
            </div>
          </div>

          {/* Faculty recommendations — real DB-linked rows with cutoffs */}
          <div className="rounded-2xl border border-gray-200 bg-white p-6">
            <div className="mb-1 flex items-center gap-1.5 text-sm font-semibold text-gray-700">
              <GraduationCap className="h-4 w-4" />
              คณะที่เหมาะกับ {profile.type}
            </div>
            <p className="mb-4 text-xs text-gray-500">
              เรียงตามความเข้ากันได้ของบุคลิกและคะแนนล่าสุดจากระบบ
            </p>
            <MBTIFacultyList type={profile.type} limit={10} variant="full" source="type_page" />
            <MBTIFacultyListCTA type={profile.type} />
          </div>

          {/* Careers */}
          <div className="rounded-2xl border border-gray-200 bg-white p-6">
            <div className="flex items-center gap-1.5 text-sm font-semibold text-gray-700 mb-3">
              <Briefcase className="h-4 w-4" />
              อาชีพที่เหมาะกับ {profile.type}
            </div>
            <div className="flex flex-wrap gap-2">
              {profile.careers.map((c) => (
                <span
                  key={c}
                  className="rounded-full border border-gray-200 bg-gray-50 px-3 py-1 text-xs text-gray-600"
                >
                  {c}
                </span>
              ))}
            </div>
          </div>

          {/* Disclaimer */}
          <p className="flex items-center justify-center gap-1.5 text-xs text-gray-400 text-center px-4">
            <AlertTriangle className="h-3 w-3 flex-shrink-0" />
            ผลลัพธ์นี้เป็นเพียงการประมาณการ ไม่ใช่การวินิจฉัยทางจิตวิทยา
          </p>

          {/* 16 types grid */}
          <div className="rounded-2xl border border-gray-200 bg-white p-6">
            <div className="flex items-center gap-1.5 text-sm font-semibold text-gray-700 mb-4">
              <Brain className="h-4 w-4" />
              บุคลิกภาพ MBTI ทั้ง 16 ประเภท
            </div>
            <div className="grid grid-cols-4 gap-2">
              {(["INTJ","INTP","ENTJ","ENTP","INFJ","INFP","ENFJ","ENFP","ISTJ","ISFJ","ESTJ","ESFJ","ISTP","ISFP","ESTP","ESFP"] as const).map((t) => {
                const isCurrent = t === profile.type
                return (
                  <Link
                    key={t}
                    href={`/mbti/${t}`}
                    className={cn(
                      "rounded-xl py-2.5 text-center text-xs font-bold transition-all",
                      isCurrent
                        ? "bg-green-600 text-white shadow-sm scale-105"
                        : "bg-gray-50 text-gray-500 hover:bg-green-50 hover:text-green-700"
                    )}
                  >
                    {t}
                  </Link>
                )
              })}
            </div>
          </div>

          {/* CTA */}
          <div className="rounded-2xl border border-green-100 bg-green-50 p-5 text-center">
            <p className="text-sm font-semibold text-green-900 mb-1">
              ยังไม่รู้บุคลิกภาพของตัวเอง?
            </p>
            <p className="text-xs text-green-700 mb-3">
              ทำแบบทดสอบ 20 ข้อ ใช้เวลาเพียง ~3 นาที
            </p>
            <Link
              href="/mbti"
              className="inline-flex items-center gap-1.5 rounded-xl bg-green-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-green-700 transition-colors"
            >
              <Brain className="h-4 w-4" /> ทำแบบทดสอบ MBTI →
            </Link>
          </div>
        </div>
      </main>

      <SiteFooter />
    </div>
  )
}
