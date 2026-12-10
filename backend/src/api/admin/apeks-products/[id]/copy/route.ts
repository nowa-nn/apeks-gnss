import type { MedusaRequest, MedusaResponse } from "@medusajs/framework/http"
import { copyApeksProduct } from "../../../../../lib/apeks-product-helper"

export async function POST(req: MedusaRequest, res: MedusaResponse) {
  try {
    const copied = await copyApeksProduct(req.scope, req.params.id)
    res.json({ product: copied })
  } catch (error) {
    const message =
      (error as any)?.message || (error instanceof Error ? error.message : "Ошибка копирования товара")
    res.status(400).json({ message })
  }
}
