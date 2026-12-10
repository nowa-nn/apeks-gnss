import { defineRouteConfig } from "@medusajs/admin-sdk"
import { ArrowDownTray, ArrowUpTray } from "@medusajs/icons"
import { Alert, Badge, Button, Checkbox, Container, Heading, Label, Text } from "@medusajs/ui"
import { type DragEvent, useState } from "react"

type ImportSummary = {
  total: number
  created: number
  updated: number
  skipped: number
  categories_created: number
  filters_restored: boolean
  errors: { index: number; handle?: string; title?: string; message: string }[]
}

const CatalogExportPage = () => {
  const [downloading, setDownloading] = useState<"json" | "csv" | "medusa" | null>(null)
  const [importing, setImporting] = useState(false)
  const [dragActive, setDragActive] = useState(false)
  const [selectedFileName, setSelectedFileName] = useState("")
  const [fileContent, setFileContent] = useState("")
  const [previewInfo, setPreviewInfo] = useState<string>("")
  const [updateExisting, setUpdateExisting] = useState(true)
  const [restoreFilters, setRestoreFilters] = useState(true)
  const [error, setError] = useState("")
  const [notice, setNotice] = useState("")
  const [summary, setSummary] = useState<ImportSummary | null>(null)

  const downloadBackup = async (format: "json" | "csv") => {
    setDownloading(format)
    setError("")
    setNotice("")
    try {
      const res = await fetch(`/admin/apeks-catalog/export?format=${format}`, {
        credentials: "include",
      })
      if (!res.ok) {
        const errJson = await res.json().catch(() => ({}))
        throw new Error(errJson.message || `Ошибка экспорта (${res.status})`)
      }
      const blob = await res.blob()
      const stamp = new Date().toISOString().slice(0, 10)
      const filename = `apeks-catalog-${stamp}.${format}`
      const url = URL.createObjectURL(blob)
      const link = document.createElement("a")
      link.href = url
      link.download = filename
      document.body.appendChild(link)
      link.click()
      document.body.removeChild(link)
      URL.revokeObjectURL(url)
      setNotice(`Файл ${filename} успешно скачан.`)
    } catch (err) {
      setError(err instanceof Error ? err.message : "Не удалось скачать файл экспорта")
    } finally {
      setDownloading(null)
    }
  }

  const triggerMedusaExport = async () => {
    setDownloading("medusa")
    setError("")
    setNotice("")
    try {
      const res = await fetch("/admin/products/export", {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({}),
      })
      const json = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(json.message || "Ошибка запуска экспорта Medusa")
      setNotice(
        "Стандартный CSV-экспорт Medusa запущен. Через пару секунд откройте колокольчик уведомлений (справа сверху) и нажмите «Download»."
      )
    } catch (err) {
      setError(err instanceof Error ? err.message : "Ошибка стандартного экспорта")
    } finally {
      setDownloading(null)
    }
  }

  const readBackupFile = async (file: File) => {
    setError("")
    setNotice("")
    setSummary(null)
    const text = await file.text()
    const clean = text.replace(/^\uFEFF/, "").trim()
    if (!clean) {
      setError("Выбранный файл пуст.")
      return
    }

    let info = `${file.name} (${Math.max(1, Math.round(file.size / 1024))} КБ)`
    if (clean.startsWith("{") || clean.startsWith("[")) {
      try {
        const parsed = JSON.parse(clean)
        const count = Array.isArray(parsed) ? parsed.length : Array.isArray(parsed?.products) ? parsed.products.length : 0
        info += ` · JSON (${count} товаров)`
      } catch {
        setError("Файл похож на JSON, но содержит синтаксическую ошибку.")
        return
      }
    } else {
      const lines = clean.split(/\r?\n/).filter((l) => l.trim())
      info += ` · CSV (${Math.max(0, lines.length - 1)} строк)`
    }

    setSelectedFileName(file.name)
    setFileContent(clean)
    setPreviewInfo(info)
  }

  const handleDrop = (e: DragEvent<HTMLElement>) => {
    e.preventDefault()
    e.stopPropagation()
    setDragActive(false)
    const file = e.dataTransfer?.files?.[0]
    if (file) {
      readBackupFile(file)
    }
  }

  const handleImport = async () => {
    if (!fileContent) {
      setError("Сначала выберите файл резервной копии (.json или .csv).")
      return
    }
    setImporting(true)
    setError("")
    setNotice("")
    setSummary(null)
    try {
      const format = fileContent.startsWith("{") || fileContent.startsWith("[") ? "json" : "csv"
      const res = await fetch("/admin/apeks-catalog/import", {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          format,
          content: fileContent,
          mode: updateExisting ? "upsert" : "create_missing",
          restore_filters: restoreFilters,
        }),
      })
      const json = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(json.message || "Ошибка импорта каталога")
      setSummary(json as ImportSummary)
      setNotice(
        `Импорт завершён: обработано ${json.total}, создано ${json.created}, обновлено ${json.updated}, пропущено ${json.skipped}.`
      )
    } catch (err) {
      setError(err instanceof Error ? err.message : "Ошибка загрузки товаров из файла")
    } finally {
      setImporting(false)
    }
  }

  return (
    <div className="flex flex-col gap-y-4">
      <Container className="divide-y p-0">
        <div className="px-6 py-5">
          <Heading level="h1">Экспорт и восстановление каталога APEKS</Heading>
          <Text size="small" className="text-ui-fg-subtle mt-1">
            Выгрузка всех товаров вместе с ценами, скидками, комплектациями, бонусами, техническими характеристиками, преимуществами, брошюрами и фильтрами — и обратная загрузка в каталог при необходимости.
          </Text>
        </div>

        <div className="px-6 py-5 grid grid-cols-1 md:grid-cols-3 gap-4">
          <div className="border rounded-lg p-4 flex flex-col justify-between gap-3">
            <div>
              <div className="flex items-center gap-2 mb-1">
                <Text weight="plus" size="small">Полная копия (JSON)</Text>
                <Badge color="green">Рекомендуется</Badge>
              </div>
              <Text size="xsmall" className="text-ui-fg-subtle">
                Сохраняет 100% данных: характеристики, преимущества, опции комплекта, подарки, брошюры, фото, категории и фильтры.
              </Text>
            </div>
            <Button
              type="button"
              variant="primary"
              isLoading={downloading === "json"}
              disabled={downloading !== null}
              onClick={() => downloadBackup("json")}
            >
              <ArrowDownTray /> Скачать JSON-бэкап
            </Button>
          </div>

          <div className="border rounded-lg p-4 flex flex-col justify-between gap-3">
            <div>
              <Text weight="plus" size="small" className="mb-1 block">Таблица каталога (CSV)</Text>
              <Text size="xsmall" className="text-ui-fg-subtle">
                Открывается в Excel / Google Таблицах (UTF-8), также сохраняет все поля витрины и подходит для обратного импорта.
              </Text>
            </div>
            <Button
              type="button"
              variant="secondary"
              isLoading={downloading === "csv"}
              disabled={downloading !== null}
              onClick={() => downloadBackup("csv")}
            >
              <ArrowDownTray /> Скачать CSV для Excel
            </Button>
          </div>

          <div className="border rounded-lg p-4 flex flex-col justify-between gap-3">
            <div>
              <Text weight="plus" size="small" className="mb-1 block">Стандартный экспорт Medusa</Text>
              <Text size="xsmall" className="text-ui-fg-subtle">
                Формирует стандартный CSV в уведомлениях (без расширенных полей витрины). Ссылка скачивания починена.
              </Text>
            </div>
            <Button
              type="button"
              variant="secondary"
              isLoading={downloading === "medusa"}
              disabled={downloading !== null}
              onClick={triggerMedusaExport}
            >
              Запустить CSV в Medusa
            </Button>
          </div>
        </div>
      </Container>

      {error ? <Alert variant="error">{error}</Alert> : null}
      {notice ? <Alert variant="success">{notice}</Alert> : null}

      <Container className="divide-y p-0">
        <div className="px-6 py-4">
          <Heading level="h2">Загрузить товары обратно из файла</Heading>
          <Text size="small" className="text-ui-fg-subtle">
            Поддерживаются файлы экспорта APEKS (.json и .csv), а также стандартный CSV-экспорт Medusa.
          </Text>
        </div>

        <div className="px-6 py-5 space-y-4">
          <label
            onDragOver={(e) => {
              e.preventDefault()
              e.stopPropagation()
              setDragActive(true)
            }}
            onDragLeave={(e) => {
              e.preventDefault()
              e.stopPropagation()
              setDragActive(false)
            }}
            onDrop={handleDrop}
            className={`flex flex-col items-center justify-center rounded-lg border-2 border-dashed px-4 py-8 text-center transition cursor-pointer ${
              dragActive ? "border-ui-fg-interactive bg-ui-bg-subtle" : "border-ui-border-base hover:bg-ui-bg-subtle"
            }`}
          >
            <ArrowUpTray className="mb-2 text-ui-fg-subtle" />
            <Text size="small" weight="plus">
              {selectedFileName ? `Выбран файл: ${selectedFileName}` : "Перетащите .json или .csv файл сюда либо нажмите для выбора"}
            </Text>
            <Text size="xsmall" className="text-ui-fg-subtle mt-1">
              {previewInfo || "Резервная копия apeks-catalog-*.json или apeks-catalog-*.csv"}
            </Text>
            <input
              type="file"
              accept=".json,.csv,application/json,text/csv"
              className="hidden"
              onChange={(e) => {
                const file = e.target.files?.[0]
                if (file) readBackupFile(file)
                e.target.value = ""
              }}
            />
          </label>

          <div className="flex flex-col sm:flex-row gap-4">
            <label className="flex items-center gap-2 text-xs cursor-pointer">
              <Checkbox
                checked={updateExisting}
                onCheckedChange={(c) => setUpdateExisting(Boolean(c))}
              />
              <span>Обновлять уже существующие товары (по URL / ID), иначе создавать только отсутствующие</span>
            </label>

            <label className="flex items-center gap-2 text-xs cursor-pointer">
              <Checkbox
                checked={restoreFilters}
                onCheckedChange={(c) => setRestoreFilters(Boolean(c))}
              />
              <span>Восстанавливать конфигурацию фильтров (из JSON)</span>
            </label>
          </div>

          <div className="flex items-center justify-end">
            <Button
              type="button"
              variant="primary"
              disabled={!fileContent || importing}
              isLoading={importing}
              onClick={handleImport}
            >
              <ArrowUpTray /> Загрузить каталог в базу
            </Button>
          </div>

          {summary ? (
            <div className="border rounded-lg p-4 space-y-2 text-xs bg-ui-bg-subtle">
              <div className="flex flex-wrap gap-4 font-medium">
                <span>Всего строк: {summary.total}</span>
                <span>Создано: {summary.created}</span>
                <span>Обновлено: {summary.updated}</span>
                <span>Пропущено: {summary.skipped}</span>
                <span>Создано категорий: {summary.categories_created}</span>
              </div>
              {summary.errors.length > 0 ? (
                <div className="text-ui-fg-error space-y-1 pt-2 border-t">
                  <Label className="text-xs">Ошибки по отдельным строкам ({summary.errors.length}):</Label>
                  {summary.errors.map((errItem, idx) => (
                    <div key={idx}>
                      #{errItem.index} ({errItem.title || errItem.handle || "без названия"}): {errItem.message}
                    </div>
                  ))}
                </div>
              ) : null}
            </div>
          ) : null}
        </div>
      </Container>
    </div>
  )
}

export const config = defineRouteConfig({
  label: "Экспорт и импорт",
  icon: ArrowDownTray,
})

export default CatalogExportPage
