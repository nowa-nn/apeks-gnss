import type { MedusaRequest, MedusaResponse } from "@medusajs/framework/http"
import { importApeksCatalog } from "../../../../lib/apeks-catalog-io"

export async function POST(req: MedusaRequest, res: MedusaResponse) {
  try {
    const body = (req.body || {}) as {
      content?: unknown
      format?: "auto" | "json" | "csv"
      mode?: "upsert" | "create_missing"
      restore_filters?: boolean
    }
    const result = await importApeksCatalog(req.scope, {
      content: body.content !== undefined ? body.content : req.body,
      format: body.format || "auto",
      mode: body.mode || "upsert",
      restore_filters: body.restore_filters !== false,
    })
    res.json(result)
  } catch (error) {
    const message = error instanceof Error ? error.message : "Ошибка импорта каталога"
    res.status(400).json({ message })
  }
}
