import type { MedusaRequest, MedusaResponse } from "@medusajs/framework/http"
import { ApeksProductInput, getHydratedProduct, updateApeksProduct } from "../../../../lib/apeks-product-helper"

function extractErrorMessage(error: unknown, fallback: string): string {
  if (error instanceof Error && error.message) return error.message
  if (error && typeof error === "object" && "message" in error && typeof (error as any).message === "string") {
    return (error as any).message
  }
  return fallback
}

export async function GET(req: MedusaRequest, res: MedusaResponse) {
  try {
    const data = await getHydratedProduct(req.scope, req.params.id)
    if (!data) {
      return res.status(404).json({ message: "Товар не найден" })
    }
    res.setHeader("Cache-Control", "no-store")
    res.json({ product: data.hydrated })
  } catch (error) {
    res.status(400).json({ message: extractErrorMessage(error, "Ошибка чтения товара") })
  }
}

export async function POST(req: MedusaRequest, res: MedusaResponse) {
  try {
    const body = (req.body || {}) as ApeksProductInput
    const product = await updateApeksProduct(req.scope, req.params.id, body)
    res.json({ product })
  } catch (error) {
    res.status(400).json({ message: extractErrorMessage(error, "Ошибка обновления товара") })
  }
}
