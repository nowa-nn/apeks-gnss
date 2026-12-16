import type { MedusaRequest, MedusaResponse } from "@medusajs/framework/http"
import { deleteSiteLead, updateSiteLead } from "../../../../lib/leads-storage"

export async function PATCH(req: MedusaRequest, res: MedusaResponse) {
  const id = String(req.params?.id || "").trim()
  if (!id) {
    return res.status(400).json({ message: "Не указан идентификатор заявки" })
  }
  const body = (req.body || {}) as { status?: string; note?: string }
  const updated = updateSiteLead(id, {
    status: body.status,
    note: body.note,
  })
  if (!updated) {
    return res.status(404).json({ message: "Заявка не найдена" })
  }
  return res.json({ lead: updated })
}

export async function DELETE(req: MedusaRequest, res: MedusaResponse) {
  const id = String(req.params?.id || "").trim()
  if (!id) {
    return res.status(400).json({ message: "Не указан идентификатор заявки" })
  }
  const deleted = deleteSiteLead(id)
  if (!deleted) {
    return res.status(404).json({ message: "Заявка не найдена" })
  }
  return res.json({ id, deleted: true })
}
