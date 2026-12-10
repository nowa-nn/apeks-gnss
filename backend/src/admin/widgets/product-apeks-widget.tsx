import { defineWidgetConfig } from "@medusajs/admin-sdk"
import { Alert, Container, Heading, Text } from "@medusajs/ui"
import { useCallback, useEffect, useState } from "react"
import {
  ApeksProductEditor,
  ApeksProductFormState,
  CatalogFiltersState,
  CategoryItem,
} from "../components/apeks-product-editor"

type ProductWidgetProps = {
  data: {
    id: string
  }
}

const ProductApeksWidget = ({ data }: ProductWidgetProps) => {
  const [productState, setProductState] = useState<ApeksProductFormState | null>(null)
  const [categories, setCategories] = useState<CategoryItem[]>([])
  const [filtersConfig, setFiltersConfig] = useState<CatalogFiltersState>({
    showPriceFilter: true,
    showManufacturerFilter: true,
    showInStockFilter: true,
    groups: [],
  })
  const [storefrontUrl, setStorefrontUrl] = useState("")
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState("")

  const loadWidget = useCallback(async () => {
    setLoading(true)
    setError("")
    try {
      const [metaRes, prodRes] = await Promise.all([
        fetch("/admin/apeks-catalog-meta", { credentials: "include" }),
        fetch(`/admin/apeks-products/${data.id}`, { credentials: "include" }),
      ])
      const metaJson = await metaRes.json()
      const prodJson = await prodRes.json()
      if (!metaRes.ok) throw new Error(metaJson.message || "Ошибка загрузки фильтров")
      if (!prodRes.ok) throw new Error(prodJson.message || "Ошибка загрузки параметров товара")
      setCategories(metaJson.categories || [])
      if (metaJson.filters) setFiltersConfig(metaJson.filters)
      if (metaJson.storefront_url) setStorefrontUrl(metaJson.storefront_url)
      setProductState(prodJson.product)
    } catch (err) {
      setError(err instanceof Error ? err.message : "Ошибка загрузки блока APEKS")
    } finally {
      setLoading(false)
    }
  }, [data.id])

  useEffect(() => {
    loadWidget()
  }, [loadWidget])

  if (loading) {
    return (
      <Container className="p-6">
        <Heading level="h2">Настройки витрины APEKS</Heading>
        <Text size="small" className="text-ui-fg-subtle mt-1">Загрузка скидок, комплектаций, характеристик, брошюры и преимуществ...</Text>
      </Container>
    )
  }

  if (error || !productState) {
    return <Alert variant="error">{error || "Не удалось загрузить настройки товара APEKS"}</Alert>
  }

  return (
    <div className="mt-4">
      <ApeksProductEditor
        initialState={productState}
        categories={categories}
        filtersConfig={filtersConfig}
        storefrontUrl={storefrontUrl}
        showCoreFields={false}
        onCategoriesRefresh={loadWidget}
        onSaved={(saved) => setProductState(saved)}
        onCopied={(copied) => {
          if (copied.id) {
            window.location.href = `/app/products/${copied.id}`
          }
        }}
      />
    </div>
  )
}

export const config = defineWidgetConfig({
  zone: "product.details.after",
})

export default ProductApeksWidget
