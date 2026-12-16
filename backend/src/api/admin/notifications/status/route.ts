import type { MedusaRequest, MedusaResponse } from "@medusajs/framework/http"
import {
  getNotificationsStatus,
  probeTelegramConnection,
  sendAdminTestTelegramPing,
} from "../../../../lib/notifications"

export async function GET(req: MedusaRequest, res: MedusaResponse) {
  res.setHeader("Cache-Control", "no-store")
  const status = getNotificationsStatus()
  if (req.query?.probe === "1" || req.query?.probe === "true") {
    const probe = await probeTelegramConnection()
    return res.json({ ...status, probe })
  }
  return res.json(status)
}

export async function POST(req: MedusaRequest, res: MedusaResponse) {
  res.setHeader("Cache-Control", "no-store")
  try {
    const body = (req.body || {}) as { username?: string }
    const result = await sendAdminTestTelegramPing(body.username || "tsukawa_work")
    return res.json({ ok: true, ...result })
  } catch (error) {
    const message = error instanceof Error ? error.message : "Ошибка отправки теста Telegram"
    return res.status(400).json({ ok: false, message })
  }
}
