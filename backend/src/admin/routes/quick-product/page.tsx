import { defineRouteConfig } from "@medusajs/admin-sdk"
import { Plus, SquaresPlus } from "@medusajs/icons"
import { Alert, Button, Container, Heading, Text } from "@medusajs/ui"
import { useCallback, useEffect, useState } from "react"
import {
  ApeksProductEditor,
  ApeksProductFormState,
  CatalogFiltersState,
  CategoryItem,
  createEmptyProductState,
} from "../../components/apeks-product-editor"

const DEFAULT_FILTERS_FALLBACK: CatalogFiltersState = {
  showPriceFilter: true,
  showManufacturerFilter: true,
  showInStockFilter: true,
  groups: [],
}

const QuickProductPage = () => {
  const [products, setProducts] = useState<ApeksProductFormState[]>([])
  const [categories, setCategories] = useState<CategoryItem[]>([])
  const [filtersConfig, setFiltersConfig] = useState<CatalogFiltersState>(DEFAULT_FILTERS_FALLBACK)
  const [storefrontUrl, setStorefrontUrl] = useState("")
  const [selectedId, setSelectedId] = useState<string>("new")
  const [editorInitial, setEditorInitial] = useState<ApeksProductFormState>(() => createEmptyProductState())
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState("")

  const loadMeta = useCallback(async () => {
    const res = await fetch("/admin/apeks-catalog-meta", { credentials: "include" })
    const json = await res.json()
    if (!res.ok) throw new Error(json.message || "Ошибка загрузки категорий и фильтров")
    setCategories(json.categories || [])
    setFiltersConfig(json.filters || DEFAULT_FILTERS_FALLBACK)
    if (json.storefront_url) setStorefrontUrl(json.storefront_url)
  }, [])

  const loadAll = useCallback(async () => {
    setLoading(true)
    setError("")
    try {
      const [metaRes, prodRes] = await Promise.all([
        fetch("/admin/apeks-catalog-meta", { credentials: "include" }),
        fetch("/admin/apeks-products", { credentials: "include" }),
      ])
      const metaJson = await metaRes.json()
      const prodJson = await prodRes.json()
      if (!metaRes.ok) throw new Error(metaJson.message || "Ошибка загрузки метаданных")
      if (!prodRes.ok) throw new Error(prodJson.message || "Ошибка загрузки списка товаров")
      setCategories(metaJson.categories || [])
      setFiltersConfig(metaJson.filters || DEFAULT_FILTERS_FALLBACK)
      if (metaJson.storefront_url) setStorefrontUrl(metaJson.storefront_url)
      setProducts(prodJson.products || [])
    } catch (err) {
      setError(err instanceof Error ? err.message : "Ошибка загрузки")
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    loadAll()
  }, [loadAll])

  const handleSelectMode = (nextId: string) => {
    setSelectedId(nextId)
    if (nextId === "new") {
      setEditorInitial(createEmptyProductState())
      return
    }
    const found = products.find((p) => p.id === nextId)
    if (found) setEditorInitial({ ...found })
  }

  const handleSaved = async (saved: ApeksProductFormState) => {
    await loadAll()
    if (saved.id) {
      setSelectedId(saved.id)
      setEditorInitial({ ...saved })
    }
  }

  return (
    <div className="flex flex-col gap-y-4">
      <Container className="divide-y p-0">
        <div className="px-6 py-5 flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <Heading level="h1">Быстрое добавление и управление товаром</Heading>
            <Text size="small" className="text-ui-fg-subtle mt-1">
              Единая форма создания или редактирования товара: скидка с %-бейджем, комплектации и цены, технические преимущества, загрузка PDF-брошюры и фильтры.
            </Text>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Button
              type="button"
              size="small"
              variant={selectedId === "new" ? "primary" : "secondary"}
              onClick={() => handleSelectMode("new")}
            >
              <Plus /> Новый товар
            </Button>
            <Button
              type="button"
              size="small"
              variant="secondary"
              onClick={() => {
                window.location.href = "/app/catalog-export"
              }}
            >
              Экспорт / Импорт
            </Button>
            {selectedId !== "new" && editorInitial.id ? (
              <Button
                type="button"
                size="small"
                variant="secondary"
                onClick={() => {
                  window.location.href = `/app/products/${editorInitial.id}`
                }}
              >
                Открыть в Medusa
              </Button>
            ) : null}
          </div>
        </div>

        <div className="px-6 py-4 flex flex-col sm:flex-row sm:items-center gap-3">
          <Text size="small" weight="plus" className="shrink-0">
            Режим работы:
          </Text>
          <select
            value={selectedId}
            disabled={loading}
            onChange={(e) => handleSelectMode(e.target.value)}
            className="h-9 max-w-md w-full rounded-md border border-ui-border-base bg-ui-bg-field px-3 text-sm text-ui-fg-base focus:outline-none"
          >
            <option value="new">+ Создать новый товар</option>
            {products.map((p) => (
              <option key={p.id} value={p.id}>
                Редактировать: {p.title}{p.article ? ` (${p.article})` : ""}
              </option>
            ))}
          </select>
        </div>
      </Container>

      {error ? <Alert variant="error">{error}</Alert> : null}

      {loading ? (
        <Container className="p-6">
          <Text size="small" className="text-ui-fg-subtle">Загрузка данных каталога...</Text>
        </Container>
      ) : (
        <ApeksProductEditor
          initialState={editorInitial}
          categories={categories}
          filtersConfig={filtersConfig}
          storefrontUrl={storefrontUrl}
          showCoreFields={true}
          onCategoriesRefresh={loadMeta}
          onSaved={handleSaved}
          onCopied={handleSaved}
        />
      )}
    </div>
  )
}

export const config = defineRouteConfig({
  label: "Быстрое добавление",
  icon: SquaresPlus,
})

export default QuickProductPage
