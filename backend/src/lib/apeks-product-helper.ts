import type { MedusaContainer } from "@medusajs/framework/types"
import { ContainerRegistrationKeys, Modules, ProductStatus } from "@medusajs/framework/utils"
import {
  createAndLinkProductOptionsToProductWorkflow,
  createProductCategoriesWorkflow,
  createProductsWorkflow,
  updateProductOptionsWorkflow,
  updateProductsWorkflow,
} from "@medusajs/medusa/core-flows"
import catalogDefaults from "./catalog-defaults.json"

export interface PromoFeatureInput {
  title: string
  text: string
}

export interface SpecGroupInput {
  group: string
  items: { name: string; val: string }[]
}

export interface KitAddonInput {
  id: string
  name: string
  price: number
}

export interface KitVariantInput {
  id?: string
  sku?: string
  title: string
  price: number
  oldPrice?: number | null
}

export interface KitConfigInput {
  mode: "addons" | "variants"
  basePrice?: number
  addons?: KitAddonInput[]
  software?: { enabled: boolean; name: string; price: number } | null
  controller?: { enabled: boolean; name: string; price: number } | null
  fullPrice?: number | null
  full_price_custom?: boolean
  hasBonusPole?: boolean
  bonusPoleText?: string | null
  variants?: KitVariantInput[]
}

export interface ApeksProductInput {
  title: string
  subtitle?: string
  description?: string
  short_desc?: string
  handle?: string
  article?: string
  manufacturer?: string
  status?: "published" | "draft"
  in_stock?: boolean
  stock_note?: string
  badge?: string
  category_ids?: string[]
  new_category_name?: string
  thumbnail?: string | null
  images?: string[]
  price?: number
  old_price?: number | null
  discount_percent?: number | null
  brochure_url?: string
  brochure_file_name?: string
  brochure_size?: string
  show_promo_features?: boolean
  promo_features?: PromoFeatureInput[]
  specs?: SpecGroupInput[]
  filters?: string[]
  kit_config?: KitConfigInput
}

type StaticDefaultEntry = {
  shortDesc?: string
  manufacturer?: string
  brochureUrl?: string
  brochureFileName?: string
  brochureSize?: string
  kitOptions?: {
    software?: { name: string; price: number } | null
    controller?: { name: string; price: number } | null
    fullPrice?: number
    bonusPole?: string | null
  } | null
  hasBonusPole?: boolean
  promoFeatures?: PromoFeatureInput[]
  specs?: SpecGroupInput[]
  filters?: string[]
}

export function sanitizeSpecs(rawSpecs?: SpecGroupInput[]): SpecGroupInput[] {
  if (!Array.isArray(rawSpecs)) return []
  return rawSpecs
    .map((g) => ({
      group: String(g?.group || "").trim(),
      items: Array.isArray(g?.items)
        ? g.items
            .map((it) => ({
              name: String(it?.name || "").trim(),
              val: String(it?.val || "").trim(),
            }))
            .filter((it) => it.name || it.val)
        : [],
    }))
    .filter((g) => g.group || g.items.length > 0)
    .map((g) => ({
      group: g.group || "Основные параметры",
      items: g.items,
    }))
}

const DEFAULTS_MAP = catalogDefaults as Record<string, StaticDefaultEntry>

const RU_TRANSLIT: Record<string, string> = {
  а: "a", б: "b", в: "v", г: "g", д: "d", е: "e", ё: "e", ж: "zh", з: "z",
  и: "i", й: "y", к: "k", л: "l", м: "m", н: "n", о: "o", п: "p", р: "r",
  с: "s", т: "t", у: "u", ф: "f", х: "kh", ц: "ts", ч: "ch", ш: "sh", щ: "shch",
  ъ: "", ы: "y", ь: "", э: "e", ю: "yu", я: "ya",
}

export function slugifyRu(text: string): string {
  const lower = String(text || "").trim().toLowerCase()
  let out = ""
  for (const ch of lower) {
    out += ch in RU_TRANSLIT ? RU_TRANSLIT[ch] : ch
  }
  return out
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 80) || `product-${Date.now()}`
}

function getRubAmount(variant: any): number {
  const prices = Array.isArray(variant?.prices) ? variant.prices : []
  const rub = prices.find((p: any) => String(p.currency_code || "").toLowerCase() === "rub") || prices[0]
  return Number(rub?.amount ?? 0)
}

function getRubPriceId(variant: any): string | undefined {
  const prices = Array.isArray(variant?.prices) ? variant.prices : []
  const rub = prices.find((p: any) => String(p.currency_code || "").toLowerCase() === "rub")
  return rub?.id
}

export async function resolveStoreDefaults(container: MedusaContainer) {
  const channels = container.resolve(Modules.SALES_CHANNEL)
  const fulfillment = container.resolve(Modules.FULFILLMENT)
  const allChannels = await channels.listSalesChannels()
  const channel = allChannels.find((c) => c.name === "Интернет-магазин") || allChannels[0]
  const profiles = await fulfillment.listShippingProfiles({ type: "default" })
  const allProfiles = profiles.length ? profiles : await fulfillment.listShippingProfiles()
  const profile = allProfiles[0]
  if (!profile) {
    throw new Error("Не найден профиль доставки в Medusa")
  }
  return { channelId: channel?.id || null, shippingProfileId: profile.id }
}

export async function ensureInlineCategory(container: MedusaContainer, rawName?: string): Promise<string | null> {
  const name = String(rawName || "").trim()
  if (!name) return null
  const productModule = container.resolve(Modules.PRODUCT)
  const existing = await productModule.listProductCategories({ name })
  if (existing.length > 0) return existing[0].id
  const handle = slugifyRu(name)
  const { result } = await createProductCategoriesWorkflow(container).run({
    input: { product_categories: [{ name, handle, is_active: true }] },
  })
  return result[0]?.id || null
}

function findStaticDefaults(remote: any): StaticDefaultEntry {
  const meta = (remote?.metadata || {}) as Record<string, any>
  const slugKey = String(meta.apeks_slug || "").trim()
  if (slugKey && DEFAULTS_MAP[slugKey]) return DEFAULTS_MAP[slugKey]
  const handle = String(remote?.handle || "").trim()
  const altKey = handle.replace(/-/g, "_")
  if (DEFAULTS_MAP[altKey]) return DEFAULTS_MAP[altKey]
  const matched = Object.entries(DEFAULTS_MAP).find(
    ([slug]) => slug.replace(/_/g, "-") === handle
  )
  return matched?.[1] || {}
}

export function hydrateApeksProduct(remote: any) {
  const meta = (remote?.metadata || {}) as Record<string, any>
  const fallback = findStaticDefaults(remote)
  const variants = Array.isArray(remote?.variants) ? remote.variants : []
  const baseVar = variants.find((v: any) => String(v.sku || "").endsWith("-base")) || variants[0]
  const basePrice = baseVar ? getRubAmount(baseVar) : 0

  const oldPrice = meta.old_price !== undefined && meta.old_price !== null
    ? Number(meta.old_price)
    : null
  const discountPercent = meta.discount_percent !== undefined && meta.discount_percent !== null
    ? Number(meta.discount_percent)
    : (oldPrice && oldPrice > basePrice && basePrice > 0
      ? Math.max(1, Math.min(99, Math.round(((oldPrice - basePrice) / oldPrice) * 100)))
      : null)

  let kitConfig: KitConfigInput
  const kitMasks = (meta.kit_masks && typeof meta.kit_masks === "object" ? meta.kit_masks : {}) as Record<string, number>
  const swVar = variants.find((v: any) => String(v.sku || "").endsWith("-software"))
  const ctrlVar = variants.find((v: any) => String(v.sku || "").endsWith("-controller"))
  const fullVar = variants.find((v: any) => String(v.sku || "").endsWith("-full"))

  const resolveAddonPriceFromVariants = (
    idx: number,
    addon: KitAddonInput,
    baseAmt: number,
    preferSavedDelta: boolean
  ): number => {
    const savedDelta = Math.max(0, Math.round(Number(addon.price) || 0))
    if (preferSavedDelta) return savedDelta
    const bitMask = 1 << idx
    const byMask = variants.find((v: any) => kitMasks[String(v.sku || "")] === bitMask)
    if (byMask) return Math.max(0, getRubAmount(byMask) - baseAmt)
    if (addon.id === "addon-software" && swVar) return Math.max(0, getRubAmount(swVar) - baseAmt)
    if (addon.id === "addon-controller" && ctrlVar) return Math.max(0, getRubAmount(ctrlVar) - baseAmt)
    return savedDelta
  }

  if (meta.kit_config && typeof meta.kit_config === "object") {
    const savedCfg = meta.kit_config as KitConfigInput
    if (savedCfg.mode === "addons") {
      // If basePrice drifted via direct variant edit, keep explicit addon deltas intact.
      const preferSavedDelta =
        typeof savedCfg.basePrice === "number" && savedCfg.basePrice !== basePrice
      let resolvedAddons: KitAddonInput[] = []
      if (Array.isArray(savedCfg.addons)) {
        resolvedAddons = savedCfg.addons
          .filter((a) => a && a.name?.trim())
          .map((a, idx) => ({
            id: String(a.id || `addon-${idx + 1}`),
            name: String(a.name).trim(),
            price: resolveAddonPriceFromVariants(idx, a, basePrice, preferSavedDelta),
          }))
      } else {
        if (savedCfg.software?.enabled && savedCfg.software?.name) {
          resolvedAddons.push({
            id: "addon-software",
            name: savedCfg.software.name,
            price: swVar && !preferSavedDelta
              ? Math.max(0, getRubAmount(swVar) - basePrice)
              : (savedCfg.software.price ?? 20000),
          })
        }
        if (savedCfg.controller?.enabled && savedCfg.controller?.name) {
          resolvedAddons.push({
            id: "addon-controller",
            name: savedCfg.controller.name,
            price: ctrlVar && !preferSavedDelta
              ? Math.max(0, getRubAmount(ctrlVar) - basePrice)
              : (savedCfg.controller.price ?? 40000),
          })
        }
      }
      const hasCustomFullPrice =
        savedCfg.full_price_custom === true &&
        typeof savedCfg.fullPrice === "number" &&
        savedCfg.fullPrice > 0
      kitConfig = {
        mode: "addons",
        basePrice,
        addons: resolvedAddons,
        software: resolvedAddons.find((a) => a.id === "addon-software")
          ? { enabled: true, name: resolvedAddons.find((a) => a.id === "addon-software")!.name, price: resolvedAddons.find((a) => a.id === "addon-software")!.price }
          : null,
        controller: resolvedAddons.find((a) => a.id === "addon-controller")
          ? { enabled: true, name: resolvedAddons.find((a) => a.id === "addon-controller")!.name, price: resolvedAddons.find((a) => a.id === "addon-controller")!.price }
          : null,
        fullPrice: hasCustomFullPrice ? Math.round(Number(savedCfg.fullPrice)) : null,
        full_price_custom: hasCustomFullPrice,
        hasBonusPole: savedCfg.hasBonusPole !== undefined
          ? Boolean(savedCfg.hasBonusPole)
          : Boolean(fallback.hasBonusPole || fallback.kitOptions?.bonusPole),
        bonusPoleText: savedCfg.bonusPoleText || fallback.kitOptions?.bonusPole || "Карбоновая веха 2.2 м в подарок",
      }
    } else {
      const otherVariants = variants.filter((v: any) => v.id !== baseVar?.id)
      const convertedAddons: KitAddonInput[] = otherVariants.map((v: any, idx: number) => {
        const amt = getRubAmount(v)
        const delta = amt > basePrice ? amt - basePrice : amt
        return {
          id: `addon-${idx + 1}`,
          name: String(v.title || `Опция ${idx + 1}`),
          price: Math.max(0, Math.round(delta)),
        }
      })
      kitConfig = {
        mode: "addons",
        basePrice,
        addons: convertedAddons,
        fullPrice: null,
        hasBonusPole: false,
        bonusPoleText: "карбоновая веха 2.2 м в подарок",
      }
    }
  } else {
    const hasLegacyAddons = Boolean(
      (swVar || ctrlVar || fallback.kitOptions?.software || fallback.kitOptions?.controller) &&
      variants.every((v: any) =>
        !v.sku ||
        v.sku.endsWith("-base") ||
        v.sku.endsWith("-software") ||
        v.sku.endsWith("-controller") ||
        v.sku.endsWith("-full")
      )
    )

    if (hasLegacyAddons && variants.length > 0) {
      const legacyAddons: KitAddonInput[] = []
      if (swVar) {
        legacyAddons.push({
          id: "addon-software",
          name: fallback.kitOptions?.software?.name || "Лицензия ПО ApekSurv 8.0",
          price: Math.max(0, getRubAmount(swVar) - basePrice),
        })
      }
      if (ctrlVar) {
        legacyAddons.push({
          id: "addon-controller",
          name: fallback.kitOptions?.controller?.name || "Контроллер CS3i",
          price: Math.max(0, getRubAmount(ctrlVar) - basePrice),
        })
      }
      kitConfig = {
        mode: "addons",
        basePrice,
        addons: legacyAddons,
        software: legacyAddons.find((a) => a.id === "addon-software")
          ? { enabled: true, name: legacyAddons.find((a) => a.id === "addon-software")!.name, price: legacyAddons.find((a) => a.id === "addon-software")!.price }
          : null,
        controller: legacyAddons.find((a) => a.id === "addon-controller")
          ? { enabled: true, name: legacyAddons.find((a) => a.id === "addon-controller")!.name, price: legacyAddons.find((a) => a.id === "addon-controller")!.price }
          : null,
        fullPrice: null,
        full_price_custom: false,
        hasBonusPole: Boolean(fallback.hasBonusPole || fallback.kitOptions?.bonusPole),
        bonusPoleText: fallback.kitOptions?.bonusPole || "карбоновая веха 2.2 м в подарок",
      }
    } else {
      const otherVariants = variants.filter((v: any) => v.id !== baseVar?.id)
      kitConfig = {
        mode: "addons",
        basePrice,
        addons: otherVariants.map((v: any, idx: number) => {
          const amt = getRubAmount(v)
          const delta = amt > basePrice ? amt - basePrice : amt
          return {
            id: `addon-${idx + 1}`,
            name: String(v.title || `Опция ${idx + 1}`),
            price: Math.max(0, Math.round(delta)),
          }
        }),
        fullPrice: null,
        hasBonusPole: false,
        bonusPoleText: "карбоновая веха 2.2 м в подарок",
      }
    }
  }

  const showPromoFeatures = meta.show_promo_features !== undefined
    ? Boolean(meta.show_promo_features)
    : Boolean((Array.isArray(meta.promo_features) ? meta.promo_features : fallback.promoFeatures || []).length > 0)
  const promoFeatures: PromoFeatureInput[] = Array.isArray(meta.promo_features)
    ? meta.promo_features
    : (fallback.promoFeatures || [])

  const brochureHidden = meta.hide_brochure === true || meta.brochure_url === ""
  const brochureUrl = brochureHidden ? "" : (meta.brochure_url ?? fallback.brochureUrl ?? "")
  const brochureFileName = brochureHidden ? "" : (meta.brochure_file_name ?? fallback.brochureFileName ?? "")
  const brochureSize = brochureHidden ? "" : (meta.brochure_size ?? fallback.brochureSize ?? "")

  const filters: string[] = meta.filters_configured === true && Array.isArray(meta.filters)
    ? meta.filters.map(String)
    : (Array.isArray(meta.filters) ? meta.filters.map(String) : (fallback.filters || []))

  return {
    id: remote.id,
    title: remote.title || "",
    subtitle: remote.subtitle || "",
    description: remote.description || "",
    short_desc: meta.short_desc ?? fallback.shortDesc ?? "",
    handle: remote.handle || "",
    apeks_slug: meta.apeks_slug || remote.handle || "",
    article: meta.article || baseVar?.sku?.replace(/-(base|software|controller|full)$/, "") || "",
    manufacturer: meta.manufacturer || fallback.manufacturer || "APEKS",
    status: remote.status === "published" ? "published" : "draft",
    in_stock: meta.in_stock !== false,
    stock_note: meta.stock_note || "В наличии · Официальный представитель в России",
    badge: meta.badge || "",
    category_ids: (remote.categories || []).map((c: any) => c.id),
    thumbnail: remote.thumbnail || "",
    images: (remote.images || []).map((img: any) => img.url).filter(Boolean),
    price: basePrice,
    old_price: oldPrice,
    discount_percent: discountPercent,
    brochure_url: brochureUrl,
    brochure_file_name: brochureFileName,
    brochure_size: brochureSize,
    show_promo_features: showPromoFeatures,
    promo_features: promoFeatures,
    specs: Array.isArray(meta.specs)
      ? meta.specs
      : (Array.isArray(fallback.specs) ? fallback.specs : []),
    filters,
    kit_config: kitConfig,
  }
}

const PRODUCT_GRAPH_FIELDS = [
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
]

export async function listHydratedProducts(container: MedusaContainer) {
  const query = container.resolve(ContainerRegistrationKeys.QUERY)
  const { data } = await query.graph({
    entity: "product",
    fields: PRODUCT_GRAPH_FIELDS,
  })
  return (data || []).map(hydrateApeksProduct)
}

export async function getHydratedProduct(container: MedusaContainer, id: string) {
  const query = container.resolve(ContainerRegistrationKeys.QUERY)
  const { data } = await query.graph({
    entity: "product",
    fields: PRODUCT_GRAPH_FIELDS,
    filters: { id },
  })
  const remote = data?.[0]
  if (!remote) return null
  return { raw: remote, hydrated: hydrateApeksProduct(remote) }
}

function buildVariantsAndMeta(
  payload: ApeksProductInput,
  skuPrefix: string,
  existingVariants: any[],
  optionTitle: string
) {
  const basePrice = Math.max(0, Math.round(Number(payload.price) || 0))
  const cfg = payload.kit_config
  const variantSpecs: Array<{
    id?: string
    title: string
    sku: string
    amount: number
    oldPrice?: number | null
  }> = []
  const kitMasks: Record<string, number> = {}

  if (!cfg || cfg.mode === "addons") {
    const rawAddons: KitAddonInput[] = Array.isArray(cfg?.addons)
      ? cfg.addons
      : [
          ...(cfg?.software?.enabled && cfg?.software?.name?.trim()
            ? [{ id: "addon-software", name: cfg.software.name.trim(), price: Number(cfg.software.price) || 0 }]
            : []),
          ...(cfg?.controller?.enabled && cfg?.controller?.name?.trim()
            ? [{ id: "addon-controller", name: cfg.controller.name.trim(), price: Number(cfg.controller.price) || 0 }]
            : []),
        ]

    const cleanAddons: KitAddonInput[] = rawAddons
      .filter((a) => a && String(a.name || "").trim())
      .slice(0, 5)
      .map((a, idx) => ({
        id: String(a.id || `addon-${idx + 1}`),
        name: String(a.name).trim(),
        price: Math.max(0, Math.round(Number(a.price) || 0)),
      }))

    const effBase = cfg?.basePrice !== undefined ? Math.max(0, Math.round(Number(cfg.basePrice) || 0)) : basePrice
    const fullPriceOverride =
      cfg?.full_price_custom === true &&
      cfg?.fullPrice !== undefined &&
      cfg?.fullPrice !== null &&
      Number(cfg.fullPrice) > 0
        ? Math.round(Number(cfg.fullPrice))
        : null

    const n = cleanAddons.length
    const seenTitles = new Set<string>()
    variantSpecs.push({ title: "Базовая", sku: `${skuPrefix}-base`, amount: effBase })
    seenTitles.add("Базовая")
    kitMasks[`${skuPrefix}-base`] = 0

    for (let mask = 1; mask < (1 << n); mask += 1) {
      const chosen = cleanAddons.filter((_, i) => (mask & (1 << i)) !== 0)
      const isAll = n >= 2 && mask === (1 << n) - 1
      const sumDelta = chosen.reduce((sum, a) => sum + a.price, 0)
      const amount = isAll && fullPriceOverride !== null ? fullPriceOverride : effBase + sumDelta

      let sku = `${skuPrefix}-kit-${mask}`
      let title = chosen.map((c) => c.name).join(" + ").slice(0, 120)

      if (chosen.length === 1 && chosen[0].id === "addon-software") {
        sku = `${skuPrefix}-software`
        title = "С ПО"
      } else if (chosen.length === 1 && chosen[0].id === "addon-controller") {
        sku = `${skuPrefix}-controller`
        title = "С контроллером"
      } else if (
        isAll &&
        cleanAddons.some((a) => a.id === "addon-software" || a.id === "addon-controller")
      ) {
        sku = `${skuPrefix}-full`
        title = "Полный комплект"
      }

      if (seenTitles.has(title)) {
        title = `${title} (${mask})`
      }
      seenTitles.add(title)
      variantSpecs.push({ title, sku, amount })
      kitMasks[sku] = mask
    }

    const usedExistingIds = new Set<string>()
    const variantOldPrices: Record<string, number> = {}
    const builtVariants = variantSpecs.map((spec) => {
      const matched = existingVariants.find(
        (ev) => !usedExistingIds.has(ev.id) && (ev.sku === spec.sku || ev.title === spec.title)
      )
      if (matched) usedExistingIds.add(matched.id)
      const existingRubPriceId = matched ? getRubPriceId(matched) : undefined
      return {
        ...(matched ? { id: matched.id } : {}),
        title: spec.title,
        sku: spec.sku,
        manage_inventory: false,
        options: { [optionTitle]: spec.title },
        prices: [
          existingRubPriceId
            ? { id: existingRubPriceId, currency_code: "rub", amount: spec.amount }
            : { currency_code: "rub", amount: spec.amount },
        ],
      }
    })

    const swAddon = cleanAddons.find((a) => a.id === "addon-software")
    const ctrlAddon = cleanAddons.find((a) => a.id === "addon-controller")
    const normalizedKitConfig: KitConfigInput = {
      mode: "addons",
      basePrice: effBase,
      addons: cleanAddons,
      software: swAddon ? { enabled: true, name: swAddon.name, price: swAddon.price } : null,
      controller: ctrlAddon ? { enabled: true, name: ctrlAddon.name, price: ctrlAddon.price } : null,
      fullPrice: fullPriceOverride,
      full_price_custom: fullPriceOverride !== null,
      hasBonusPole: Boolean(cfg?.hasBonusPole),
      bonusPoleText: cfg?.bonusPoleText?.trim() || "Карбоновая веха 2.2 м в подарок",
    }

    return {
      builtVariants,
      normalizedKitConfig,
      kitMasks,
      variantOldPrices,
      finalBasePrice: effBase,
      optionTitles: variantSpecs.map((s) => s.title),
    }
  }

  const rawVars = Array.isArray(cfg?.variants) && cfg.variants.length > 0
    ? cfg.variants
    : [{ title: "Базовая", sku: `${skuPrefix}-base`, price: basePrice, oldPrice: payload.old_price ?? null }]
  const seenTitles = new Set<string>()
  rawVars.forEach((v, idx) => {
    let title = String(v.title || `Комплектация ${idx + 1}`).trim()
    if (seenTitles.has(title)) title = `${title} (${idx + 1})`
    seenTitles.add(title)
    const sku = String(v.sku || "").trim() || `${skuPrefix}-${idx === 0 ? "base" : `kit-${idx + 1}`}`
    variantSpecs.push({
      id: v.id,
      title,
      sku,
      amount: Math.max(0, Math.round(Number(v.price) || 0)),
      oldPrice: v.oldPrice !== undefined && v.oldPrice !== null ? Math.round(Number(v.oldPrice)) : null,
    })
  })

  const usedExistingIds = new Set<string>()
  const variantOldPrices: Record<string, number> = {}
  const builtVariants = variantSpecs.map((spec) => {
    let matched = spec.id ? existingVariants.find((ev) => ev.id === spec.id) : undefined
    if (!matched) {
      matched = existingVariants.find(
        (ev) => !usedExistingIds.has(ev.id) && (ev.sku === spec.sku || ev.title === spec.title)
      )
    }
    if (matched) usedExistingIds.add(matched.id)

    if (spec.oldPrice && spec.oldPrice > spec.amount) {
      variantOldPrices[spec.sku] = spec.oldPrice
      if (matched?.id) variantOldPrices[matched.id] = spec.oldPrice
    }

    const existingRubPriceId = matched ? getRubPriceId(matched) : undefined
    return {
      ...(matched ? { id: matched.id } : {}),
      title: spec.title,
      sku: spec.sku,
      manage_inventory: false,
      options: { [optionTitle]: spec.title },
      prices: [
        existingRubPriceId
          ? { id: existingRubPriceId, currency_code: "rub", amount: spec.amount }
          : { currency_code: "rub", amount: spec.amount },
      ],
    }
  })

  const normalizedKitConfig: KitConfigInput = {
    mode: "variants",
    variants: variantSpecs.map((s) => ({
      title: s.title,
      sku: s.sku,
      price: s.amount,
      oldPrice: s.oldPrice ?? null,
    })),
  }

  const finalBasePrice = variantSpecs[0]?.amount ?? basePrice
  const optionTitles = variantSpecs.map((s) => s.title)

  return { builtVariants, normalizedKitConfig, kitMasks, variantOldPrices, finalBasePrice, optionTitles }
}

export async function createApeksProduct(container: MedusaContainer, payload: ApeksProductInput) {
  const title = String(payload.title || "").trim()
  if (!title) throw new Error("Укажите название товара")

  const { channelId, shippingProfileId } = await resolveStoreDefaults(container)
  const extraCatId = await ensureInlineCategory(container, payload.new_category_name)
  const categoryIds = [
    ...(Array.isArray(payload.category_ids) ? payload.category_ids.filter(Boolean) : []),
    ...(extraCatId ? [extraCatId] : []),
  ]

  const productModule = container.resolve(Modules.PRODUCT)
  let handle = slugifyRu(payload.handle?.trim() || title)
  const existingByHandle = await productModule.listProducts({ handle })
  if (existingByHandle.length > 0) {
    handle = `${handle}-${Date.now().toString(36).slice(-4)}`
  }
  const skuPrefix = String(payload.article || "").trim() || handle.toUpperCase()
  const optionTitle = "Комплектация"

  const { builtVariants, normalizedKitConfig, kitMasks, variantOldPrices, finalBasePrice, optionTitles } = buildVariantsAndMeta(
    payload,
    skuPrefix,
    [],
    optionTitle
  )

  const oldPrice = payload.old_price !== undefined && payload.old_price !== null && Number(payload.old_price) > finalBasePrice
    ? Math.round(Number(payload.old_price))
    : null
  const discountPercent = oldPrice && finalBasePrice > 0
    ? Math.max(1, Math.min(99, Math.round(((oldPrice - finalBasePrice) / oldPrice) * 100)))
    : (payload.discount_percent && Number(payload.discount_percent) > 0 ? Math.round(Number(payload.discount_percent)) : null)

  const promoFeatures = Array.isArray(payload.promo_features)
    ? payload.promo_features.filter((f) => f && (f.title?.trim() || f.text?.trim())).map((f) => ({
        title: String(f.title || "").trim(),
        text: String(f.text || "").trim(),
      }))
    : []

  const brochureUrl = String(payload.brochure_url || "").trim()
  const images = Array.isArray(payload.images) ? payload.images.map((u) => String(u).trim()).filter(Boolean) : []
  const thumbnail = String(payload.thumbnail || images[0] || "").trim() || null
  const galleryList = images.length > 0 ? images : (thumbnail ? [thumbnail] : [])

  const { result } = await createProductsWorkflow(container).run({
    input: {
      products: [
        {
          title,
          subtitle: String(payload.subtitle || "").trim() || undefined,
          description: String(payload.description || "").trim() || undefined,
          handle,
          status: payload.status === "draft" ? ProductStatus.DRAFT : ProductStatus.PUBLISHED,
          ...(channelId ? { sales_channels: [{ id: channelId }] } : {}),
          ...(categoryIds.length ? { category_ids: categoryIds } : {}),
          shipping_profile_id: shippingProfileId,
          ...(thumbnail ? { thumbnail } : {}),
          ...(galleryList.length ? { images: galleryList.map((url) => ({ url })) } : {}),
          options: [{ title: optionTitle, values: optionTitles }],
          variants: builtVariants,
          metadata: {
            apeks_slug: handle,
            subtitle_configured: true,
            article: String(payload.article || "").trim(),
            manufacturer: String(payload.manufacturer || "APEKS").trim() || "APEKS",
            short_desc: String(payload.short_desc || payload.subtitle || "").trim(),
            in_stock: payload.in_stock !== false,
            stock_note: String(payload.stock_note || "В наличии · Официальный представитель в России").trim(),
            badge: String(payload.badge || "").trim(),
            old_price: oldPrice,
            discount_percent: discountPercent,
            variant_old_prices: variantOldPrices,
            kit_config: normalizedKitConfig,
            kit_masks: kitMasks,
            brochure_url: brochureUrl,
            brochure_file_name: brochureUrl ? String(payload.brochure_file_name || "brochure.pdf") : "",
            brochure_size: brochureUrl ? String(payload.brochure_size || "") : "",
            hide_brochure: !brochureUrl,
            show_promo_features: Boolean(payload.show_promo_features && promoFeatures.length > 0),
            promo_features: promoFeatures,
            specs: sanitizeSpecs(payload.specs),
            filters: Array.isArray(payload.filters) ? payload.filters.map(String) : [],
            filters_configured: true,
            gallery_configured: galleryList.length > 0,
          },
        },
      ],
    },
  })

  const created = result[0]
  const hydrated = await getHydratedProduct(container, created.id)
  return hydrated?.hydrated || created
}

export async function updateApeksProduct(container: MedusaContainer, id: string, payload: ApeksProductInput) {
  const loaded = await getHydratedProduct(container, id)
  if (!loaded) throw new Error("Товар не найден")
  const raw = loaded.raw
  const prevMeta = (raw.metadata || {}) as Record<string, any>

  const extraCatId = await ensureInlineCategory(container, payload.new_category_name)
  const categoryIds = Array.isArray(payload.category_ids)
    ? [...payload.category_ids.filter(Boolean), ...(extraCatId ? [extraCatId] : [])]
    : (extraCatId ? [...(raw.categories || []).map((c: any) => c.id), extraCatId] : undefined)

  const existingOptions = Array.isArray(raw.options) ? raw.options : []
  const primaryOption = existingOptions.find((o: any) => o.title === "Комплектация") || existingOptions[0]
  const optionTitle = primaryOption ? "Комплектация" : "Комплектация"

  const baseVar = (raw.variants || []).find((v: any) => String(v.sku || "").endsWith("-base")) || raw.variants?.[0]
  const skuPrefix = String(payload.article ?? prevMeta.article ?? "").trim()
    || baseVar?.sku?.replace(/-(base|software|controller|full)$/, "")
    || String(raw.handle || id)

  const { builtVariants, normalizedKitConfig, kitMasks, variantOldPrices, finalBasePrice, optionTitles } = buildVariantsAndMeta(
    payload,
    skuPrefix,
    Array.isArray(raw.variants) ? raw.variants : [],
    optionTitle
  )

  // Step 1: Ensure product option "Комплектация" exists and contains all target values BEFORE updating variants
  if (primaryOption) {
    if (primaryOption.title !== optionTitle) {
      await updateProductOptionsWorkflow(container).run({
        input: {
          selector: { id: primaryOption.id },
          update: { title: optionTitle },
        },
      })
    }
    const existingValueObjs = Array.isArray(primaryOption.values) ? primaryOption.values : []
    const existingValueNames = existingValueObjs.map((v: any) => String(v.value))
    const missingValues = optionTitles.filter((t) => !existingValueNames.includes(t))
    if (missingValues.length > 0) {
      await createAndLinkProductOptionsToProductWorkflow(container).run({
        input: {
          product_id: id,
          update: [
            {
              product_option_id: primaryOption.id,
              add: missingValues.map((value) => ({ value })),
            },
          ],
        },
      })
    }
  } else {
    await createAndLinkProductOptionsToProductWorkflow(container).run({
      input: {
        product_id: id,
        add: [{ title: optionTitle, values: optionTitles }],
      },
    })
  }

  const oldPrice = payload.old_price !== undefined && payload.old_price !== null && Number(payload.old_price) > finalBasePrice
    ? Math.round(Number(payload.old_price))
    : null
  const discountPercent = oldPrice && finalBasePrice > 0
    ? Math.max(1, Math.min(99, Math.round(((oldPrice - finalBasePrice) / oldPrice) * 100)))
    : (payload.discount_percent !== undefined && payload.discount_percent !== null && Number(payload.discount_percent) > 0 && oldPrice
      ? Math.round(Number(payload.discount_percent))
      : null)

  const promoFeatures = Array.isArray(payload.promo_features)
    ? payload.promo_features.filter((f) => f && (f.title?.trim() || f.text?.trim())).map((f) => ({
        title: String(f.title || "").trim(),
        text: String(f.text || "").trim(),
      }))
    : (Array.isArray(prevMeta.promo_features) ? prevMeta.promo_features : [])

  const brochureProvided = payload.brochure_url !== undefined
  const brochureUrl = brochureProvided ? String(payload.brochure_url || "").trim() : String(prevMeta.brochure_url || "")

  const imagesProvided = Array.isArray(payload.images)
  const cleanImages = imagesProvided ? payload.images!.map((u) => String(u).trim()).filter(Boolean) : undefined
  const thumbnailProvided = payload.thumbnail !== undefined

  const nextMeta: Record<string, any> = {
    ...prevMeta,
    subtitle_configured: true,
    article: payload.article !== undefined ? String(payload.article).trim() : (prevMeta.article || ""),
    manufacturer: payload.manufacturer !== undefined ? (String(payload.manufacturer).trim() || "APEKS") : (prevMeta.manufacturer || "APEKS"),
    short_desc: payload.short_desc !== undefined ? String(payload.short_desc).trim() : (prevMeta.short_desc || ""),
    in_stock: payload.in_stock !== undefined ? Boolean(payload.in_stock) : (prevMeta.in_stock !== false),
    stock_note: payload.stock_note !== undefined ? String(payload.stock_note).trim() : (prevMeta.stock_note || ""),
    badge: payload.badge !== undefined ? String(payload.badge).trim() : (prevMeta.badge || ""),
    old_price: oldPrice,
    discount_percent: discountPercent,
    variant_old_prices: variantOldPrices,
    kit_config: normalizedKitConfig,
    kit_masks: kitMasks,
    brochure_url: brochureUrl,
    brochure_file_name: brochureUrl
      ? String(payload.brochure_file_name ?? prevMeta.brochure_file_name ?? "brochure.pdf")
      : "",
    brochure_size: brochureUrl
      ? String(payload.brochure_size ?? prevMeta.brochure_size ?? "")
      : "",
    hide_brochure: brochureProvided && !brochureUrl,
    show_promo_features: payload.show_promo_features !== undefined
      ? Boolean(payload.show_promo_features && promoFeatures.length > 0)
      : prevMeta.show_promo_features,
    promo_features: promoFeatures,
    ...(Array.isArray(payload.specs)
      ? { specs: sanitizeSpecs(payload.specs) }
      : (Array.isArray(prevMeta.specs) ? { specs: prevMeta.specs } : {})),
    filters: Array.isArray(payload.filters) ? payload.filters.map(String) : (prevMeta.filters || []),
    filters_configured: Array.isArray(payload.filters) ? true : Boolean(prevMeta.filters_configured),
    gallery_configured: imagesProvided ? true : Boolean(prevMeta.gallery_configured),
  }

  await updateProductsWorkflow(container).run({
    input: {
      selector: { id },
      update: {
        ...(payload.title !== undefined && payload.title.trim() ? { title: payload.title.trim() } : {}),
        ...(payload.subtitle !== undefined ? { subtitle: payload.subtitle.trim() } : {}),
        ...(payload.description !== undefined ? { description: payload.description } : {}),
        ...(payload.handle !== undefined && payload.handle.trim() ? { handle: slugifyRu(payload.handle) } : {}),
        ...(payload.status !== undefined ? { status: payload.status === "draft" ? ProductStatus.DRAFT : ProductStatus.PUBLISHED } : {}),
        ...(categoryIds !== undefined ? { category_ids: categoryIds } : {}),
        ...(thumbnailProvided ? { thumbnail: payload.thumbnail || null } : {}),
        ...(cleanImages !== undefined ? { images: cleanImages.map((url) => ({ url })) } : {}),
        metadata: nextMeta,
        variants: builtVariants,
      },
    },
  })

  // Step 2: Best-effort cleanup of unused option values if old variants were removed
  if (primaryOption) {
    try {
      const obsoleteIds = (primaryOption.values || [])
        .filter((v: any) => !optionTitles.includes(String(v.value)))
        .map((v: any) => String(v.id))
      if (obsoleteIds.length > 0) {
        await createAndLinkProductOptionsToProductWorkflow(container).run({
          input: {
            product_id: id,
            update: [{ product_option_id: primaryOption.id, remove: obsoleteIds }],
          },
        })
      }
    } catch {
      // Ignore if historical line items still hold an option value reference
    }
  }

  const updated = await getHydratedProduct(container, id)
  return updated?.hydrated || raw
}

export async function copyApeksProduct(container: MedusaContainer, sourceId: string) {
  const loaded = await getHydratedProduct(container, sourceId)
  if (!loaded) throw new Error("Исходный товар не найден")
  const src = loaded.hydrated
  const suffix = Date.now().toString(36).slice(-4).toUpperCase()
  const baseHandle = String(src.handle || slugifyRu(src.title)).replace(/-copy(-[a-z0-9]+)?$/, "")

  const copyPayload: ApeksProductInput = {
    title: `${src.title} (копия)`,
    subtitle: src.subtitle || "",
    description: src.description || "",
    short_desc: src.short_desc || "",
    handle: `${baseHandle}-copy`,
    article: src.article ? `${src.article}-COPY-${suffix}` : `COPY-${suffix}`,
    manufacturer: src.manufacturer || "APEKS",
    status: "draft",
    in_stock: src.in_stock !== false,
    stock_note: src.stock_note || "В наличии · Официальный представитель в России",
    badge: src.badge || "",
    category_ids: Array.isArray(src.category_ids) ? [...src.category_ids] : [],
    thumbnail: src.thumbnail || null,
    images: Array.isArray(src.images) ? [...src.images] : [],
    price: Number(src.price || 0),
    old_price: src.old_price ?? null,
    discount_percent: src.discount_percent ?? null,
    brochure_url: src.brochure_url || "",
    brochure_file_name: src.brochure_file_name || "",
    brochure_size: src.brochure_size || "",
    show_promo_features: Boolean(src.show_promo_features),
    promo_features: Array.isArray(src.promo_features) ? src.promo_features.map((f) => ({ ...f })) : [],
    specs: Array.isArray(src.specs)
      ? src.specs.map((g) => ({
          group: g.group,
          items: Array.isArray(g.items) ? g.items.map((it) => ({ ...it })) : [],
        }))
      : [],
    filters: Array.isArray(src.filters) ? [...src.filters] : [],
    kit_config: src.kit_config
      ? {
          ...src.kit_config,
          addons: Array.isArray(src.kit_config.addons)
            ? src.kit_config.addons.map((a) => ({ ...a }))
            : [],
        }
      : undefined,
  }

  return createApeksProduct(container, copyPayload)
}
