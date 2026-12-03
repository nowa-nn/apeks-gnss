import type { MedusaRequest, MedusaResponse } from "@medusajs/framework/http"
import { ContainerRegistrationKeys } from "@medusajs/framework/utils"
import { ApeksProductInput, createApeksProduct, hydrateApeksProduct } from "../../../lib/apeks-product-helper"

export async function GET(req: MedusaRequest, res: MedusaResponse) {
  try {
    const query = req.scope.resolve(ContainerRegistrationKeys.QUERY)
    const { data } = await query.graph({
      entity: "product",
      fields: [
        "id",
        "title",
        "subtitle",
        "description",
        "handle",
        "status",
        "thumbnail",
        "metadata",
        "categories.*",
        "images.*",
        "options.*",
        "options.values.*",
        "variants.*",
        "variants.prices.*",
      ],
    })
    const products = (data || []).map(hydrateApeksProduct)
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
