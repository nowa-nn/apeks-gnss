import type { MedusaRequest, MedusaResponse } from "@medusajs/framework/http"
import { pullTelegramOutboxJobs, verifyTelegramRelaySecret } from "../../../lib/notifications"

export async function GET(req: MedusaRequest, res: MedusaResponse) {
  res.setHeader("Cache-Control", "no-store")
  if (!verifyTelegramRelaySecret(req.headers["x-relay-secret"])) {
    return res.status(403).json({ ok: false, message: "Forbidden" })
  }
  const limitRaw = Number(req.query?.limit)
  const limit = Number.isFinite(limitRaw) && limitRaw > 0 ? Math.min(25, Math.floor(limitRaw)) : 10
  const jobs = pullTelegramOutboxJobs(limit)
  return res.json({ ok: true, jobs })
}
