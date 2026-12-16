import type { MedusaRequest, MedusaResponse } from "@medusajs/framework/http"
import { getNotificationsStatus, probeTelegramConnection } from "../../../../lib/notifications"

export async function GET(req: MedusaRequest, res: MedusaResponse) {
  res.setHeader("Cache-Control", "no-store")
  const status = getNotificationsStatus()
  if (req.query?.probe === "1" || req.query?.probe === "true") {
    const probe = await probeTelegramConnection()
    return res.json({ ...status, probe })
  }
  return res.json(status)
}
