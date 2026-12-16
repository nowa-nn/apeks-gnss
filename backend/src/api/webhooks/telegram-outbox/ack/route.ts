import type { MedusaRequest, MedusaResponse } from "@medusajs/framework/http"
import { ackTelegramOutboxJobs, verifyTelegramRelaySecret } from "../../../../lib/notifications"

export async function POST(req: MedusaRequest, res: MedusaResponse) {
  res.setHeader("Cache-Control", "no-store")
  if (!verifyTelegramRelaySecret(req.headers["x-relay-secret"])) {
    return res.status(403).json({ ok: false, message: "Forbidden" })
  }
  const body = (req.body || {}) as {
    results?: Array<{ id?: string; ok?: boolean; error?: string }>
  }
  const items = Array.isArray(body.results)
    ? body.results
        .filter((r) => r && typeof r.id === "string" && r.id.trim())
        .map((r) => ({
          id: String(r.id).trim(),
          ok: Boolean(r.ok),
          error: r.error ? String(r.error).slice(0, 500) : undefined,
        }))
    : []
  const updated = ackTelegramOutboxJobs(items)
  return res.json({ ok: true, updated })
}
