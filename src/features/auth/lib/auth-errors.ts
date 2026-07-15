import type { AuthError } from "@supabase/supabase-js"

// Supabase AuthError.code → ข้อความไทย
// Codes: https://supabase.com/docs/guides/auth/debugging/error-codes
const MESSAGES: Record<string, string> = {
  user_not_found:             "ไม่พบบัญชีนี้ในระบบ",
  over_request_rate_limit:    "มีการเรียกใช้งานบ่อยเกินไป กรุณารอสักครู่",
  signup_disabled:            "ระบบปิดรับสมัครสมาชิกชั่วคราว",
  provider_disabled:          "ช่องทางเข้าสู่ระบบนี้ปิดใช้งานอยู่",
  validation_failed:          "ข้อมูลไม่ถูกต้อง กรุณาตรวจสอบอีกครั้ง",
  request_timeout:            "การเชื่อมต่อขัดข้อง กรุณาลองใหม่",
}

const FALLBACK = "เกิดข้อผิดพลาด กรุณาลองใหม่อีกครั้ง"

/** แปลง Supabase AuthError เป็นข้อความไทยสำหรับ toast/banner */
export function getAuthErrorMessage(error: AuthError | null | undefined): string {
  if (!error) return FALLBACK
  return (error.code && MESSAGES[error.code]) || FALLBACK
}
