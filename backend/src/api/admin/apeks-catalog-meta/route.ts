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

type CategoryRecord = {
  id: string
  name: string
  handle: string
  parent_category_id?: string | null
  rank?: number | null
  is_active?: boolean
}

type SubcategoryInput =
  | string
  | { name?: string; handle?: string; is_active?: boolean; rank?: number }

/** Resolves a non-colliding URL handle for auto-generated categories/subcategories. */
function resolveUniqueHandle(
  desiredName: string,
  explicitHandle: string | undefined,
  usedHandles: Set<string>,
  parentHandle?: string
): string {
  const manual = String(explicitHandle || "").trim()
  if (manual) {
    const clean = slugifyRu(manual)
    if (usedHandles.has(clean.toLowerCase())) {
      throw new Error(`Категория с handle «${clean}» уже существует`)
    }
    usedHandles.add(clean.toLowerCase())
    return clean
  }

  const base = slugifyRu(desiredName)
  if (!usedHandles.has(base.toLowerCase())) {
    usedHandles.add(base.toLowerCase())
    return base
  }
  if (parentHandle) {
    const prefixed = slugifyRu(`${parentHandle}-${base}`)
    if (!usedHandles.has(prefixed.toLowerCase())) {
      usedHandles.add(prefixed.toLowerCase())
      return prefixed
    }
  }
  let idx = 2
  while (usedHandles.has(`${base}-${idx}`.toLowerCase())) {
    idx += 1
  }
  const unique = `${base}-${idx}`
  usedHandles.add(unique.toLowerCase())
  return unique
}

/** Prevents moving a category under itself or any of its descendants. */
function wouldCreateCategoryCycle(
  cats: CategoryRecord[],
  catId: string,
  nextParentId: string
): boolean {
  if (catId === nextParentId) return true
  const parentById = new Map<string, string | null>()
  for (const c of cats) {
    parentById.set(c.id, c.parent_category_id || null)
  }
  let cursor: string | null | undefined = nextParentId
  const visited = new Set<string>()
  while (cursor) {
    if (cursor === catId) return true
    if (visited.has(cursor)) break
    visited.add(cursor)
    cursor = parentById.get(cursor)
  }
  return false
}

export async function GET(req: MedusaRequest, res: MedusaResponse) {
  try {
    const productService = req.scope.resolve(Modules.PRODUCT)
    const cats = await productService.listProductCategories({}, { order: { rank: "ASC" }, take: 500 })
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
    const productService = req.scope.resolve(Modules.PRODUCT)
    const body = (req.body || {}) as {
      action?: "save_filters" | "create_category" | "update_category" | "delete_category"
      filters?: unknown
      category?: {
        id?: string
        name?: string
        handle?: string
        is_active?: boolean
        rank?: number
        parent_category_id?: string | null
      }
      subcategories?: SubcategoryInput[]
    }

    if (body.action === "create_category") {
      const name = String(body.category?.name || "").trim()
      if (!name) throw new Error("Укажите название категории")

      const allCats = (await productService.listProductCategories({}, { take: 500 })) as CategoryRecord[]
      const usedHandles = new Set(
        allCats.map((c) => String(c.handle || "").trim().toLowerCase()).filter(Boolean)
      )

      const rawParentId = body.category?.parent_category_id
      const parentId = typeof rawParentId === "string" && rawParentId.trim() ? rawParentId.trim() : null
      let parentCat: CategoryRecord | undefined
      if (parentId) {
        parentCat = allCats.find((c) => c.id === parentId)
        if (!parentCat) {
          throw new Error("Указанная родительская категория не найдена")
        }
      }

      const handle = resolveUniqueHandle(name, body.category?.handle, usedHandles, parentCat?.handle)
      const siblingCount = allCats.filter((c) => (c.parent_category_id || null) === parentId).length
      const { result } = await createProductCategoriesWorkflow(req.scope).run({
        input: {
          product_categories: [
            {
              name,
              handle,
              is_active: body.category?.is_active !== false,
              parent_category_id: parentId,
              rank: typeof body.category?.rank === "number" ? body.category.rank : siblingCount,
            },
          ],
        },
      })
      const created = result[0]

      // Optionally create nested subcategories right along with the new category
      const rawSubs = Array.isArray(body.subcategories) ? body.subcategories : []
      const subItems = rawSubs
        .map((entry) =>
          typeof entry === "string"
            ? { name: entry.trim() }
            : {
                name: String(entry?.name || "").trim(),
                handle: entry?.handle,
                is_active: entry?.is_active,
                rank: entry?.rank,
              }
        )
        .filter((s) => s.name.length > 0)

      const createdSubcategories: any[] = []
      if (created?.id && subItems.length > 0) {
        const subPayload = subItems.map((sub, idx) => ({
          name: sub.name,
          handle: resolveUniqueHandle(sub.name, sub.handle, usedHandles, created.handle),
          is_active: sub.is_active !== false,
          parent_category_id: created.id,
          rank: typeof sub.rank === "number" ? sub.rank : idx,
        }))
        const { result: subResult } = await createProductCategoriesWorkflow(req.scope).run({
          input: { product_categories: subPayload },
        })
        createdSubcategories.push(...(subResult || []))
      }

      return res.json({ created, created_subcategories: createdSubcategories })
    }

    if (body.action === "update_category" && body.category?.id) {
      const catId = String(body.category.id).trim()
      const allCats = (await productService.listProductCategories({}, { take: 500 })) as CategoryRecord[]
      const update: Record<string, unknown> = {}

      if (body.category.name !== undefined) {
        const nextName = String(body.category.name).trim()
        if (!nextName) throw new Error("Название категории не может быть пустым")
        update.name = nextName
      }
      if (body.category.handle !== undefined) {
        const cleanHandle = slugifyRu(body.category.handle)
        const clash = allCats.find(
          (c) => c.id !== catId && String(c.handle || "").toLowerCase() === cleanHandle.toLowerCase()
        )
        if (clash) throw new Error(`Категория с handle «${cleanHandle}» уже существует`)
        update.handle = cleanHandle
      }
      if (body.category.is_active !== undefined) update.is_active = body.category.is_active
      if (typeof body.category.rank === "number") update.rank = body.category.rank
      if (body.category.parent_category_id !== undefined) {
        const nextParent =
          typeof body.category.parent_category_id === "string" && body.category.parent_category_id.trim()
            ? body.category.parent_category_id.trim()
            : null
        if (nextParent) {
          if (!allCats.some((c) => c.id === nextParent)) {
            throw new Error("Выбранная родительская категория не найдена")
          }
          if (wouldCreateCategoryCycle(allCats, catId, nextParent)) {
            throw new Error("Нельзя сделать категорию подкатегорией самой себя или своей подкатегории")
          }
        }
        update.parent_category_id = nextParent
      }

      const { result } = await updateProductCategoriesWorkflow(req.scope).run({
        input: {
          selector: { id: catId },
          update,
        },
      })
      return res.json({ updated: result[0] })
    }

    if (body.action === "delete_category" && body.category?.id) {
      const catId = String(body.category.id).trim()
      const allCats = (await productService.listProductCategories({}, { take: 500 })) as CategoryRecord[]
      const hasChildren = allCats.some((c) => c.parent_category_id === catId)
      if (hasChildren) {
        throw new Error("У категории есть подкатегории — сначала удалите или перенесите их")
      }
      await deleteProductCategoriesWorkflow(req.scope).run({
        input: [catId],
      })
      return res.json({ deleted: catId })
    }

    const saved = await saveCmsState(req.scope, "catalog_filters", body.filters)
    res.json({ saved })
  } catch (error) {
    const message = error instanceof Error ? error.message : "Ошибка сохранения настроек каталога"
    res.status(400).json({ message })
  }
}
