import type { MedusaRequest, MedusaResponse } from "@medusajs/framework/http"
import { ApeksProductInput, getHydratedProduct, updateApeksProduct } from "../../../../lib/apeks-product-helper"

export async function GET(req: MedusaRequest, res: MedusaResponse) {
  try {
    const data = await getHydratedProduct(req.scope, req.params.id)
    if (!data) {
      return res.status(404).json({ message: "Товар не найден" })
    }
    res.setHeader("Cache-Control", "no-store")
    res.json({ product: data.hydrated })
  } catch (error) {
    const message = error instanceof Error ? error.message : "Ошибка чтения товара"
    res.status(400).json({ message })
  }
}

export async function POST(req: MedusaRequest, res: MedusaResponse) {
  try {
    const body = (req.body || {}) as ApeksProductInput
    const product = await updateApeksProduct(req.scope, req.params.id, body)
    res.json({ product })
  } catch (error) {
    const message = error instanceof Error ? error.message : "Ошибка обновления товара"
    res.status(400).json({ message })
  }
}
