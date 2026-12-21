import { ArrowDownMini, ArrowUpMini, CloneDashed, Plus, Trash } from "@medusajs/icons"
import {
  Alert,
  Badge,
  Button,
  Checkbox,
  Container,
  Heading,
  Input,
  Label,
  Select,
  Switch,
  Text,
  Textarea,
} from "@medusajs/ui"
import { type ChangeEvent, type DragEvent, useEffect, useMemo, useState } from "react"
import { flattenCategoryTree } from "./category-tree"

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
  rank?: number | null
  parent_category_id?: string | null
}

export type PromoFeature = { title: string; text: string }
export type SpecGroup = { group: string; items: { name: string; val: string }[] }

export type KitAddonRow = {
  id: string
  name: string
  price: number
}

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
  addons: KitAddonRow[]
  fullPrice?: number | null
  full_price_custom?: boolean
  hasBonusPole?: boolean
  bonusPoleText?: string | null
  variants?: KitVariantRow[]
}

export type ApeksProductFormState = {
  id?: string
  title: string
  description: string
  short_desc: string
  handle: string
  apeks_slug?: string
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
      mode: "addons",
      basePrice: 0,
      addons: [],
      fullPrice: null,
      hasBonusPole: false,
      bonusPoleText: "Карбоновая веха 2.2 м в подарок",
    },
  }
}

export function normalizeFormState(raw: Partial<ApeksProductFormState>): ApeksProductFormState {
  const base = createEmptyProductState()
  const kc = raw.kit_config as any
  const basePrice = Number(kc?.basePrice ?? raw.price ?? 0)
  let addons: KitAddonRow[] = []

  if (kc?.mode === "addons") {
    if (Array.isArray(kc.addons)) {
      addons = kc.addons
        .filter((a: any) => a && String(a.name || "").trim())
        .map((a: any, idx: number) => ({
          id: String(a.id || `addon-${idx + 1}`),
          name: String(a.name || "").trim(),
          price: Math.max(0, Math.round(Number(a.price) || 0)),
        }))
    } else {
      if (kc.software?.enabled && kc.software?.name) {
        addons.push({
          id: "addon-software",
          name: String(kc.software.name),
          price: Math.max(0, Math.round(Number(kc.software.price) || 0)),
        })
      }
      if (kc.controller?.enabled && kc.controller?.name) {
        addons.push({
          id: "addon-controller",
          name: String(kc.controller.name),
          price: Math.max(0, Math.round(Number(kc.controller.price) || 0)),
        })
      }
    }
  } else if (Array.isArray(kc?.variants) && kc.variants.length > 1) {
    const firstAmt = Number(kc.variants[0]?.price ?? basePrice)
    addons = kc.variants.slice(1).map((v: any, idx: number) => {
      const amt = Number(v.price) || 0
      const delta = amt > firstAmt ? amt - firstAmt : amt
      return {
        id: `addon-${idx + 1}`,
        name: String(v.title || `Опция ${idx + 1}`),
        price: Math.max(0, Math.round(delta)),
      }
    })
  }

  const kit_config: KitConfigState = {
    mode: "addons",
    basePrice,
    addons,
    fullPrice:
      kc?.full_price_custom === true && kc?.fullPrice !== undefined && kc?.fullPrice !== null
        ? Number(kc.fullPrice)
        : null,
    full_price_custom: Boolean(kc?.full_price_custom === true && kc?.fullPrice),
    hasBonusPole: Boolean(kc?.hasBonusPole),
    bonusPoleText: kc?.bonusPoleText || "Карбоновая веха 2.2 м в подарок",
  }

  return {
    ...base,
    ...raw,
    title: String(raw.title || ""),
    description: String(raw.description || ""),
    short_desc: String(raw.short_desc || ""),
    handle: String(raw.handle || ""),
    apeks_slug: raw.apeks_slug ? String(raw.apeks_slug) : undefined,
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

function uploadAdminFile(
  file: File,
  onProgress?: (pct: number) => void
): Promise<{ url: string; name: string; sizeLabel: string }> {
  return new Promise((resolve, reject) => {
    const form = new FormData()
    form.append("files", file, file.name)
    const xhr = new XMLHttpRequest()
    xhr.open("POST", "/admin/apeks-uploads", true)
    xhr.withCredentials = true

    if (xhr.upload && onProgress) {
      xhr.upload.onprogress = (ev) => {
        if (ev.lengthComputable && ev.total > 0) {
          onProgress(Math.min(99, Math.round((ev.loaded / ev.total) * 100)))
        }
      }
    }

    xhr.onload = () => {
      let json: any = {}
      try {
        json = JSON.parse(xhr.responseText || "{}")
      } catch {
        json = {}
      }
      if (xhr.status < 200 || xhr.status >= 300) {
        reject(new Error(json.message || `Ошибка загрузки файла (${xhr.status})`))
        return
      }
      const uploaded = json.files?.[0]
      if (!uploaded?.url) {
        reject(new Error("Сервер не вернул URL загруженного файла"))
        return
      }
      if (onProgress) onProgress(100)
      const ext = file.name.split(".").pop()?.toUpperCase() || "FILE"
      const sz = formatFileSize(file.size)
      resolve({
        url: String(uploaded.url),
        name: file.name,
        sizeLabel: sz ? `${ext}, ${sz}` : ext,
      })
    }

    xhr.onerror = () => {
      reject(new Error("Сетевая ошибка при загрузке файла на сервер"))
    }
    xhr.ontimeout = () => {
      reject(new Error("Превышено время ожидания загрузки файла"))
    }
    xhr.send(form)
  })
}

type NumericInputProps = {
  value: number | null | undefined
  onChangeNumber: (next: number | null) => void
  allowZeroEmpty?: boolean
  placeholder?: string
  disabled?: boolean
  max?: number
}

const NumericPriceInput = ({
  value,
  onChangeNumber,
  allowZeroEmpty = true,
  placeholder = "0",
  disabled = false,
  max,
}: NumericInputProps) => {
  const formatVal = (val: number | null | undefined) => {
    if (val === null || val === undefined) return ""
    if (allowZeroEmpty && val === 0) return ""
    return String(val)
  }

  const [text, setText] = useState<string>(() => formatVal(value))

  useEffect(() => {
    const numInState = text === "" ? null : Number(text)
    if (value === null || value === undefined) {
      if (text !== "") setText("")
      return
    }
    if (value === 0 && text === "") return
    if (numInState !== value) {
      setText(String(value))
    }
  }, [value])

  const handleChange = (e: ChangeEvent<HTMLInputElement>) => {
    const cleaned = e.target.value.replace(/[^\d]/g, "")
    setText(cleaned)
    if (cleaned === "") {
      onChangeNumber(null)
      return
    }
    let parsed = Number(cleaned)
    if (max !== undefined && parsed > max) parsed = max
    onChangeNumber(parsed)
  }

  return (
    <Input
      type="text"
      inputMode="numeric"
      disabled={disabled}
      value={text}
      placeholder={placeholder}
      onChange={handleChange}
    />
  )
}

type DropZoneProps = {
  accept?: string
  multiple?: boolean
  uploading: boolean
  progress: number
  title: string
  subtitle?: string
  onFiles: (files: FileList) => void
}

const FileDropZone = ({ accept, multiple, uploading, progress, title, subtitle, onFiles }: DropZoneProps) => {
  const [dragOver, setDragOver] = useState(false)

  const handleDrop = (e: DragEvent<HTMLLabelElement>) => {
    e.preventDefault()
    e.stopPropagation()
    setDragOver(false)
    if (uploading) return
    if (e.dataTransfer?.files?.length) {
      onFiles(e.dataTransfer.files)
    }
  }

  return (
    <label
      onDragOver={(e) => {
        e.preventDefault()
        if (!uploading) setDragOver(true)
      }}
      onDragLeave={() => setDragOver(false)}
      onDrop={handleDrop}
      className={`flex flex-col items-center justify-center rounded-lg border border-dashed px-4 py-4 text-center transition cursor-pointer ${
        dragOver
          ? "border-ui-border-interactive bg-ui-bg-subtle"
          : "border-ui-border-strong bg-ui-bg-subtle/40 hover:bg-ui-bg-subtle"
      }`}
    >
      <div className="flex items-center gap-1.5 text-xs font-medium text-ui-fg-base">
        <Plus />
        <span>{uploading ? `Загрузка... ${progress}%` : title}</span>
      </div>
      {subtitle ? (
        <span className="mt-1 text-[11px] text-ui-fg-subtle">{subtitle}</span>
      ) : null}
      <input
        type="file"
        accept={accept}
        multiple={multiple}
        disabled={uploading}
        className="hidden"
        onChange={(e) => {
          if (e.target.files?.length) {
            onFiles(e.target.files)
            e.target.value = ""
          }
        }}
      />
    </label>
  )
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
  onCopied?: (copied: ApeksProductFormState) => void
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
  onCopied,
}: Props) => {
  const [form, setForm] = useState<ApeksProductFormState>(() => normalizeFormState(initialState))
  const [saving, setSaving] = useState(false)
  const [copying, setCopying] = useState(false)
  const [uploadingImage, setUploadingImage] = useState(false)
  const [imageProgress, setImageProgress] = useState(0)
  const [uploadingBrochure, setUploadingBrochure] = useState(false)
  const [brochureProgress, setBrochureProgress] = useState(0)
  const [creatingCat, setCreatingCat] = useState(false)
  const [newCategoryName, setNewCategoryName] = useState("")
  const [newCategoryParentId, setNewCategoryParentId] = useState("__root__")
  const [newSubcatDraft, setNewSubcatDraft] = useState("")
  const [newSubcatList, setNewSubcatList] = useState<string[]>([])
  const treeCategories = useMemo(() => flattenCategoryTree(categories), [categories])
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

  const effectiveBasePrice = Number(form.price || 0)

  const computedDiscountPct =
    form.old_price && form.old_price > effectiveBasePrice && effectiveBasePrice > 0
      ? Math.max(1, Math.min(99, Math.round(((form.old_price - effectiveBasePrice) / form.old_price) * 100)))
      : 0

  const addonsSum = (form.kit_config.addons || []).reduce(
    (sum, a) => sum + Math.max(0, Math.round(Number(a.price) || 0)),
    0
  )

  const setBasePriceEverywhere = (nextPrice: number, nextOldPrice: number | null) => {
    const cleanPrice = Math.max(0, Math.round(nextPrice))
    setForm((prev) => ({
      ...prev,
      price: cleanPrice,
      old_price: nextOldPrice,
      kit_config: {
        ...prev.kit_config,
        basePrice: cleanPrice,
        // Changing base price resets stale custom bundle override so full kit recalculates as base + addons
        fullPrice: null,
        full_price_custom: false,
      },
    }))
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
      const currentBase = Number(prev.price || 0)
      const originalBase =
        prev.old_price && prev.old_price > currentBase ? prev.old_price : currentBase
      const discountedBase = Math.max(1, Math.round(originalBase * factor))
      return {
        ...prev,
        price: discountedBase,
        old_price: originalBase,
        discount_percent: pct,
        kit_config: {
          ...prev.kit_config,
          basePrice: discountedBase,
          fullPrice: null,
          full_price_custom: false,
        },
      }
    })
  }

  const resetDiscount = () => {
    setDiscountInput("")
    setForm((prev) => {
      const currentBase = Number(prev.price || 0)
      const restoredBase =
        prev.old_price && prev.old_price > currentBase ? prev.old_price : currentBase
      return {
        ...prev,
        price: restoredBase,
        old_price: null,
        discount_percent: null,
        kit_config: {
          ...prev.kit_config,
          basePrice: restoredBase,
          fullPrice: null,
          full_price_custom: false,
        },
      }
    })
  }

  const handleImageFiles = async (files: FileList) => {
    if (!files?.length) return
    setUploadingImage(true)
    setImageProgress(0)
    setError("")
    try {
      const uploadedUrls: string[] = []
      for (let i = 0; i < files.length; i += 1) {
        const file = files.item(i)
        if (!file) continue
        const res = await uploadAdminFile(file, setImageProgress)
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
      setImageProgress(0)
    }
  }

  const handleBrochureFiles = async (files: FileList) => {
    const file = files?.[0]
    if (!file) return
    setUploadingBrochure(true)
    setBrochureProgress(0)
    setError("")
    try {
      const uploaded = await uploadAdminFile(file, setBrochureProgress)
      setForm((prev) => ({
        ...prev,
        brochure_url: uploaded.url,
        brochure_file_name: uploaded.name,
        brochure_size: uploaded.sizeLabel,
      }))
    } catch (err) {
      setError(err instanceof Error ? err.message : "Ошибка загрузки файла")
    } finally {
      setUploadingBrochure(false)
      setBrochureProgress(0)
    }
  }

  const addInlineSubcatDraft = () => {
    const clean = newSubcatDraft.trim()
    if (!clean) return
    setNewSubcatList((prev) => [...prev, clean])
    setNewSubcatDraft("")
  }

  const handleCreateCategoryInline = async () => {
    const name = newCategoryName.trim()
    if (!name) return
    const pendingSub = newSubcatDraft.trim()
    const subcategories = [
      ...newSubcatList,
      ...(pendingSub ? [pendingSub] : []),
    ]
    setCreatingCat(true)
    setError("")
    try {
      const res = await fetch("/admin/apeks-catalog-meta", {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "create_category",
          category: {
            name,
            parent_category_id: newCategoryParentId === "__root__" ? null : newCategoryParentId,
          },
          subcategories,
        }),
      })
      const json = await res.json()
      if (!res.ok) throw new Error(json.message || "Не удалось создать категорию")
      const createdId = json.created?.id
      const createdSubIds: string[] = Array.isArray(json.created_subcategories)
        ? json.created_subcategories.map((c: any) => c?.id).filter(Boolean)
        : []
      setNewCategoryName("")
      setNewCategoryParentId("__root__")
      setNewSubcatDraft("")
      setNewSubcatList([])
      if (onCategoriesRefresh) await onCategoriesRefresh()
      const idsToAdd = [createdId, ...createdSubIds].filter(Boolean) as string[]
      if (idsToAdd.length > 0) {
        setForm((prev) => {
          const nextIds = new Set(prev.category_ids)
          for (const id of idsToAdd) nextIds.add(id)
          return { ...prev, category_ids: Array.from(nextIds) }
        })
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
      const kitPayload: KitConfigState = {
        mode: "addons",
        basePrice: effectiveBasePrice,
        addons: form.kit_config.addons || [],
        fullPrice: form.kit_config.full_price_custom ? (form.kit_config.fullPrice ?? null) : null,
        full_price_custom: Boolean(form.kit_config.full_price_custom && form.kit_config.fullPrice),
        hasBonusPole: Boolean(form.kit_config.hasBonusPole),
        bonusPoleText: form.kit_config.bonusPoleText || "Карбоновая веха 2.2 м в подарок",
      }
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
        specs: form.specs,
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

  const handleCopy = async () => {
    if (!form.id || copying) return
    setCopying(true)
    setError("")
    setSuccess("")
    try {
      const res = await fetch(`/admin/apeks-products/${form.id}/copy`, {
        method: "POST",
        credentials: "include",
      })
      const json = await res.json()
      if (!res.ok) throw new Error(json.message || "Ошибка копирования товара")
      const copied = normalizeFormState(json.product)
      setForm(copied)
      setDiscountInput(copied.discount_percent ? String(copied.discount_percent) : "")
      setSuccess("Создана копия товара (черновик). Проверьте поля и при необходимости опубликуйте.")
      if (onCopied) onCopied(copied)
    } catch (err) {
      setError(err instanceof Error ? err.message : "Ошибка копирования товара")
    } finally {
      setCopying(false)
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

  const moveAddon = (idx: number, dir: -1 | 1) => {
    const list = form.kit_config.addons || []
    const nextIdx = idx + dir
    if (nextIdx < 0 || nextIdx >= list.length) return
    const copy = [...list]
    const [item] = copy.splice(idx, 1)
    copy.splice(nextIdx, 0, item)
    setForm((prev) => ({
      ...prev,
      kit_config: { ...prev.kit_config, addons: copy },
    }))
  }

  const renderCategorySelectorContent = () => (
    <div className="space-y-3">
      <div className="flex flex-wrap gap-2">
        {treeCategories.map(({ category: cat, depth }) => (
          <Label
            key={cat.id}
            style={{ marginLeft: depth > 0 ? `${Math.min(depth, 3) * 12}px` : undefined }}
            className={`flex items-center gap-2 text-xs border rounded-md px-3 py-1.5 cursor-pointer ${
              depth > 0 ? "bg-ui-bg-subtle border-dashed" : ""
            }`}
          >
            <Checkbox
              checked={form.category_ids.includes(cat.id)}
              onCheckedChange={() => toggleCategory(cat.id)}
            />
            <span>{depth > 0 ? `↳ ${cat.name}` : cat.name}</span>
          </Label>
        ))}
      </div>

      <div className="rounded-lg border border-dashed p-3 space-y-2.5 bg-ui-bg-subtle">
        <Text size="xsmall" weight="plus">
          Создать категорию или подкатегорию
        </Text>
        <div className="grid grid-cols-1 md:grid-cols-12 gap-2 items-center">
          <div className="md:col-span-5">
            <Input
              size="small"
              value={newCategoryName}
              onChange={(e) => setNewCategoryName(e.target.value)}
              placeholder="Название категории или подкатегории..."
            />
          </div>
          <div className="md:col-span-4">
            <Select value={newCategoryParentId} onValueChange={setNewCategoryParentId}>
              <Select.Trigger>
                <Select.Value placeholder="Корневая категория" />
              </Select.Trigger>
              <Select.Content>
                <Select.Item value="__root__">Корневая категория</Select.Item>
                {treeCategories.map(({ category: cat, depth }) => (
                  <Select.Item key={cat.id} value={cat.id}>
                    {`${"— ".repeat(depth)}${cat.name}`}
                  </Select.Item>
                ))}
              </Select.Content>
            </Select>
          </div>
          <div className="md:col-span-3 flex justify-end">
            <Button
              type="button"
              size="small"
              variant="secondary"
              disabled={creatingCat || !newCategoryName.trim()}
              isLoading={creatingCat}
              onClick={handleCreateCategoryInline}
            >
              <Plus /> Создать
            </Button>
          </div>
        </div>

        <div className="space-y-1.5 pt-1 border-t border-ui-border-base/60">
          <div className="flex flex-wrap items-center gap-2">
            <div className="flex-1 min-w-[200px]">
              <Input
                size="small"
                value={newSubcatDraft}
                onChange={(e) => setNewSubcatDraft(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault()
                    addInlineSubcatDraft()
                  }
                }}
                placeholder="Подкатегория для создаваемой категории (опц.)..."
              />
            </div>
            <Button
              type="button"
              size="small"
              variant="transparent"
              disabled={!newSubcatDraft.trim()}
              onClick={addInlineSubcatDraft}
            >
              <Plus /> Добавить подкатегорию
            </Button>
          </div>
          {newSubcatList.length > 0 ? (
            <div className="flex flex-wrap gap-1.5">
              {newSubcatList.map((subName, sIdx) => (
                <Badge key={`${subName}-${sIdx}`} color="blue">
                  <span>↳ {subName}</span>
                  <button
                    type="button"
                    className="ml-1.5 hover:opacity-70"
                    onClick={() => setNewSubcatList((prev) => prev.filter((_, i) => i !== sIdx))}
                  >
                    ×
                  </button>
                </Badge>
              ))}
            </div>
          ) : null}
        </div>
      </div>
    </div>
  )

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
              {form.id ? (
                <Button
                  type="button"
                  size="small"
                  variant="secondary"
                  disabled={copying || saving}
                  isLoading={copying}
                  onClick={handleCopy}
                >
                  <CloneDashed /> Копировать карточку
                </Button>
              ) : null}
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
            <div className="md:col-span-2">
              <Label className="mb-1.5 block text-xs">Название товара *</Label>
              <Input
                value={form.title}
                onChange={(e) => setForm((p) => ({ ...p, title: e.target.value }))}
                placeholder="Например: ГНСС-приемник APEKS AP60 PRO"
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
            <Label className="text-xs font-semibold block">Категории и подкатегории товара (синхронизированы с каталогом)</Label>
            {renderCategorySelectorContent()}
          </div>

          {/* Images */}
          <div className="px-6 py-4 space-y-3">
            <div>
              <Label className="text-xs font-semibold block">Фотографии товара</Label>
              <Text size="xsmall" className="text-ui-fg-subtle">
                Перетащите изображения в область ниже или нажмите, чтобы выбрать файлы для галереи.
              </Text>
            </div>

            <FileDropZone
              accept="image/*"
              multiple={true}
              uploading={uploadingImage}
              progress={imageProgress}
              title="Перетащите фото сюда или выберите с компьютера"
              subtitle="Поддерживается мультизагрузка PNG, JPG, WEBP"
              onFiles={handleImageFiles}
            />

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
          <div className="px-6 py-4">
            <Label className="mb-2 block text-xs font-semibold">Категории и подкатегории товара</Label>
            {renderCategorySelectorContent()}
          </div>
        </Container>
      )}

      {/* Price & Personal Discount Block */}
      <Container className="divide-y p-0">
        <div className="px-6 py-4 flex flex-wrap items-center justify-between gap-3">
          <div>
            <Heading level="h2">Цена и персональная скидка</Heading>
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
            <NumericPriceInput
              value={effectiveBasePrice}
              placeholder="Например: 99000"
              onChangeNumber={(next) => setBasePriceEverywhere(next ?? 0, form.old_price)}
            />
          </div>
          <div>
            <Label className="mb-1.5 block text-xs">Цена без скидки (зачёркнутая, ₽)</Label>
            <NumericPriceInput
              value={form.old_price}
              placeholder="Пусто = без скидки"
              onChangeNumber={(next) => setBasePriceEverywhere(effectiveBasePrice, next)}
            />
          </div>
          <div>
            <Label className="mb-1.5 block text-xs">Персональная скидка (%)</Label>
            <Input
              type="text"
              inputMode="numeric"
              value={discountInput}
              placeholder="Например: 15"
              onChange={(e) => setDiscountInput(e.target.value.replace(/[^\d]/g, "").slice(0, 2))}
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

      {/* Full Kit Management (Unified Multi-Checkbox Options right of photo) */}
      <Container className="divide-y p-0">
        <div className="px-6 py-4 flex flex-wrap items-center justify-between gap-3">
          <div>
            <Heading level="h2">Комплектация товара (чекбоксы опций + к цене)</Heading>
            <Text size="small" className="text-ui-fg-subtle">
              Покупатель сможет отмечать сразу несколько опций галочками; справа от опции выводится доплата (+ ₽ к базовой цене).
            </Text>
          </div>
          <Button
            type="button"
            size="small"
            variant="secondary"
            disabled={(form.kit_config.addons || []).length >= 5}
            onClick={() => {
              const next = [
                ...(form.kit_config.addons || []),
                { id: `addon-${Date.now()}`, name: "", price: 0 },
              ]
              setForm((p) => ({ ...p, kit_config: { ...p.kit_config, mode: "addons", addons: next } }))
            }}
          >
            <Plus /> Добавить опцию комплектации
          </Button>
        </div>

        <div className="px-6 py-4 space-y-3">
          {(form.kit_config.addons || []).length === 0 ? (
            <Text size="small" className="text-ui-fg-subtle">
              Дополнительных опций комплектации нет — товар продаётся по базовой цене ({formatRub(effectiveBasePrice)}). Нажмите «Добавить опцию комплектации», чтобы добавить ПО, контроллер, веху или другой аксессуар.
            </Text>
          ) : (
            (form.kit_config.addons || []).map((addon, idx) => (
              <div key={addon.id || idx} className="grid grid-cols-1 md:grid-cols-12 gap-3 items-end border rounded-lg p-3">
                <div className="md:col-span-6">
                  <Label className="mb-1 block text-xs">Название опции #{idx + 1}</Label>
                  <Input
                    value={addon.name}
                    onChange={(e) => {
                      const next = [...(form.kit_config.addons || [])]
                      next[idx] = { ...next[idx], name: e.target.value }
                      setForm((p) => ({ ...p, kit_config: { ...p.kit_config, addons: next } }))
                    }}
                    placeholder="Например: Лицензия ПО ApekSurv 8.0 или Контроллер CS3i"
                  />
                </div>
                <div className="md:col-span-4">
                  <Label className="mb-1 block text-xs">Доплата за опцию (+ ₽ к базовой цене)</Label>
                  <NumericPriceInput
                    value={addon.price}
                    placeholder="Например: 20000"
                    onChangeNumber={(nextVal) => {
                      const next = [...(form.kit_config.addons || [])]
                      next[idx] = { ...next[idx], price: nextVal ?? 0 }
                      setForm((p) => ({ ...p, kit_config: { ...p.kit_config, addons: next } }))
                    }}
                  />
                </div>
                <div className="md:col-span-2 flex items-center justify-end gap-1">
                  <Button type="button" size="small" variant="transparent" disabled={idx === 0} onClick={() => moveAddon(idx, -1)}>
                    <ArrowUpMini />
                  </Button>
                  <Button
                    type="button"
                    size="small"
                    variant="transparent"
                    disabled={idx === (form.kit_config.addons || []).length - 1}
                    onClick={() => moveAddon(idx, 1)}
                  >
                    <ArrowDownMini />
                  </Button>
                  <Button
                    type="button"
                    size="small"
                    variant="transparent"
                    onClick={() => {
                      const next = (form.kit_config.addons || []).filter((_, i) => i !== idx)
                      setForm((p) => ({ ...p, kit_config: { ...p.kit_config, addons: next } }))
                    }}
                  >
                    <Trash />
                  </Button>
                </div>
              </div>
            ))
          )}

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4 items-end pt-3 border-t">
            <div className="flex items-center gap-2 pb-2">
              <Checkbox
                checked={Boolean(form.kit_config.hasBonusPole)}
                onCheckedChange={(c) =>
                  setForm((p) => ({ ...p, kit_config: { ...p.kit_config, hasBonusPole: Boolean(c) } }))
                }
              />
              <Label className="text-xs">
                {(form.kit_config.addons || []).length >= 1
                  ? "Бонус при выборе всех опций комплекта"
                  : "Подарок / бонус в комплекте"}
              </Label>
            </div>
            <div>
              <Label className="mb-1 block text-xs">Текст бонуса / подарка</Label>
              <Input
                disabled={!form.kit_config.hasBonusPole}
                placeholder="Например: Карбоновая веха 2.2 м в подарок"
                value={form.kit_config.bonusPoleText || ""}
                onChange={(e) =>
                  setForm((p) => ({ ...p, kit_config: { ...p.kit_config, bonusPoleText: e.target.value } }))
                }
              />
            </div>
            {(form.kit_config.addons || []).length >= 2 ? (
              <div>
                <Label className="mb-1 block text-xs">
                  Спец-цена за все опции (₽, по умолчанию: {formatRub(effectiveBasePrice + addonsSum)})
                </Label>
                <NumericPriceInput
                  value={form.kit_config.full_price_custom ? form.kit_config.fullPrice : null}
                  placeholder={`Авто: ${formatRub(effectiveBasePrice + addonsSum)}`}
                  onChangeNumber={(nextVal) =>
                    setForm((p) => ({
                      ...p,
                      kit_config: {
                        ...p.kit_config,
                        fullPrice: nextVal && nextVal > 0 ? nextVal : null,
                        full_price_custom: Boolean(nextVal && nextVal > 0),
                      },
                    }))
                  }
                />
              </div>
            ) : (
              <div className="text-xs text-ui-fg-subtle pb-2">
                {(form.kit_config.addons || []).length === 1
                  ? "При выборе опции на сайте покажется бонус «✓ В комплекте: ...»."
                  : "Бонус отобразится сразу в карточке товара на сайте."}
              </div>
            )}
          </div>
        </div>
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
        <div className="px-6 py-4 space-y-3">
          <div>
            <Heading level="h2">Брошюра товара (кнопка «Скачать брошюру» внизу страницы)</Heading>
            <Text size="small" className="text-ui-fg-subtle">
              Перетащите PDF-брошюру или другой файл ниже, либо укажите прямую ссылку. Если файл не указан, блок брошюры не отображается.
            </Text>
          </div>
          <FileDropZone
            accept=".pdf,.doc,.docx,.zip,.apk,application/pdf"
            multiple={false}
            uploading={uploadingBrochure}
            progress={brochureProgress}
            title="Перетащите файл брошюры сюда или выберите с компьютера"
            subtitle="Поддерживаются PDF, ZIP, DOCX (до 512 МБ)"
            onFiles={handleBrochureFiles}
          />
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

      {/* Specs Constructor (in both Quick Add & Product Widget) */}
      <Container className="divide-y p-0">
        <div className="px-6 py-4 flex items-center justify-between gap-2">
          <div>
            <Heading level="h2">Технические характеристики ({form.specs.length})</Heading>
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

      {/* Bottom Save & Copy Actions */}
      <div className="flex flex-wrap items-center justify-end gap-2 pb-4">
        {form.id ? (
          <Button type="button" variant="secondary" disabled={copying || saving} isLoading={copying} onClick={handleCopy}>
            <CloneDashed /> Копировать карточку
          </Button>
        ) : null}
        <Button type="button" variant="primary" disabled={saving || copying} isLoading={saving} onClick={handleSave}>
          {submitLabel || (form.id ? "Сохранить изменения товара" : "Создать товар и опубликовать")}
        </Button>
      </div>
    </div>
  )
}
