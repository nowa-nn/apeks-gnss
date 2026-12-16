import type { MedusaRequest, MedusaResponse } from "@medusajs/framework/http"
import { listSiteLeads } from "../../../lib/leads-storage"
import { getNotificationsStatus } from "../../../lib/notifications"

export async function GET(_req: MedusaRequest, res: MedusaResponse) {
  res.setHeader("Cache-Control", "no-store")
  return res.json({
    leads: listSiteLeads(),
    status: getNotificationsStatus(),
  })
}
