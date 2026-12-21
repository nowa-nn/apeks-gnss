import type { MedusaContainer } from "@medusajs/framework/types"
import { Modules } from "@medusajs/framework/utils"
import { createProductCategoriesWorkflow } from "@medusajs/medusa/core-flows"
import {
  ApeksProductInput,
  createApeksProduct,
  listHydratedProducts,
  slugifyRu,
  updateApeksProduct,
} from "./apeks-product-helper"
import { getCmsState, saveCmsState } from "./cms-storage"

export interface ExportCategoryEntry {
  id?: string
  name: string
  handle: string
  is_active?: boolean
  rank?: number
  parent_category_id?: string | null
  parent_handle?: string | null
}

export interface ExportProductEntry extends ReturnType<typeof Object> {
  id?: string
  title: string
  handle: string
  article?: string
  manufacturer?: string
  status?: "published" | "draft"
  in_stock?: boolean
  stock_note?: string
  badge?: string
  category_ids?: string[]
  category_handles?: string[]
  category_names?: string[]
  thumbnail?: string | null
  images?: string[]
  price?: number
  old_price?: number | null
  discount_percent?: number | null
  brochure_url?: string
  brochure_file_name?: string
  brochure_size?: string
  show_promo_features?: boolean
  promo_features?: any[]
  specs?: any[]
  filters?: string[]
  kit_config?: any
  short_desc?: string
  description?: string
  subtitle?: string
}

export interface ApeksCatalogBackup {
  version: number
  exported_at: string
  categories: ExportCategoryEntry[]
  filters: Record<string, unknown> | null
  products: ExportProductEntry[]
}

const CSV_HEADERS = [
  "id",
  "handle",
  "title",
  "article",
  "manufacturer",
  "price",
  "old_price",
  "discount_percent",
  "status",
  "in_stock",
  "stock_note",
  "badge",
  "category_handles",
  "category_names",
  "short_desc",
  "description",
  "thumbnail",
  "images_json",
  "brochure_url",
  "brochure_file_name",
  "brochure_size",
  "show_promo_features",
  "promo_features_json",
  "specs_json",
  "filters_json",
  "kit_config_json",
]

function escapeCsvCell(val: unknown): string {
  const s = val === null || val === undefined ? "" : String(val)
  if (/[",\n\r;]/.test(s)) {
    return `"${s.replace(/"/g, '""')}"`
  }
  return s
}

function detectCsvDelimiter(text: string): "," | ";" {
  const firstLineEnd = text.search(/\r?\n/)
  const firstLine = firstLineEnd >= 0 ? text.slice(0, firstLineEnd) : text
  let inQuotes = false
  let commas = 0
  let semis = 0
  for (let i = 0; i < firstLine.length; i += 1) {
    const ch = firstLine[i]
    if (ch === '"') {
      inQuotes = !inQuotes
    } else if (!inQuotes) {
      if (ch === ",") commas += 1
      else if (ch === ";") semis += 1
    }
  }
  return semis > commas ? ";" : ","
}

export function parseCsvRows(rawText: string): Record<string, string>[] {
  const clean = String(rawText || "").replace(/^\uFEFF/, "")
  if (!clean.trim()) return []

  const delim = detectCsvDelimiter(clean)
  const matrix: string[][] = []
  let row: string[] = []
  let cell = ""
  let inQuotes = false

  for (let i = 0; i < clean.length; i += 1) {
    const ch = clean[i]
    if (inQuotes) {
      if (ch === '"') {
        if (clean[i + 1] === '"') {
          cell += '"'
          i += 1
        } else {
          inQuotes = false
        }
      } else {
        cell += ch
      }
    } else if (ch === '"') {
      inQuotes = true
    } else if (ch === delim) {
      row.push(cell)
      cell = ""
    } else if (ch === "\n") {
      row.push(cell)
      if (row.some((v) => v.trim() !== "")) matrix.push(row)
      row = []
      cell = ""
    } else if (ch === "\r") {
      if (clean[i + 1] === "\n") i += 1
      row.push(cell)
      if (row.some((v) => v.trim() !== "")) matrix.push(row)
      row = []
      cell = ""
    } else {
      cell += ch
    }
  }
  row.push(cell)
  if (row.some((v) => v.trim() !== "")) matrix.push(row)

  if (matrix.length < 2) return []
  const headers = matrix[0].map((h) => h.trim())
  return matrix.slice(1).map((vals) => {
    const obj: Record<string, string> = {}
    headers.forEach((h, idx) => {
      if (h && h !== "__proto__" && h !== "constructor" && h !== "prototype") {
        obj[h] = vals[idx] ?? ""
      }
    })
    return obj
  })
}

function safeJsonParse<T>(raw: string | undefined, fallback: T): T {
  if (!raw || !raw.trim()) return fallback
  try {
    return JSON.parse(raw) as T
  } catch {
    return fallback
  }
}

export async function exportApeksCatalog(container: MedusaContainer): Promise<ApeksCatalogBackup> {
  const productModule = container.resolve(Modules.PRODUCT)
  const [products, rawCats, filterState] = await Promise.all([
    listHydratedProducts(container),
    productModule.listProductCategories({}, { take: 500 }),
    getCmsState(container, "catalog_filters").catch(() => null),
  ])

  const catById = new Map<string, any>()
  for (const c of rawCats || []) {
    catById.set(c.id, c)
  }
  const categories: ExportCategoryEntry[] = (rawCats || [])
    .slice()
    .sort((a: any, b: any) => (a.rank ?? 999) - (b.rank ?? 999))
    .map((c: any) => ({
      id: c.id,
      name: c.name,
      handle: c.handle,
      is_active: c.is_active !== false,
      rank: c.rank ?? 0,
      parent_category_id: c.parent_category_id || null,
      parent_handle: c.parent_category_id ? catById.get(c.parent_category_id)?.handle || null : null,
    }))

  const enrichedProducts: ExportProductEntry[] = products.map((p: any) => {
    const cids: string[] = Array.isArray(p.category_ids) ? p.category_ids : []
    return {
      ...p,
      category_handles: cids.map((cid) => catById.get(cid)?.handle).filter(Boolean),
      category_names: cids.map((cid) => catById.get(cid)?.name).filter(Boolean),
    }
  })

  return {
    version: 1,
    exported_at: new Date().toISOString(),
    categories,
    filters: (filterState?.current?.data as Record<string, unknown>) || null,
    products: enrichedProducts,
  }
}

export function serializeCatalogCsv(backup: ApeksCatalogBackup): string {
  const lines = [CSV_HEADERS.join(",")]
  for (const p of backup.products) {
    const vals = [
      p.id || "",
      p.handle || "",
      p.title || "",
      p.article || "",
      p.manufacturer || "APEKS",
      p.price ?? 0,
      p.old_price ?? "",
      p.discount_percent ?? "",
      p.status || "published",
      p.in_stock !== false ? "true" : "false",
      p.stock_note || "",
      p.badge || "",
      (p.category_handles || []).join("|"),
      (p.category_names || []).join("|"),
      p.short_desc || "",
      p.description || "",
      p.thumbnail || "",
      JSON.stringify(p.images || []),
      p.brochure_url || "",
      p.brochure_file_name || "",
      p.brochure_size || "",
      p.show_promo_features ? "true" : "false",
      JSON.stringify(p.promo_features || []),
      JSON.stringify(p.specs || []),
      JSON.stringify(p.filters || []),
      JSON.stringify(p.kit_config || { mode: "addons", addons: [] }),
    ]
    lines.push(vals.map(escapeCsvCell).join(","))
  }
  return `\uFEFF${lines.join("\r\n")}`
}

function parseMedusaNativeCsv(rows: Record<string, string>[]): {
  categories: ExportCategoryEntry[]
  products: ExportProductEntry[]
} {
  const grouped = new Map<string, Record<string, string>[]>()
  for (const r of rows) {
    const key = (r["Product Handle"] || r["Product Id"] || r["Product Title"] || "").trim()
    if (!key) continue
    const list = grouped.get(key) || []
    list.push(r)
    grouped.set(key, list)
  }

  const categoriesSeen = new Map<string, ExportCategoryEntry>()
  const products: ExportProductEntry[] = []

  for (const [handleKey, group] of grouped.entries()) {
    const first = group[0]
    const handle = slugifyRu(first["Product Handle"] || handleKey)
    const title = (first["Product Title"] || handle).trim()
    const images: string[] = []
    for (let i = 1; i <= 10; i += 1) {
      const img = (first[`Product Image ${i}`] || "").trim()
      if (img) images.push(img)
    }
    const categoryIds: string[] = []
    for (let i = 1; i <= 5; i += 1) {
      const catId = (first[`Product Category ${i}`] || "").trim()
      if (catId) categoryIds.push(catId)
    }

    const extractPrice = (row: Record<string, string>): number => {
      for (const [k, v] of Object.entries(row)) {
        if (/^Variant Price/i.test(k) && v.trim()) {
          const num = Number(v.replace(/\s+/g, "").replace(",", "."))
          if (!Number.isNaN(num)) return Math.max(0, Math.round(num))
        }
      }
      return 0
    }

    const baseRow =
      group.find((r) => String(r["Variant SKU"] || "").endsWith("-base") || r["Variant Title"] === "Базовая") ||
      first
    const basePrice = extractPrice(baseRow)
    const otherRows = group.filter((r) => r !== baseRow)
    const addons = otherRows.map((r, idx) => {
      const varAmt = extractPrice(r)
      return {
        id: `addon-${idx + 1}`,
        name: (r["Variant Title"] || `Опция ${idx + 1}`).trim(),
        price: varAmt > basePrice ? varAmt - basePrice : varAmt,
      }
    })

    const rawSku = String(baseRow["Variant SKU"] || "").trim()
    const article = rawSku.replace(/-(base|software|controller|full|kit-\d+)$/, "")

    products.push({
      id: (first["Product Id"] || "").trim() || undefined,
      title,
      handle,
      article,
      subtitle: (first["Product Subtitle"] || "").trim(),
      description: (first["Product Description"] || "").trim(),
      short_desc: (first["Product Subtitle"] || "").trim(),
      status: first["Product Status"] === "draft" ? "draft" : "published",
      thumbnail: (first["Product Thumbnail"] || images[0] || "").trim() || null,
      images,
      category_ids: categoryIds,
      price: basePrice,
      kit_config: {
        mode: "addons",
        basePrice,
        addons,
        hasBonusPole: false,
        bonusPoleText: "Карбоновая веха 2.2 м в подарок",
      },
    })
  }

  return { categories: Array.from(categoriesSeen.values()), products }
}

function parseApeksCsv(rows: Record<string, string>[]): ExportProductEntry[] {
  return rows
    .filter((r) => (r.title || r.handle || "").trim())
    .map((r) => {
      const catHandles = (r.category_handles || "").split("|").map((s) => s.trim()).filter(Boolean)
      const catNames = (r.category_names || "").split("|").map((s) => s.trim()).filter(Boolean)
      const price = Math.max(0, Math.round(Number(r.price) || 0))
      const oldPrice = r.old_price?.trim() ? Math.round(Number(r.old_price)) : null
      const discountPct = r.discount_percent?.trim() ? Math.round(Number(r.discount_percent)) : null
      const kitCfg = safeJsonParse<any>(r.kit_config_json, null) || {
        mode: "addons",
        basePrice: price,
        addons: [],
      }

      return {
        id: r.id?.trim() || undefined,
        handle: (r.handle || slugifyRu(r.title)).trim(),
        title: (r.title || r.handle).trim(),
        article: (r.article || "").trim(),
        manufacturer: (r.manufacturer || "APEKS").trim() || "APEKS",
        price,
        old_price: Number.isFinite(oldPrice as number) ? oldPrice : null,
        discount_percent: Number.isFinite(discountPct as number) ? discountPct : null,
        status: r.status?.trim() === "draft" ? "draft" : "published",
        in_stock: r.in_stock?.trim().toLowerCase() !== "false",
        stock_note: (r.stock_note || "В наличии · Официальный представитель в России").trim(),
        badge: (r.badge || "").trim(),
        category_handles: catHandles,
        category_names: catNames,
        short_desc: r.short_desc || "",
        description: r.description || "",
        thumbnail: r.thumbnail?.trim() || null,
        images: safeJsonParse<string[]>(r.images_json, []),
        brochure_url: (r.brochure_url || "").trim(),
        brochure_file_name: (r.brochure_file_name || "").trim(),
        brochure_size: (r.brochure_size || "").trim(),
        show_promo_features: r.show_promo_features?.trim().toLowerCase() === "true",
        promo_features: safeJsonParse<any[]>(r.promo_features_json, []),
        specs: safeJsonParse<any[]>(r.specs_json, []),
        filters: safeJsonParse<string[]>(r.filters_json, []),
        kit_config: kitCfg,
      }
    })
}

export async function importApeksCatalog(
  container: MedusaContainer,
  options: {
    content: unknown
    format?: "auto" | "json" | "csv"
    mode?: "upsert" | "create_missing"
    restore_filters?: boolean
  }
) {
  const mode = options.mode === "create_missing" ? "create_missing" : "upsert"
  let parsedCategories: ExportCategoryEntry[] = []
  let parsedFilters: Record<string, unknown> | null = null
  let parsedProducts: ExportProductEntry[] = []

  let rawData = options.content
  if (typeof rawData === "string") {
    const trimmed = rawData.replace(/^\uFEFF/, "").trim()
    if (options.format === "json" || trimmed.startsWith("{") || trimmed.startsWith("[")) {
      rawData = JSON.parse(trimmed)
    }
  }

  if (typeof rawData === "string") {
    const rows = parseCsvRows(rawData)
    if (!rows.length) {
      throw new Error("CSV-файл пуст или имеет некорректный формат")
    }
    const headers = Object.keys(rows[0])
    if (headers.includes("Product Handle") || headers.includes("Product Title")) {
      const native = parseMedusaNativeCsv(rows)
      parsedCategories = native.categories
      parsedProducts = native.products
    } else if (headers.includes("title") || headers.includes("handle")) {
      parsedProducts = parseApeksCsv(rows)
    } else {
      throw new Error("Неизвестный формат CSV. Используйте файл экспорта APEKS или Medusa.")
    }
  } else if (Array.isArray(rawData)) {
    parsedProducts = rawData as ExportProductEntry[]
  } else if (rawData && typeof rawData === "object") {
    const obj = rawData as Record<string, any>
    if (Array.isArray(obj.categories)) parsedCategories = obj.categories
    if (obj.filters && typeof obj.filters === "object") parsedFilters = obj.filters
    if (Array.isArray(obj.products)) {
      parsedProducts = obj.products
    } else {
      throw new Error("В JSON не найден массив products")
    }
  } else {
    throw new Error("Не переданы данные для импорта")
  }

  // Ensure categories exist and map both ID & handle -> live ID
  const productModule = container.resolve(Modules.PRODUCT)
  const existingCats = await productModule.listProductCategories({}, { take: 500 })
  const catIdById = new Map<string, string>()
  const catIdByHandle = new Map<string, string>()
  const catIdByName = new Map<string, string>()
  for (const c of existingCats) {
    catIdById.set(c.id, c.id)
    if (c.handle) catIdByHandle.set(c.handle.toLowerCase(), c.id)
    if (c.name) catIdByName.set(c.name.trim().toLowerCase(), c.id)
  }

  let categoriesCreated = 0
  const ensureCat = async (entry: ExportCategoryEntry): Promise<string | null> => {
    const handle = String(entry.handle || slugifyRu(entry.name)).trim().toLowerCase()
    const nameKey = String(entry.name || "").trim().toLowerCase()
    if (entry.id && catIdById.has(entry.id)) return catIdById.get(entry.id)!
    if (handle && catIdByHandle.has(handle)) return catIdByHandle.get(handle)!
    if (nameKey && catIdByName.has(nameKey)) return catIdByName.get(nameKey)!
    if (!entry.name?.trim()) return null

    const resolvedParentId =
      (entry.parent_category_id && catIdById.get(entry.parent_category_id)) ||
      (entry.parent_handle && catIdByHandle.get(String(entry.parent_handle).trim().toLowerCase())) ||
      null

    const { result } = await createProductCategoriesWorkflow(container).run({
      input: {
        product_categories: [
          {
            name: entry.name.trim(),
            handle: handle || slugifyRu(entry.name),
            is_active: entry.is_active !== false,
            rank: entry.rank ?? 0,
            ...(resolvedParentId ? { parent_category_id: resolvedParentId } : {}),
          },
        ],
      },
    })
    const created = result[0]
    if (created?.id) {
      if (entry.id) catIdById.set(entry.id, created.id)
      catIdById.set(created.id, created.id)
      catIdByHandle.set(created.handle.toLowerCase(), created.id)
      catIdByName.set(created.name.trim().toLowerCase(), created.id)
      categoriesCreated += 1
      return created.id
    }
    return null
  }

  // Create root categories before nested subcategories so parent IDs resolve cleanly
  const orderedCategories = [
    ...parsedCategories.filter((c) => !c.parent_category_id && !c.parent_handle),
    ...parsedCategories.filter((c) => c.parent_category_id || c.parent_handle),
  ]
  for (const cat of orderedCategories) {
    await ensureCat(cat)
  }

  if (parsedFilters && options.restore_filters !== false) {
    await saveCmsState(container, "catalog_filters", parsedFilters)
  }

  const existingProducts = await listHydratedProducts(container)
  const existingById = new Map(existingProducts.map((p: any) => [p.id, p]))
  const existingByHandle = new Map(
    existingProducts
      .filter((p: any) => p.handle)
      .map((p: any) => [String(p.handle).toLowerCase(), p])
  )

  let created = 0
  let updated = 0
  let skipped = 0
  const errors: { index: number; handle?: string; title?: string; message: string }[] = []

  for (let i = 0; i < parsedProducts.length; i += 1) {
    const row = parsedProducts[i]
    try {
      const resolvedCatIds = new Set<string>()
      for (const cid of row.category_ids || []) {
        if (catIdById.has(cid)) resolvedCatIds.add(catIdById.get(cid)!)
      }
      const handles = row.category_handles || []
      const names = row.category_names || []
      const maxLen = Math.max(handles.length, names.length)
      for (let cIdx = 0; cIdx < maxLen; cIdx += 1) {
        const h = handles[cIdx] || ""
        const n = names[cIdx] || h
        if (h && catIdByHandle.has(h.toLowerCase())) {
          resolvedCatIds.add(catIdByHandle.get(h.toLowerCase())!)
        } else if (n && catIdByName.has(n.toLowerCase())) {
          resolvedCatIds.add(catIdByName.get(n.toLowerCase())!)
        } else if (n || h) {
          const cid = await ensureCat({ name: n || h, handle: h || slugifyRu(n) })
          if (cid) resolvedCatIds.add(cid)
        }
      }

      const handleKey = String(row.handle || "").trim().toLowerCase()
      const matched =
        (row.id && existingById.get(row.id)) ||
        (handleKey ? existingByHandle.get(handleKey) : undefined)

      const payload: ApeksProductInput = {
        title: String(row.title || "").trim(),
        subtitle: row.subtitle || "",
        description: row.description || "",
        short_desc: row.short_desc || "",
        handle: row.handle || slugifyRu(row.title),
        article: row.article || "",
        manufacturer: row.manufacturer || "APEKS",
        status: row.status === "draft" ? "draft" : "published",
        in_stock: row.in_stock !== false,
        stock_note: row.stock_note || "В наличии · Официальный представитель в России",
        badge: row.badge || "",
        category_ids: Array.from(resolvedCatIds),
        thumbnail: row.thumbnail ?? null,
        images: Array.isArray(row.images) ? row.images : [],
        price: Number(row.price ?? row.kit_config?.basePrice ?? 0),
        old_price: row.old_price ?? null,
        discount_percent: row.discount_percent ?? null,
        brochure_url: row.brochure_url || "",
        brochure_file_name: row.brochure_file_name || "",
        brochure_size: row.brochure_size || "",
        show_promo_features: Boolean(row.show_promo_features),
        promo_features: Array.isArray(row.promo_features) ? row.promo_features : [],
        specs: Array.isArray(row.specs) ? row.specs : [],
        filters: Array.isArray(row.filters) ? row.filters : [],
        kit_config: row.kit_config,
      }

      if (matched) {
        if (mode === "create_missing") {
          skipped += 1
        } else {
          await updateApeksProduct(container, matched.id, payload)
          updated += 1
        }
      } else {
        const createdProd = await createApeksProduct(container, payload)
        if (createdProd?.id) {
          existingById.set(createdProd.id, createdProd)
          if (createdProd.handle) {
            existingByHandle.set(String(createdProd.handle).toLowerCase(), createdProd)
          }
        }
        created += 1
      }
    } catch (err) {
      errors.push({
        index: i + 1,
        handle: row.handle,
        title: row.title,
        message: err instanceof Error ? err.message : "Ошибка импорта строки",
      })
    }
  }

  return {
    total: parsedProducts.length,
    created,
    updated,
    skipped,
    categories_created: categoriesCreated,
    filters_restored: Boolean(parsedFilters && options.restore_filters !== false),
    errors,
  }
}
