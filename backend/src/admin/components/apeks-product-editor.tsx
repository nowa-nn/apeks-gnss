import { ArrowDownMini, ArrowUpMini, Plus, Trash } from "@medusajs/icons"
import {
  Alert,
  Badge,
  Button,
  Checkbox,
  Container,
  Heading,
  Input,
  Label,
  Switch,
  Text,
  Textarea,
} from "@medusajs/ui"
import { type ChangeEvent, useEffect, useState } from "react"

export type FilterOption = {
  id: string
  label: string
  shortLabel?: string
  combine?: "and" | "or"
}

export type FilterGroup = {
  id: string
  title: string
  categoryHandles: string[]
  showWhenAll: boolean
  matchMode: "and" | "or" | "mixed"
  options: FilterOption[]
}

export type CatalogFiltersState = {
  showPriceFilter: boolean
  showManufacturerFilter: boolean
  showInStockFilter: boolean
  groups: FilterGroup[]
}

export type CategoryItem = {
  id: string
  name: string
  handle: string
  is_active?: boolean
}

export type PromoFeature = { title: string; text: string }
export type SpecGroup = { group: string; items: { name: string; val: string }[] }

export type KitVariantRow = {
  id?: string
  sku: string
  title: string
  price: number
  oldPrice?: number | null
}

export type KitConfigState = {
  mode: "addons" | "variants"
  basePrice?: number
  software?: { enabled: boolean; name: string; price: number } | null
  controller?: { enabled: boolean; name: string; price: number } | null
  fullPrice?: number | null
  hasBonusPole?: boolean
  bonusPoleText?: string | null
  variants?: KitVariantRow[]
}

export type ApeksProductFormState = {
  id?: string
  title: string
  subtitle: string
  description: string
  short_desc: string
  handle: string
  article: string
  manufacturer: string
  status: "published" | "draft"
  in_stock: boolean
  stock_note: string
  badge: string
  category_ids: string[]
  thumbnail: string
  images: string[]
  price: number
  old_price: number | null
  discount_percent: number | null
  brochure_url: string
  brochure_file_name: string
  brochure_size: string
  show_promo_features: boolean
  promo_features: PromoFeature[]
  specs: SpecGroup[]
  filters: string[]
  kit_config: KitConfigState
}

export function createEmptyProductState(): ApeksProductFormState {
  return {
    title: "",
    subtitle: "",
    description: "",
    short_desc: "",
    handle: "",
    article: "",
    manufacturer: "APEKS",
    status: "published",
    in_stock: true,
    stock_note: "В наличии · Официальный представитель в России",
    badge: "",
    category_ids: [],
    thumbnail: "",
    images: [],
    price: 0,
    old_price: null,
    discount_percent: null,
    brochure_url: "",
    brochure_file_name: "",
    brochure_size: "",
    show_promo_features: true,
    promo_features: [],
    specs: [],
    filters: [],
    kit_config: {
      mode: "variants",
      variants: [{ title: "Базовая", sku: "", price: 0, oldPrice: null }],
    },
  }
}

export function normalizeFormState(raw: Partial<ApeksProductFormState>): ApeksProductFormState {
  const base = createEmptyProductState()
  const kc = raw.kit_config
  let kit_config: KitConfigState
  if (kc?.mode === "addons") {
    kit_config = {
      mode: "addons",
      basePrice: Number(kc.basePrice ?? raw.price ?? 0),
      software: {
        enabled: Boolean(kc.software?.enabled),
        name: kc.software?.name || "Лицензия ПО ApekSurv 8.0",
        price: Number(kc.software?.price ?? 20000),
      },
      controller: {
        enabled: Boolean(kc.controller?.enabled),
        name: kc.controller?.name || "Контроллер CS3i",
        price: Number(kc.controller?.price ?? 40000),
      },
      fullPrice: kc.fullPrice !== undefined && kc.fullPrice !== null ? Number(kc.fullPrice) : null,
      hasBonusPole: Boolean(kc.hasBonusPole),
      bonusPoleText: kc.bonusPoleText || "карбоновая веха 2.2 м в подарок",
    }
  } else {
    const vars = Array.isArray(kc?.variants) && kc!.variants.length > 0
      ? kc!.variants.map((v) => ({
          id: v.id,
          sku: String(v.sku || ""),
          title: String(v.title || "Базовая"),
          price: Number(v.price || 0),
          oldPrice: v.oldPrice !== undefined && v.oldPrice !== null ? Number(v.oldPrice) : null,
        }))
      : [{ title: "Базовая", sku: String(raw.article || ""), price: Number(raw.price || 0), oldPrice: null }]
    kit_config = { mode: "variants", variants: vars }
  }

  return {
    ...base,
    ...raw,
    title: String(raw.title || ""),
    subtitle: String(raw.subtitle || ""),
    description: String(raw.description || ""),
    short_desc: String(raw.short_desc || ""),
    handle: String(raw.handle || ""),
    article: String(raw.article || ""),
    manufacturer: String(raw.manufacturer || "APEKS"),
    status: raw.status === "draft" ? "draft" : "published",
    in_stock: raw.in_stock !== false,
    stock_note: String(raw.stock_note || base.stock_note),
    badge: String(raw.badge || ""),
    category_ids: Array.isArray(raw.category_ids) ? raw.category_ids : [],
    thumbnail: String(raw.thumbnail || ""),
    images: Array.isArray(raw.images) ? raw.images : [],
    price: Number(raw.price || 0),
    old_price: raw.old_price !== undefined && raw.old_price !== null ? Number(raw.old_price) : null,
    discount_percent: raw.discount_percent !== undefined && raw.discount_percent !== null ? Number(raw.discount_percent) : null,
    brochure_url: String(raw.brochure_url || ""),
    brochure_file_name: String(raw.brochure_file_name || ""),
    brochure_size: String(raw.brochure_size || ""),
    show_promo_features: Boolean(raw.show_promo_features),
    promo_features: Array.isArray(raw.promo_features) ? raw.promo_features : [],
    specs: Array.isArray(raw.specs) ? raw.specs : [],
    filters: Array.isArray(raw.filters) ? raw.filters : [],
    kit_config,
  }
}

function formatRub(val: number) {
  return `${Math.round(val).toString().replace(/\B(?=(\d{3})+(?!\d))/g, " ")} ₽`
}

function formatFileSize(bytes: number): string {
  if (!bytes || bytes <= 0) return ""
  if (bytes >= 1024 * 1024) {
    return `${(bytes / (1024 * 1024)).toFixed(1).replace(".", ",")} МБ`
  }
  return `${Math.max(1, Math.round(bytes / 1024))} КБ`
}

async function uploadAdminFile(file: File): Promise<{ url: string; name: string; sizeLabel: string }> {
  const form = new FormData()
  form.append("files", file, file.name)
  const res = await fetch("/admin/uploads", {
    method: "POST",
    credentials: "include",
    body: form,
  })
  const json = await res.json().catch(() => ({}))
  if (!res.ok) {
    throw new Error(json.message || "Ошибка загрузки файла")
  }
  const uploaded = json.files?.[0]
  if (!uploaded?.url) {
    throw new Error("Сервер не вернул URL загруженного файла")
  }
  const ext = file.name.split(".").pop()?.toUpperCase() || "FILE"
  const sz = formatFileSize(file.size)
  return {
    url: String(uploaded.url),
    name: file.name,
    sizeLabel: sz ? `${ext}, ${sz}` : ext,
  }
}

type Props = {
  initialState: ApeksProductFormState
  categories: CategoryItem[]
  filtersConfig: CatalogFiltersState
  storefrontUrl?: string
  showCoreFields?: boolean
  submitLabel?: string
  onCategoriesRefresh?: () => Promise<void> | void
  onSaved?: (saved: ApeksProductFormState) => void
}

export const ApeksProductEditor = ({
  initialState,
  categories,
  filtersConfig,
  storefrontUrl,
  showCoreFields = true,
  submitLabel,
  onCategoriesRefresh,
  onSaved,
}: Props) => {
  const [form, setForm] = useState<ApeksProductFormState>(() => normalizeFormState(initialState))
  const [saving, setSaving] = useState(false)
  const [uploadingImage, setUploadingImage] = useState(false)
  const [uploadingBrochure, setUploadingBrochure] = useState(false)
  const [creatingCat, setCreatingCat] = useState(false)
  const [newCategoryName, setNewCategoryName] = useState("")
  const [discountInput, setDiscountInput] = useState<string>(
    initialState.discount_percent ? String(initialState.discount_percent) : ""
  )
  const [error, setError] = useState("")
  const [success, setSuccess] = useState("")

  useEffect(() => {
    const normalized = normalizeFormState(initialState)
    setForm(normalized)
    setDiscountInput(normalized.discount_percent ? String(normalized.discount_percent) : "")
    setError("")
    setSuccess("")
  }, [initialState])

  const effectiveBasePrice =
    form.kit_config.mode === "variants"
      ? Number(form.kit_config.variants?.[0]?.price ?? form.price ?? 0)
      : Number(form.price || 0)

  const computedDiscountPct =
    form.old_price && form.old_price > effectiveBasePrice && effectiveBasePrice > 0
      ? Math.max(1, Math.min(99, Math.round(((form.old_price - effectiveBasePrice) / form.old_price) * 100)))
      : 0

  const setBasePriceEverywhere = (nextPrice: number, nextOldPrice: number | null) => {
    const cleanPrice = Math.max(0, Math.round(nextPrice))
    setForm((prev) => {
      if (prev.kit_config.mode === "variants" && prev.kit_config.variants?.length) {
        const nextVars = prev.kit_config.variants.map((v, i) =>
          i === 0 ? { ...v, price: cleanPrice, oldPrice: nextOldPrice } : v
        )
        return {
          ...prev,
          price: cleanPrice,
          old_price: nextOldPrice,
          kit_config: { ...prev.kit_config, variants: nextVars },
        }
      }
      return {
        ...prev,
        price: cleanPrice,
        old_price: nextOldPrice,
        kit_config:
          prev.kit_config.mode === "addons"
            ? { ...prev.kit_config, basePrice: cleanPrice }
            : prev.kit_config,
      }
    })
  }

  const applyPersonalDiscount = () => {
    const pct = Math.round(Number(discountInput))
    if (!pct || pct <= 0 || pct >= 100) {
      setError("Укажите скидку от 1 до 99%")
      return
    }
    setError("")
    const factor = (100 - pct) / 100

    setForm((prev) => {
      const currentBase =
        prev.kit_config.mode === "variants"
          ? Number(prev.kit_config.variants?.[0]?.price ?? prev.price ?? 0)
          : Number(prev.price || 0)
      const originalBase =
        prev.old_price && prev.old_price > currentBase ? prev.old_price : currentBase
      const discountedBase = Math.max(1, Math.round(originalBase * factor))

      if (prev.kit_config.mode === "variants" && prev.kit_config.variants?.length) {
        const nextVars = prev.kit_config.variants.map((v) => {
          const orig = v.oldPrice && v.oldPrice > v.price ? v.oldPrice : v.price
          return {
            ...v,
            oldPrice: orig,
            price: Math.max(1, Math.round(orig * factor)),
          }
        })
        return {
          ...prev,
          price: nextVars[0]?.price ?? discountedBase,
          old_price: nextVars[0]?.oldPrice ?? originalBase,
          discount_percent: pct,
          kit_config: { ...prev.kit_config, variants: nextVars },
        }
      }

      return {
        ...prev,
        price: discountedBase,
        old_price: originalBase,
        discount_percent: pct,
        kit_config:
          prev.kit_config.mode === "addons"
            ? { ...prev.kit_config, basePrice: discountedBase }
            : prev.kit_config,
      }
    })
  }

  const resetDiscount = () => {
    setDiscountInput("")
    setForm((prev) => {
      const currentBase =
        prev.kit_config.mode === "variants"
          ? Number(prev.kit_config.variants?.[0]?.price ?? prev.price ?? 0)
          : Number(prev.price || 0)
      const restoredBase =
        prev.old_price && prev.old_price > currentBase ? prev.old_price : currentBase

      if (prev.kit_config.mode === "variants" && prev.kit_config.variants?.length) {
        const nextVars = prev.kit_config.variants.map((v) => ({
          ...v,
          price: v.oldPrice && v.oldPrice > v.price ? v.oldPrice : v.price,
          oldPrice: null,
        }))
        return {
          ...prev,
          price: nextVars[0]?.price ?? restoredBase,
          old_price: null,
          discount_percent: null,
          kit_config: { ...prev.kit_config, variants: nextVars },
        }
      }

      return {
        ...prev,
        price: restoredBase,
        old_price: null,
        discount_percent: null,
        kit_config:
          prev.kit_config.mode === "addons"
            ? { ...prev.kit_config, basePrice: restoredBase }
            : prev.kit_config,
      }
    })
  }

  const switchKitMode = (nextMode: "addons" | "variants") => {
    if (form.kit_config.mode === nextMode) return
    setForm((prev) => {
      if (nextMode === "variants") {
        const curBase = Number(prev.kit_config.basePrice ?? prev.price ?? 0)
        const sw = prev.kit_config.software
        const ctrl = prev.kit_config.controller
        const rows: KitVariantRow[] = [
          { title: "Базовая", sku: prev.article ? `${prev.article}-base` : "", price: curBase, oldPrice: prev.old_price },
        ]
        if (sw?.enabled && sw.name) {
          rows.push({
            title: sw.name,
            sku: prev.article ? `${prev.article}-software` : "",
            price: curBase + (Number(sw.price) || 0),
            oldPrice: null,
          })
        }
        if (ctrl?.enabled && ctrl.name) {
          rows.push({
            title: ctrl.name,
            sku: prev.article ? `${prev.article}-controller` : "",
            price: curBase + (Number(ctrl.price) || 0),
            oldPrice: null,
          })
        }
        if (sw?.enabled && ctrl?.enabled) {
          const full = prev.kit_config.fullPrice
            ? Number(prev.kit_config.fullPrice)
            : curBase + (Number(sw.price) || 0) + (Number(ctrl.price) || 0)
          rows.push({
            title: "Полный комплект",
            sku: prev.article ? `${prev.article}-full` : "",
            price: full,
            oldPrice: null,
          })
        }
        return { ...prev, kit_config: { mode: "variants", variants: rows } }
      }
      const curBase = Number(prev.kit_config.variants?.[0]?.price ?? prev.price ?? 0)
      return {
        ...prev,
        price: curBase,
        kit_config: {
          mode: "addons",
          basePrice: curBase,
          software: { enabled: false, name: "Лицензия ПО ApekSurv 8.0", price: 20000 },
          controller: { enabled: false, name: "Контроллер CS3i", price: 40000 },
          fullPrice: null,
          hasBonusPole: false,
          bonusPoleText: "карбоновая веха 2.2 м в подарок",
        },
      }
    })
  }

  const handleImageFiles = async (e: ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files
    if (!files?.length) return
    setUploadingImage(true)
    setError("")
    try {
      const uploadedUrls: string[] = []
      for (let i = 0; i < files.length; i += 1) {
        const file = files.item(i)
        if (!file) continue
        const res = await uploadAdminFile(file)
        uploadedUrls.push(res.url)
      }
      setForm((prev) => {
        const nextImages = [...prev.images, ...uploadedUrls]
        return {
          ...prev,
          images: nextImages,
          thumbnail: prev.thumbnail || uploadedUrls[0] || "",
        }
      })
    } catch (err) {
      setError(err instanceof Error ? err.message : "Ошибка загрузки фото")
    } finally {
      setUploadingImage(false)
      e.target.value = ""
    }
  }

  const handleBrochureUpload = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (!file) return
    setUploadingBrochure(true)
    setError("")
    try {
      const uploaded = await uploadAdminFile(file)
      setForm((prev) => ({
        ...prev,
        brochure_url: uploaded.url,
        brochure_file_name: uploaded.name,
        brochure_size: uploaded.sizeLabel,
      }))
    } catch (err) {
      setError(err instanceof Error ? err.message : "Ошибка загрузки брошюры")
    } finally {
      setUploadingBrochure(false)
      e.target.value = ""
    }
  }

  const handleCreateCategoryInline = async () => {
    const name = newCategoryName.trim()
    if (!name) return
    setCreatingCat(true)
    setError("")
    try {
      const res = await fetch("/admin/apeks-catalog-meta", {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "create_category", category: { name } }),
      })
      const json = await res.json()
      if (!res.ok) throw new Error(json.message || "Не удалось создать категорию")
      const createdId = json.created?.id
      setNewCategoryName("")
      if (onCategoriesRefresh) await onCategoriesRefresh()
      if (createdId) {
        setForm((prev) => ({
          ...prev,
          category_ids: prev.category_ids.includes(createdId) ? prev.category_ids : [...prev.category_ids, createdId],
        }))
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Ошибка создания категории")
    } finally {
      setCreatingCat(false)
    }
  }

  const handleSave = async () => {
    if (!form.title.trim()) {
      setError("Укажите название товара")
      return
    }
    setSaving(true)
    setError("")
    setSuccess("")
    try {
      const endpoint = form.id ? `/admin/apeks-products/${form.id}` : "/admin/apeks-products"
      const kitPayload =
        form.kit_config.mode === "addons"
          ? { ...form.kit_config, basePrice: effectiveBasePrice }
          : form.kit_config
      const baseUpdateFields = {
        article: form.article,
        manufacturer: form.manufacturer,
        in_stock: form.in_stock,
        category_ids: form.category_ids,
        price: effectiveBasePrice,
        old_price: form.old_price,
        discount_percent: computedDiscountPct || null,
        kit_config: kitPayload,
        brochure_url: form.brochure_url,
        brochure_file_name: form.brochure_file_name,
        brochure_size: form.brochure_size,
        show_promo_features: form.show_promo_features,
        promo_features: form.promo_features,
        filters: form.filters,
      }
      const payload = showCoreFields
        ? { ...form, ...baseUpdateFields }
        : baseUpdateFields
      const res = await fetch(endpoint, {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      })
      const json = await res.json()
      if (!res.ok) throw new Error(json.message || "Ошибка сохранения товара")
      const normalized = normalizeFormState(json.product)
      setForm(normalized)
      setDiscountInput(normalized.discount_percent ? String(normalized.discount_percent) : "")
      setSuccess(form.id ? "Изменения товара сохранены и применены к витрине" : "Товар успешно создан и опубликован в каталоге")
      if (onSaved) onSaved(normalized)
    } catch (err) {
      setError(err instanceof Error ? err.message : "Ошибка сохранения")
    } finally {
      setSaving(false)
    }
  }

  const toggleCategory = (catId: string) => {
    setForm((prev) => ({
      ...prev,
      category_ids: prev.category_ids.includes(catId)
        ? prev.category_ids.filter((id) => id !== catId)
        : [...prev.category_ids, catId],
    }))
  }

  const toggleFilterOption = (optId: string) => {
    setForm((prev) => ({
      ...prev,
      filters: prev.filters.includes(optId)
        ? prev.filters.filter((id) => id !== optId)
        : [...prev.filters, optId],
    }))
  }

  const movePromo = (idx: number, dir: -1 | 1) => {
    const nextIdx = idx + dir
    if (nextIdx < 0 || nextIdx >= form.promo_features.length) return
    const copy = [...form.promo_features]
    const [item] = copy.splice(idx, 1)
    copy.splice(nextIdx, 0, item)
    setForm((prev) => ({ ...prev, promo_features: copy }))
  }

  const moveVariant = (idx: number, dir: -1 | 1) => {
    const list = form.kit_config.variants || []
    const nextIdx = idx + dir
    if (nextIdx < 0 || nextIdx >= list.length) return
    const copy = [...list]
    const [item] = copy.splice(idx, 1)
    copy.splice(nextIdx, 0, item)
    setForm((prev) => ({
      ...prev,
      price: Number(copy[0]?.price ?? prev.price),
      kit_config: { ...prev.kit_config, variants: copy },
    }))
  }

  const productLiveUrl = storefrontUrl && (form.apeks_slug || form.handle)
    ? `${storefrontUrl.replace(/\/$/, "")}/product/${form.apeks_slug || form.handle}`
    : ""

  return (
    <div className="flex flex-col gap-y-4">
      {error ? <Alert variant="error">{error}</Alert> : null}
      {success ? (
        <Alert variant="success">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span>{success}</span>
            {productLiveUrl ? (
              <a
                href={productLiveUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="underline font-semibold"
              >
                Открыть товар на сайте
              </a>
            ) : null}
          </div>
        </Alert>
      ) : null}

      {/* Core Information & Images */}
      {showCoreFields ? (
        <Container className="divide-y p-0">
          <div className="px-6 py-4 flex flex-wrap items-center justify-between gap-2">
            <div>
              <Heading level="h2">Основная информация, категории и фото</Heading>
              <Text size="small" className="text-ui-fg-subtle">
                Заполнение основных полей карточки товара, категорий и галереи изображений.
              </Text>
            </div>
            <div className="flex items-center gap-3">
              <Label className="flex items-center gap-2 text-xs">
                <Switch
                  checked={form.status === "published"}
                  onCheckedChange={(checked) => setForm((p) => ({ ...p, status: checked ? "published" : "draft" }))}
                />
                <span>{form.status === "published" ? "Опубликован" : "Черновик"}</span>
              </Label>
            </div>
          </div>

          <div className="px-6 py-4 grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <Label className="mb-1.5 block text-xs">Название товара *</Label>
              <Input
                value={form.title}
                onChange={(e) => setForm((p) => ({ ...p, title: e.target.value }))}
                placeholder="Например: ГНСС-приемник APEKS AP60 PRO"
              />
            </div>
            <div>
              <Label className="mb-1.5 block text-xs">Подзаголовок (коротко под названием)</Label>
              <Input
                value={form.subtitle}
                onChange={(e) => setForm((p) => ({ ...p, subtitle: e.target.value }))}
                placeholder="Краткое описание модели в одну строку"
              />
            </div>
            <div>
              <Label className="mb-1.5 block text-xs">Артикул (SKU)</Label>
              <Input
                value={form.article}
                onChange={(e) => setForm((p) => ({ ...p, article: e.target.value }))}
                placeholder="Например: AP-60-PRO"
              />
            </div>
            <div>
              <Label className="mb-1.5 block text-xs">URL-адрес (handle, опционально)</Label>
              <Input
                value={form.handle}
                onChange={(e) => setForm((p) => ({ ...p, handle: e.target.value }))}
                placeholder="Автоматически из названия, если не указан"
              />
            </div>
            <div>
              <Label className="mb-1.5 block text-xs">Производитель</Label>
              <Input
                value={form.manufacturer}
                onChange={(e) => setForm((p) => ({ ...p, manufacturer: e.target.value }))}
                placeholder="APEKS"
              />
            </div>
            <div>
              <Label className="mb-1.5 block text-xs">Доп. текстовый бейдж (опционально)</Label>
              <Input
                value={form.badge}
                onChange={(e) => setForm((p) => ({ ...p, badge: e.target.value }))}
                placeholder="Например: Новинка / Хит (для скидки используется красный бейдж %)"
              />
            </div>
            <div className="md:col-span-2">
              <Label className="mb-1.5 block text-xs">Краткое описание (для карточки)</Label>
              <Textarea
                rows={2}
                value={form.short_desc}
                onChange={(e) => setForm((p) => ({ ...p, short_desc: e.target.value }))}
              />
            </div>
            <div className="md:col-span-2">
              <Label className="mb-1.5 block text-xs">Полное описание</Label>
              <Textarea
                rows={3}
                value={form.description}
                onChange={(e) => setForm((p) => ({ ...p, description: e.target.value }))}
              />
            </div>
            <div className="md:col-span-2 flex flex-wrap items-center gap-4">
              <Label className="flex items-center gap-2 text-xs">
                <Checkbox
                  checked={form.in_stock}
                  onCheckedChange={(c) => setForm((p) => ({ ...p, in_stock: Boolean(c) }))}
                />
                <span>В наличии</span>
              </Label>
            </div>
          </div>

          {/* Categories */}
          <div className="px-6 py-4 space-y-3">
            <Label className="text-xs font-semibold block">Категории товара (синхронизированы с каталогом)</Label>
            <div className="flex flex-wrap gap-3">
              {categories.map((cat) => (
                <Label key={cat.id} className="flex items-center gap-2 text-xs border rounded-md px-3 py-1.5 cursor-pointer">
                  <Checkbox
                    checked={form.category_ids.includes(cat.id)}
                    onCheckedChange={() => toggleCategory(cat.id)}
                  />
                  <span>{cat.name}</span>
                </Label>
              ))}
            </div>
            <div className="flex flex-wrap items-center gap-2 pt-1 max-w-md">
              <Input
                size="small"
                value={newCategoryName}
                onChange={(e) => setNewCategoryName(e.target.value)}
                placeholder="Создать новую категорию..."
              />
              <Button
                type="button"
                size="small"
                variant="secondary"
                disabled={creatingCat || !newCategoryName.trim()}
                isLoading={creatingCat}
                onClick={handleCreateCategoryInline}
              >
                <Plus /> Добавить категорию
              </Button>
            </div>
          </div>

          {/* Images */}
          <div className="px-6 py-4 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div>
                <Label className="text-xs font-semibold block">Фотографии товара</Label>
                <Text size="xsmall" className="text-ui-fg-subtle">
                  Загрузите основное фото и дополнительные ракурсы для галереи.
                </Text>
              </div>
              <label className="cursor-pointer inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md border text-xs font-medium hover:bg-ui-bg-subtle">
                <Plus />
                <span>{uploadingImage ? "Загрузка..." : "Загрузить фото"}</span>
                <input
                  type="file"
                  accept="image/*"
                  multiple
                  className="hidden"
                  disabled={uploadingImage}
                  onChange={handleImageFiles}
                />
              </label>
            </div>

            {form.images.length > 0 || form.thumbnail ? (
              <div className="flex flex-wrap gap-3">
                {[...new Set([form.thumbnail, ...form.images].filter(Boolean))].map((url) => (
                  <div key={url} className="border rounded-lg p-2 flex flex-col items-center gap-1.5 w-28">
                    <img src={url} alt="" className="h-16 w-16 object-contain bg-white rounded" />
                    <div className="flex items-center gap-1">
                      <Button
                        type="button"
                        size="small"
                        variant={form.thumbnail === url ? "primary" : "secondary"}
                        onClick={() => setForm((p) => ({ ...p, thumbnail: url }))}
                      >
                        {form.thumbnail === url ? "Главное" : "Сделать гл."}
                      </Button>
                      <Button
                        type="button"
                        size="small"
                        variant="transparent"
                        onClick={() =>
                          setForm((p) => {
                            const nextImgs = p.images.filter((i) => i !== url)
                            const nextThumb = p.thumbnail === url ? (nextImgs[0] || "") : p.thumbnail
                            return { ...p, images: nextImgs, thumbnail: nextThumb }
                          })
                        }
                      >
                        <Trash />
                      </Button>
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <Text size="xsmall" className="text-ui-fg-muted">Фото не выбраны (можно загрузить выше).</Text>
            )}
          </div>
        </Container>
      ) : (
        <Container className="divide-y p-0">
          <div className="px-6 py-4 flex flex-wrap items-center justify-between gap-2">
            <div>
              <Heading level="h2">Категория и статусы (APEKS)</Heading>
              <Text size="small" className="text-ui-fg-subtle">
                Быстрое управление наличием, производителем и категориями карточки.
              </Text>
            </div>
            {productLiveUrl ? (
              <a href={productLiveUrl} target="_blank" rel="noopener noreferrer" className="text-xs underline text-ui-fg-interactive">
                Открыть товар на сайте
              </a>
            ) : null}
          </div>
          <div className="px-6 py-4 grid grid-cols-1 md:grid-cols-3 gap-4 items-end">
            <div>
              <Label className="mb-1.5 block text-xs">Артикул</Label>
              <Input value={form.article} onChange={(e) => setForm((p) => ({ ...p, article: e.target.value }))} />
            </div>
            <div>
              <Label className="mb-1.5 block text-xs">Производитель</Label>
              <Input value={form.manufacturer} onChange={(e) => setForm((p) => ({ ...p, manufacturer: e.target.value }))} />
            </div>
            <div className="flex items-center gap-4 pb-1">
              <Label className="flex items-center gap-2 text-xs">
                <Checkbox checked={form.in_stock} onCheckedChange={(c) => setForm((p) => ({ ...p, in_stock: Boolean(c) }))} />
                <span>В наличии</span>
              </Label>
            </div>
          </div>
          <div className="px-6 py-4 flex flex-wrap gap-3">
            {categories.map((cat) => (
              <Label key={cat.id} className="flex items-center gap-2 text-xs border rounded-md px-3 py-1.5 cursor-pointer">
                <Checkbox checked={form.category_ids.includes(cat.id)} onCheckedChange={() => toggleCategory(cat.id)} />
                <span>{cat.name}</span>
              </Label>
            ))}
          </div>
        </Container>
      )}

      {/* Price & Personal Discount Block (like PRISM) */}
      <Container className="divide-y p-0">
        <div className="px-6 py-4 flex flex-wrap items-center justify-between gap-3">
          <div>
            <Heading level="h2">Цена и персональная скидка (как в PRISM)</Heading>
            <Text size="small" className="text-ui-fg-subtle">
              При наличии скидки на карточке товара в каталоге, на главной и на странице товара появляется красный бейдж с %.
            </Text>
          </div>
          {computedDiscountPct > 0 ? (
            <Badge color="red">Бейдж на витрине: -{computedDiscountPct}% ({formatRub(effectiveBasePrice)} вместо {formatRub(form.old_price || 0)})</Badge>
          ) : (
            <Badge color="grey">Обычная цена (без бейджа скидки)</Badge>
          )}
        </div>

        <div className="px-6 py-4 grid grid-cols-1 md:grid-cols-4 gap-4 items-end">
          <div>
            <Label className="mb-1.5 block text-xs">Цена продажи (₽)</Label>
            <Input
              type="number"
              min={0}
              value={effectiveBasePrice}
              onChange={(e) => setBasePriceEverywhere(Number(e.target.value) || 0, form.old_price)}
            />
          </div>
          <div>
            <Label className="mb-1.5 block text-xs">Цена без скидки (зачёркнутая, ₽)</Label>
            <Input
              type="number"
              min={0}
              value={form.old_price ?? ""}
              placeholder="Пусто = без скидки"
              onChange={(e) => {
                const raw = e.target.value.trim()
                setBasePriceEverywhere(effectiveBasePrice, raw ? Number(raw) : null)
              }}
            />
          </div>
          <div>
            <Label className="mb-1.5 block text-xs">Персональная скидка (%)</Label>
            <Input
              type="number"
              min={1}
              max={99}
              value={discountInput}
              placeholder="Например: 15"
              onChange={(e) => setDiscountInput(e.target.value)}
            />
          </div>
          <div className="flex flex-wrap gap-2">
            <Button type="button" size="small" variant="secondary" onClick={applyPersonalDiscount}>
              Применить % скидки
            </Button>
            {computedDiscountPct > 0 || form.old_price ? (
              <Button type="button" size="small" variant="transparent" onClick={resetDiscount}>
                Сбросить скидку
              </Button>
            ) : null}
          </div>
        </div>
      </Container>

      {/* Full Kit Management (Kits right of photo on Product page) */}
      <Container className="divide-y p-0">
        <div className="px-6 py-4 flex flex-wrap items-center justify-between gap-3">
          <div>
            <Heading level="h2">Комплектация товара (справа от фото на странице товара)</Heading>
            <Text size="small" className="text-ui-fg-subtle">
              Полный контроль: добавление, редактирование и удаление комплектаций с точной ценой.
            </Text>
          </div>
          <div className="flex items-center gap-2">
            <Button
              type="button"
              size="small"
              variant={form.kit_config.mode === "addons" ? "primary" : "secondary"}
              onClick={() => switchKitMode("addons")}
            >
              Чекбоксы ПО / Контроллер
            </Button>
            <Button
              type="button"
              size="small"
              variant={form.kit_config.mode === "variants" ? "primary" : "secondary"}
              onClick={() => switchKitMode("variants")}
            >
              Список комплектаций
            </Button>
          </div>
        </div>

        {form.kit_config.mode === "addons" ? (
          <div className="px-6 py-4 space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4 items-end border rounded-lg p-3">
              <Label className="flex items-center gap-2 text-xs">
                <Switch
                  checked={Boolean(form.kit_config.software?.enabled)}
                  onCheckedChange={(checked) =>
                    setForm((p) => ({
                      ...p,
                      kit_config: {
                        ...p.kit_config,
                        software: {
                          enabled: checked,
                          name: p.kit_config.software?.name || "Лицензия ПО ApekSurv 8.0",
                          price: p.kit_config.software?.price ?? 20000,
                        },
                      },
                    }))
                  }
                />
                <span>Опция 1 (ПО)</span>
              </Label>
              <div>
                <Label className="mb-1 block text-xs">Название опции 1</Label>
                <Input
                  value={form.kit_config.software?.name || ""}
                  disabled={!form.kit_config.software?.enabled}
                  onChange={(e) =>
                    setForm((p) => ({
                      ...p,
                      kit_config: {
                        ...p.kit_config,
                        software: {
                          enabled: Boolean(p.kit_config.software?.enabled),
                          name: e.target.value,
                          price: p.kit_config.software?.price ?? 0,
                        },
                      },
                    }))
                  }
                />
              </div>
              <div>
                <Label className="mb-1 block text-xs">Доплата (+ ₽)</Label>
                <Input
                  type="number"
                  min={0}
                  disabled={!form.kit_config.software?.enabled}
                  value={form.kit_config.software?.price ?? 0}
                  onChange={(e) =>
                    setForm((p) => ({
                      ...p,
                      kit_config: {
                        ...p.kit_config,
                        software: {
                          enabled: Boolean(p.kit_config.software?.enabled),
                          name: p.kit_config.software?.name || "ПО",
                          price: Number(e.target.value) || 0,
                        },
                      },
                    }))
                  }
                />
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4 items-end border rounded-lg p-3">
              <Label className="flex items-center gap-2 text-xs">
                <Switch
                  checked={Boolean(form.kit_config.controller?.enabled)}
                  onCheckedChange={(checked) =>
                    setForm((p) => ({
                      ...p,
                      kit_config: {
                        ...p.kit_config,
                        controller: {
                          enabled: checked,
                          name: p.kit_config.controller?.name || "Контроллер CS3i",
                          price: p.kit_config.controller?.price ?? 40000,
                        },
                      },
                    }))
                  }
                />
                <span>Опция 2 (Контроллер)</span>
              </Label>
              <div>
                <Label className="mb-1 block text-xs">Название опции 2</Label>
                <Input
                  value={form.kit_config.controller?.name || ""}
                  disabled={!form.kit_config.controller?.enabled}
                  onChange={(e) =>
                    setForm((p) => ({
                      ...p,
                      kit_config: {
                        ...p.kit_config,
                        controller: {
                          enabled: Boolean(p.kit_config.controller?.enabled),
                          name: e.target.value,
                          price: p.kit_config.controller?.price ?? 0,
                        },
                      },
                    }))
                  }
                />
              </div>
              <div>
                <Label className="mb-1 block text-xs">Доплата (+ ₽)</Label>
                <Input
                  type="number"
                  min={0}
                  disabled={!form.kit_config.controller?.enabled}
                  value={form.kit_config.controller?.price ?? 0}
                  onChange={(e) =>
                    setForm((p) => ({
                      ...p,
                      kit_config: {
                        ...p.kit_config,
                        controller: {
                          enabled: Boolean(p.kit_config.controller?.enabled),
                          name: p.kit_config.controller?.name || "Контроллер",
                          price: Number(e.target.value) || 0,
                        },
                      },
                    }))
                  }
                />
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4 items-end">
              <div>
                <Label className="mb-1 block text-xs">Спец-цена полного комплекта (₽, опц.)</Label>
                <Input
                  type="number"
                  min={0}
                  value={form.kit_config.fullPrice ?? ""}
                  placeholder="По умолчанию: сумма базовой + опций"
                  onChange={(e) =>
                    setForm((p) => ({
                      ...p,
                      kit_config: {
                        ...p.kit_config,
                        fullPrice: e.target.value.trim() ? Number(e.target.value) : null,
                      },
                    }))
                  }
                />
              </div>
              <div className="flex items-center gap-2 pb-2">
                <Checkbox
                  checked={Boolean(form.kit_config.hasBonusPole)}
                  onCheckedChange={(c) =>
                    setForm((p) => ({ ...p, kit_config: { ...p.kit_config, hasBonusPole: Boolean(c) } }))
                  }
                />
                <Label className="text-xs">Подарок при полном комплекте</Label>
              </div>
              <div>
                <Label className="mb-1 block text-xs">Текст подарка</Label>
                <Input
                  disabled={!form.kit_config.hasBonusPole}
                  value={form.kit_config.bonusPoleText || ""}
                  onChange={(e) =>
                    setForm((p) => ({ ...p, kit_config: { ...p.kit_config, bonusPoleText: e.target.value } }))
                  }
                />
              </div>
            </div>
          </div>
        ) : (
          <div className="px-6 py-4 space-y-3">
            {(form.kit_config.variants || []).map((v, idx) => (
              <div key={idx} className="grid grid-cols-1 md:grid-cols-12 gap-3 items-end border rounded-lg p-3">
                <div className="md:col-span-4">
                  <Label className="mb-1 block text-xs">Название комплектации {idx === 0 ? "(основная)" : ""}</Label>
                  <Input
                    value={v.title}
                    onChange={(e) => {
                      const next = [...(form.kit_config.variants || [])]
                      next[idx] = { ...next[idx], title: e.target.value }
                      setForm((p) => ({ ...p, kit_config: { ...p.kit_config, variants: next } }))
                    }}
                    placeholder="Например: С контроллером CS5i"
                  />
                </div>
                <div className="md:col-span-2">
                  <Label className="mb-1 block text-xs">SKU</Label>
                  <Input
                    value={v.sku}
                    onChange={(e) => {
                      const next = [...(form.kit_config.variants || [])]
                      next[idx] = { ...next[idx], sku: e.target.value }
                      setForm((p) => ({ ...p, kit_config: { ...p.kit_config, variants: next } }))
                    }}
                    placeholder={`${form.article || "SKU"}-${idx === 0 ? "base" : `kit-${idx + 1}`}`}
                  />
                </div>
                <div className="md:col-span-2">
                  <Label className="mb-1 block text-xs">Точная цена (₽)</Label>
                  <Input
                    type="number"
                    min={0}
                    value={v.price}
                    onChange={(e) => {
                      const nextPrice = Number(e.target.value) || 0
                      const next = [...(form.kit_config.variants || [])]
                      next[idx] = { ...next[idx], price: nextPrice }
                      setForm((p) => ({
                        ...p,
                        price: idx === 0 ? nextPrice : p.price,
                        kit_config: { ...p.kit_config, variants: next },
                      }))
                    }}
                  />
                </div>
                <div className="md:col-span-2">
                  <Label className="mb-1 block text-xs">Старая цена (₽)</Label>
                  <Input
                    type="number"
                    min={0}
                    value={v.oldPrice ?? ""}
                    placeholder="Опционально"
                    onChange={(e) => {
                      const nextOld = e.target.value.trim() ? Number(e.target.value) : null
                      const next = [...(form.kit_config.variants || [])]
                      next[idx] = { ...next[idx], oldPrice: nextOld }
                      setForm((p) => ({
                        ...p,
                        old_price: idx === 0 ? nextOld : p.old_price,
                        kit_config: { ...p.kit_config, variants: next },
                      }))
                    }}
                  />
                </div>
                <div className="md:col-span-2 flex items-center justify-end gap-1">
                  <Button type="button" size="small" variant="transparent" disabled={idx === 0} onClick={() => moveVariant(idx, -1)}>
                    <ArrowUpMini />
                  </Button>
                  <Button
                    type="button"
                    size="small"
                    variant="transparent"
                    disabled={idx === (form.kit_config.variants || []).length - 1}
                    onClick={() => moveVariant(idx, 1)}
                  >
                    <ArrowDownMini />
                  </Button>
                  <Button
                    type="button"
                    size="small"
                    variant="transparent"
                    disabled={(form.kit_config.variants || []).length <= 1}
                    onClick={() => {
                      const next = (form.kit_config.variants || []).filter((_, i) => i !== idx)
                      setForm((p) => ({
                        ...p,
                        price: Number(next[0]?.price ?? p.price),
                        kit_config: { ...p.kit_config, variants: next },
                      }))
                    }}
                  >
                    <Trash />
                  </Button>
                </div>
              </div>
            ))}
            <Button
              type="button"
              size="small"
              variant="secondary"
              onClick={() => {
                const next = [
                  ...(form.kit_config.variants || []),
                  { title: "", sku: "", price: effectiveBasePrice, oldPrice: null },
                ]
                setForm((p) => ({ ...p, kit_config: { ...p.kit_config, variants: next } }))
              }}
            >
              <Plus /> Добавить комплектацию
            </Button>
          </div>
        )}
      </Container>

      {/* Technical Advantages Block */}
      <Container className="divide-y p-0">
        <div className="px-6 py-4 flex flex-wrap items-center justify-between gap-3">
          <div>
            <Heading level="h2">Блок «Технические преимущества» на странице товара</Heading>
            <Text size="small" className="text-ui-fg-subtle">
              Отображается над «Техническими характеристиками» (пример: APEKS AP30). Выключите или оставьте пустым, чтобы скрыть блок.
            </Text>
          </div>
          <Label className="flex items-center gap-2 text-xs">
            <Switch
              checked={form.show_promo_features}
              onCheckedChange={(checked) => setForm((p) => ({ ...p, show_promo_features: checked }))}
            />
            <span>{form.show_promo_features ? "Показывать на сайте" : "Скрыт"}</span>
          </Label>
        </div>

        {form.show_promo_features ? (
          <div className="px-6 py-4 space-y-3">
            {form.promo_features.map((feat, idx) => (
              <div key={idx} className="border rounded-lg p-3 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <Text size="xsmall" weight="plus">Преимущество #{idx + 1}</Text>
                  <div className="flex items-center gap-1">
                    <Button type="button" size="small" variant="transparent" disabled={idx === 0} onClick={() => movePromo(idx, -1)}>
                      <ArrowUpMini />
                    </Button>
                    <Button type="button" size="small" variant="transparent" disabled={idx === form.promo_features.length - 1} onClick={() => movePromo(idx, 1)}>
                      <ArrowDownMini />
                    </Button>
                    <Button
                      type="button"
                      size="small"
                      variant="transparent"
                      onClick={() => setForm((p) => ({ ...p, promo_features: p.promo_features.filter((_, i) => i !== idx) }))}
                    >
                      <Trash />
                    </Button>
                  </div>
                </div>
                <Input
                  placeholder="Заголовок (например: Технология лазера)"
                  value={feat.title}
                  onChange={(e) => {
                    const copy = [...form.promo_features]
                    copy[idx] = { ...copy[idx], title: e.target.value }
                    setForm((p) => ({ ...p, promo_features: copy }))
                  }}
                />
                <Textarea
                  rows={2}
                  placeholder="Подробное описание преимущества..."
                  value={feat.text}
                  onChange={(e) => {
                    const copy = [...form.promo_features]
                    copy[idx] = { ...copy[idx], text: e.target.value }
                    setForm((p) => ({ ...p, promo_features: copy }))
                  }}
                />
              </div>
            ))}
            <Button
              type="button"
              size="small"
              variant="secondary"
              onClick={() => setForm((p) => ({ ...p, promo_features: [...p.promo_features, { title: "", text: "" }] }))}
            >
              <Plus /> Добавить преимущество
            </Button>
          </div>
        ) : null}
      </Container>

      {/* Brochure Upload Block */}
      <Container className="divide-y p-0">
        <div className="px-6 py-4 flex flex-wrap items-center justify-between gap-3">
          <div>
            <Heading level="h2">Брошюра товара (кнопка «Скачать брошюру» внизу страницы)</Heading>
            <Text size="small" className="text-ui-fg-subtle">
              Загрузите PDF-брошюру или укажите прямую ссылку. Если файл не указан, блок брошюры не отображается.
            </Text>
          </div>
          <label className="cursor-pointer inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md border text-xs font-medium hover:bg-ui-bg-subtle">
            <Plus />
            <span>{uploadingBrochure ? "Загрузка..." : "Загрузить файл брошюры"}</span>
            <input
              type="file"
              accept=".pdf,.doc,.docx,.zip,application/pdf"
              className="hidden"
              disabled={uploadingBrochure}
              onChange={handleBrochureUpload}
            />
          </label>
        </div>

        <div className="px-6 py-4 grid grid-cols-1 md:grid-cols-3 gap-4 items-end">
          <div className="md:col-span-2">
            <Label className="mb-1 block text-xs">Ссылка на файл брошюры (URL или загруженный файл)</Label>
            <Input
              value={form.brochure_url}
              placeholder="Пусто = блок брошюры скрыт"
              onChange={(e) => setForm((p) => ({ ...p, brochure_url: e.target.value }))}
            />
          </div>
          <div>
            <Label className="mb-1 block text-xs">Имя файла при скачивании</Label>
            <Input
              value={form.brochure_file_name}
              placeholder="Например: AP60_brochure.pdf"
              onChange={(e) => setForm((p) => ({ ...p, brochure_file_name: e.target.value }))}
            />
          </div>
          {form.brochure_url ? (
            <div className="md:col-span-3 flex flex-wrap items-center justify-between gap-2 pt-1">
              <div className="flex items-center gap-2 text-xs">
                <Badge color="green">Файл прикреплён</Badge>
                {form.brochure_size ? <span className="text-ui-fg-subtle">{form.brochure_size}</span> : null}
                <a href={form.brochure_url} target="_blank" rel="noopener noreferrer" className="underline text-ui-fg-interactive">
                  Проверить ссылку
                </a>
              </div>
              <Button
                type="button"
                size="small"
                variant="secondary"
                onClick={() => setForm((p) => ({ ...p, brochure_url: "", brochure_file_name: "", brochure_size: "" }))}
              >
                <Trash /> Удалить брошюру
              </Button>
            </div>
          ) : null}
        </div>
      </Container>

      {/* Catalog Filters Assignment */}
      <Container className="divide-y p-0">
        <div className="px-6 py-4">
          <Heading level="h2">Фильтры каталога для этого товара</Heading>
          <Text size="small" className="text-ui-fg-subtle">
            Параметры, по которым товар будет находиться в левой панели фильтров в каталоге. Набор фильтров управляется в разделе «Категории и фильтры».
          </Text>
        </div>
        <div className="px-6 py-4 grid grid-cols-1 md:grid-cols-2 gap-4">
          {(filtersConfig.groups || []).map((grp) => (
            <div key={grp.id} className="border rounded-lg p-3 space-y-2">
              <Text size="small" weight="plus">{grp.title}</Text>
              <div className="space-y-1.5">
                {grp.options.map((opt) => (
                  <Label key={opt.id} className="flex items-center gap-2 text-xs cursor-pointer">
                    <Checkbox
                      checked={form.filters.includes(opt.id)}
                      onCheckedChange={() => toggleFilterOption(opt.id)}
                    />
                    <span>{opt.label}</span>
                  </Label>
                ))}
              </div>
            </div>
          ))}
        </div>
      </Container>

      {/* Optional Specs Constructor (in Full mode) */}
      {showCoreFields ? (
        <Container className="divide-y p-0">
          <div className="px-6 py-4 flex items-center justify-between gap-2">
            <div>
              <Heading level="h2">Технические характеристики (опционально)</Heading>
              <Text size="small" className="text-ui-fg-subtle">
                Группы параметров для таблицы «Технические характеристики» на странице товара.
              </Text>
            </div>
            <Button
              type="button"
              size="small"
              variant="secondary"
              onClick={() =>
                setForm((p) => ({
                  ...p,
                  specs: [...p.specs, { group: "Основные параметры", items: [{ name: "", val: "" }] }],
                }))
              }
            >
              <Plus /> Добавить группу
            </Button>
          </div>
          {form.specs.length > 0 ? (
            <div className="px-6 py-4 space-y-4">
              {form.specs.map((grp, gIdx) => (
                <div key={gIdx} className="border rounded-lg p-3 space-y-2.5">
                  <div className="flex items-center gap-2">
                    <Input
                      value={grp.group}
                      placeholder="Название группы (например: Точность измерений)"
                      onChange={(e) => {
                        const copy = [...form.specs]
                        copy[gIdx] = { ...copy[gIdx], group: e.target.value }
                        setForm((p) => ({ ...p, specs: copy }))
                      }}
                    />
                    <Button
                      type="button"
                      size="small"
                      variant="transparent"
                      onClick={() => setForm((p) => ({ ...p, specs: p.specs.filter((_, i) => i !== gIdx) }))}
                    >
                      <Trash />
                    </Button>
                  </div>
                  <div className="space-y-2">
                    {grp.items.map((row, rIdx) => (
                      <div key={rIdx} className="grid grid-cols-1 sm:grid-cols-11 gap-2 items-center">
                        <div className="sm:col-span-4">
                          <Input
                            size="small"
                            placeholder="Параметр"
                            value={row.name}
                            onChange={(e) => {
                              const copy = [...form.specs]
                              const nextItems = [...copy[gIdx].items]
                              nextItems[rIdx] = { ...nextItems[rIdx], name: e.target.value }
                              copy[gIdx] = { ...copy[gIdx], items: nextItems }
                              setForm((p) => ({ ...p, specs: copy }))
                            }}
                          />
                        </div>
                        <div className="sm:col-span-6">
                          <Input
                            size="small"
                            placeholder="Значение"
                            value={row.val}
                            onChange={(e) => {
                              const copy = [...form.specs]
                              const nextItems = [...copy[gIdx].items]
                              nextItems[rIdx] = { ...nextItems[rIdx], val: e.target.value }
                              copy[gIdx] = { ...copy[gIdx], items: nextItems }
                              setForm((p) => ({ ...p, specs: copy }))
                            }}
                          />
                        </div>
                        <div className="sm:col-span-1 flex justify-end">
                          <Button
                            type="button"
                            size="small"
                            variant="transparent"
                            onClick={() => {
                              const copy = [...form.specs]
                              copy[gIdx] = {
                                ...copy[gIdx],
                                items: copy[gIdx].items.filter((_, i) => i !== rIdx),
                              }
                              setForm((p) => ({ ...p, specs: copy }))
                            }}
                          >
                            <Trash />
                          </Button>
                        </div>
                      </div>
                    ))}
                    <Button
                      type="button"
                      size="small"
                      variant="secondary"
                      onClick={() => {
                        const copy = [...form.specs]
                        copy[gIdx] = { ...copy[gIdx], items: [...copy[gIdx].items, { name: "", val: "" }] }
                        setForm((p) => ({ ...p, specs: copy }))
                      }}
                    >
                      <Plus /> Строка параметра
                    </Button>
                  </div>
                </div>
              ))}
            </div>
          ) : null}
        </Container>
      ) : null}

      {/* Bottom Save Action */}
      <div className="flex justify-end pb-4">
        <Button type="button" variant="primary" disabled={saving} isLoading={saving} onClick={handleSave}>
          {submitLabel || (form.id ? "Сохранить изменения товара" : "Создать товар и опубликовать")}
        </Button>
      </div>
    </div>
  )
}
