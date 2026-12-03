import type { MedusaRequest, MedusaResponse } from "@medusajs/framework/http"
import { Modules } from "@medusajs/framework/utils"
import {
  createProductCategoriesWorkflow,
  deleteProductCategoriesWorkflow,
  updateProductCategoriesWorkflow,
} from "@medusajs/medusa/core-flows"
import { DEFAULT_CATALOG_FILTERS } from "../../../lib/apeks-filters"
import { slugifyRu } from "../../../lib/apeks-product-helper"
import { getCmsState, saveCmsState } from "../../../lib/cms-storage"

export async function GET(req: MedusaRequest, res: MedusaResponse) {
  try {
    const productService = req.scope.resolve(Modules.PRODUCT)
    const cats = await productService.listProductCategories({}, { order: { rank: "ASC" } })
    const cms = await getCmsState(req.scope, "catalog_filters")
    const filters = cms.current?.data || DEFAULT_CATALOG_FILTERS
    res.setHeader("Cache-Control", "no-store")
    res.json({
      categories: cats,
      filters,
      filters_version: cms.current?.version || null,
      storefront_url: cms.storefront_url,
    })
  } catch (error) {
    const message = error instanceof Error ? error.message : "Ошибка загрузки настроек каталога"
    res.status(400).json({ message })
  }
}

export async function POST(req: MedusaRequest, res: MedusaResponse) {
  try {
    const body = (req.body || {}) as {
      action?: "save_filters" | "create_category" | "update_category" | "delete_category"
      filters?: unknown
      category?: { id?: string; name?: string; handle?: string; is_active?: boolean; rank?: number }
    }

    if (body.action === "create_category") {
      const name = String(body.category?.name || "").trim()
      if (!name) throw new Error("Укажите название категории")
      const handle = String(body.category?.handle || "").trim() || slugifyRu(name)
      const { result } = await createProductCategoriesWorkflow(req.scope).run({
        input: {
          product_categories: [
            {
              name,
              handle,
              is_active: body.category?.is_active !== false,
              rank: typeof body.category?.rank === "number" ? body.category.rank : undefined,
            },
          ],
        },
      })
      return res.json({ created: result[0] })
    }

    if (body.action === "update_category" && body.category?.id) {
      const { result } = await updateProductCategoriesWorkflow(req.scope).run({
        input: {
          selector: { id: body.category.id },
          update: {
            ...(body.category.name !== undefined ? { name: body.category.name.trim() } : {}),
            ...(body.category.handle !== undefined ? { handle: slugifyRu(body.category.handle) } : {}),
            ...(body.category.is_active !== undefined ? { is_active: body.category.is_active } : {}),
            ...(typeof body.category.rank === "number" ? { rank: body.category.rank } : {}),
          },
        },
      })
      return res.json({ updated: result[0] })
    }

    if (body.action === "delete_category" && body.category?.id) {
      await deleteProductCategoriesWorkflow(req.scope).run({
        input: [body.category.id],
      })
      return res.json({ deleted: body.category.id })
    }

    const saved = await saveCmsState(req.scope, "catalog_filters", body.filters)
    res.json({ saved })
  } catch (error) {
    const message = error instanceof Error ? error.message : "Ошибка сохранения настроек каталога"
    res.status(400).json({ message })
  }
}
