import type { MedusaRequest, MedusaResponse } from "@medusajs/framework/http"
import { ApeksProductInput, createApeksProduct, listHydratedProducts } from "../../../lib/apeks-product-helper"

export async function GET(req: MedusaRequest, res: MedusaResponse) {
  try {
    const products = await listHydratedProducts(req.scope)
    res.setHeader("Cache-Control", "no-store")
    res.json({ products })
  } catch (error) {
    const message = (error as any)?.message || (error instanceof Error ? error.message : "Ошибка загрузки товаров")
    res.status(400).json({ message })
  }
}

export async function POST(req: MedusaRequest, res: MedusaResponse) {
  try {
    const body = (req.body || {}) as ApeksProductInput
    const product = await createApeksProduct(req.scope, body)
    res.json({ product })
  } catch (error) {
    const message = (error as any)?.message || (error instanceof Error ? error.message : "Ошибка создания товара")
    res.status(400).json({ message })
  }
}
