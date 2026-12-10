import type { MedusaRequest, MedusaResponse } from "@medusajs/framework/http"
import { exportApeksCatalog, serializeCatalogCsv } from "../../../../lib/apeks-catalog-io"

export async function GET(req: MedusaRequest, res: MedusaResponse) {
  try {
    const format = String(req.query?.format || "json").toLowerCase()
    const backup = await exportApeksCatalog(req.scope)
    const stamp = new Date().toISOString().slice(0, 10)
    res.setHeader("Cache-Control", "no-store")

    if (format === "csv") {
      const csv = serializeCatalogCsv(backup)
      res.setHeader("Content-Type", "text/csv; charset=utf-8")
      res.setHeader("Content-Disposition", `attachment; filename="apeks-catalog-${stamp}.csv"`)
      res.send(csv)
      return
    }

    res.setHeader("Content-Type", "application/json; charset=utf-8")
    res.setHeader("Content-Disposition", `attachment; filename="apeks-catalog-${stamp}.json"`)
    res.send(JSON.stringify(backup, null, 2))
  } catch (error) {
    const message = error instanceof Error ? error.message : "Ошибка экспорта каталога"
    res.status(400).json({ message })
  }
}
