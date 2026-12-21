import { defineRouteConfig } from "@medusajs/admin-sdk"
import { Adjustments, ArrowDownMini, ArrowUpMini, Plus, Trash } from "@medusajs/icons"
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
} from "@medusajs/ui"
import { useCallback, useEffect, useMemo, useState } from "react"
import type {
  CatalogFiltersState,
  CategoryItem,
  FilterGroup,
  FilterOption,
} from "../../components/apeks-product-editor"
import { flattenCategoryTree, getDescendantCategoryIds } from "../../components/category-tree"

const RU_KEY_MAP: Record<string, string> = {
  а: "a", б: "b", в: "v", г: "g", д: "d", е: "e", ё: "e", ж: "zh", з: "z",
  и: "i", й: "y", к: "k", л: "l", м: "m", н: "n", о: "o", п: "p", р: "r",
  с: "s", т: "t", у: "u", ф: "f", х: "kh", ц: "ts", ч: "ch", ш: "sh", щ: "shch",
  ъ: "", ы: "y", ь: "", э: "e", ю: "yu", я: "ya",
}

function makeSafeKey(text: string, fallbackPrefix: string): string {
  const lower = String(text || "").trim().toLowerCase()
  let out = ""
  for (const ch of lower) {
    out += ch in RU_KEY_MAP ? RU_KEY_MAP[ch] : ch
  }
  const clean = out.replace(/[^a-z0-9]+/g, "_").replace(/^_+|_+$/g, "").slice(0, 40)
  return clean || `${fallbackPrefix}_${Date.now()}`
}

const CatalogFiltersPage = () => {
  const [categories, setCategories] = useState<CategoryItem[]>([])
  const [filters, setFilters] = useState<CatalogFiltersState>({
    showPriceFilter: true,
    showManufacturerFilter: true,
    showInStockFilter: true,
    groups: [],
  })
  const [newCatName, setNewCatName] = useState("")
  const [newCatHandle, setNewCatHandle] = useState("")
  const [newCatParentId, setNewCatParentId] = useState("__root__")
  const [newSubcatName, setNewSubcatName] = useState("")
  const [newSubcatHandle, setNewSubcatHandle] = useState("")
  const [pendingSubcats, setPendingSubcats] = useState<Array<{ name: string; handle?: string }>>([])

  const [subcatTargetId, setSubcatTargetId] = useState<string | null>(null)
  const [inlineSubName, setInlineSubName] = useState("")
  const [inlineSubHandle, setInlineSubHandle] = useState("")

  const [editingCatId, setEditingCatId] = useState<string | null>(null)
  const [editingCatName, setEditingCatName] = useState("")
  const [editingCatParentId, setEditingCatParentId] = useState("__root__")
  const [loading, setLoading] = useState(true)
  const [savingFilters, setSavingFilters] = useState(false)
  const [busyCat, setBusyCat] = useState(false)
  const [error, setError] = useState("")
  const [notice, setNotice] = useState("")

  const treeCategories = useMemo(() => flattenCategoryTree(categories), [categories])

  const loadData = useCallback(async () => {
    setLoading(true)
    setError("")
    try {
      const res = await fetch("/admin/apeks-catalog-meta", { credentials: "include" })
      const json = await res.json()
      if (!res.ok) throw new Error(json.message || "Ошибка загрузки настроек каталога")
      setCategories(json.categories || [])
      setFilters(
        json.filters || {
          showPriceFilter: true,
          showManufacturerFilter: true,
          showInStockFilter: true,
          groups: [],
        }
      )
    } catch (err) {
      setError(err instanceof Error ? err.message : "Ошибка загрузки")
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    loadData()
  }, [loadData])

  const runCategoryAction = async (payload: Record<string, unknown>, successMsg: string) => {
    setBusyCat(true)
    setError("")
    setNotice("")
    try {
      const res = await fetch("/admin/apeks-catalog-meta", {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      })
      const json = await res.json()
      if (!res.ok) throw new Error(json.message || "Ошибка операции с категорией")
      await loadData()
      setNotice(successMsg)
    } catch (err) {
      setError(err instanceof Error ? err.message : "Ошибка операции")
    } finally {
      setBusyCat(false)
    }
  }

  const handleAddPendingSubcat = () => {
    const clean = newSubcatName.trim()
    if (!clean) return
    setPendingSubcats((prev) => [
      ...prev,
      { name: clean, ...(newSubcatHandle.trim() ? { handle: newSubcatHandle.trim() } : {}) },
    ])
    setNewSubcatName("")
    setNewSubcatHandle("")
  }

  const handleCreateCategory = async () => {
    const cleanName = newCatName.trim()
    if (!cleanName) return
    const extraSub = newSubcatName.trim()
      ? [{ name: newSubcatName.trim(), ...(newSubcatHandle.trim() ? { handle: newSubcatHandle.trim() } : {}) }]
      : []
    const subcategories = [...pendingSubcats, ...extraSub]
    const parentId = newCatParentId === "__root__" ? null : newCatParentId

    await runCategoryAction(
      {
        action: "create_category",
        category: {
          name: cleanName,
          handle: newCatHandle.trim() || undefined,
          parent_category_id: parentId,
        },
        subcategories,
      },
      subcategories.length > 0
        ? `Категория «${cleanName}» и ${subcategories.length} подкат. созданы`
        : parentId
          ? `Подкатегория «${cleanName}» создана и добавлена на витрину`
          : `Категория «${cleanName}» создана и добавлена на витрину`
    )
    setNewCatName("")
    setNewCatHandle("")
    setNewCatParentId("__root__")
    setNewSubcatName("")
    setNewSubcatHandle("")
    setPendingSubcats([])
  }

  const handleCreateSubcategoryForExisting = async (parentCat: CategoryItem) => {
    const cleanName = inlineSubName.trim()
    if (!cleanName) return
    await runCategoryAction(
      {
        action: "create_category",
        category: {
          name: cleanName,
          handle: inlineSubHandle.trim() || undefined,
          parent_category_id: parentCat.id,
        },
      },
      `Подкатегория «${cleanName}» создана внутри «${parentCat.name}»`
    )
    setSubcatTargetId(null)
    setInlineSubName("")
    setInlineSubHandle("")
  }

  const handleSaveCategoryEdit = async (catId: string) => {
    if (!editingCatName.trim()) return
    await runCategoryAction(
      {
        action: "update_category",
        category: {
          id: catId,
          name: editingCatName.trim(),
          parent_category_id: editingCatParentId === "__root__" ? null : editingCatParentId,
        },
      },
      "Категория обновлена"
    )
    setEditingCatId(null)
    setEditingCatName("")
    setEditingCatParentId("__root__")
  }

  const handleToggleCategoryActive = async (cat: CategoryItem) => {
    await runCategoryAction(
      { action: "update_category", category: { id: cat.id, is_active: cat.is_active === false } },
      cat.is_active === false ? `Категория «${cat.name}» включена` : `Категория «${cat.name}» скрыта с витрины`
    )
  }

  const handleDeleteCategory = async (cat: CategoryItem) => {
    await runCategoryAction(
      { action: "delete_category", category: { id: cat.id } },
      `Категория «${cat.name}» удалена`
    )
  }

  const saveFilters = async () => {
    setSavingFilters(true)
    setError("")
    setNotice("")
    try {
      const sanitized: CatalogFiltersState = {
        ...filters,
        groups: filters.groups.map((g, gi) => ({
          ...g,
          id: g.id.trim() || makeSafeKey(g.title, `grp_${gi}`),
          title: g.title.trim() || `Группа фильтров ${gi + 1}`,
          options: g.options.map((o, oi) => ({
            ...o,
            id: o.id.trim() || makeSafeKey(o.label, `opt_${oi}`),
            label: o.label.trim() || `Параметр ${oi + 1}`,
            shortLabel: (o.shortLabel || o.label || "").trim(),
          })),
        })),
      }
      const res = await fetch("/admin/apeks-catalog-meta", {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "save_filters", filters: sanitized }),
      })
      const json = await res.json()
      if (!res.ok) throw new Error(json.message || "Ошибка сохранения фильтров")
      setFilters(sanitized)
      setNotice("Фильтры каталога сохранены и синхронизированы с витриной")
    } catch (err) {
      setError(err instanceof Error ? err.message : "Ошибка сохранения")
    } finally {
      setSavingFilters(false)
    }
  }

  const addGroup = () => {
    const idx = filters.groups.length + 1
    const nextGroup: FilterGroup = {
      id: `custom_group_${Date.now()}`,
      title: `Новая группа фильтров ${idx}`,
      categoryHandles: [],
      showWhenAll: true,
      matchMode: "or",
      options: [{ id: `opt_${Date.now()}`, label: "Новый параметр", shortLabel: "Параметр", combine: "or" }],
    }
    setFilters((p) => ({ ...p, groups: [...p.groups, nextGroup] }))
  }

  const updateGroup = (gIdx: number, patch: Partial<FilterGroup>) => {
    setFilters((p) => {
      const next = [...p.groups]
      next[gIdx] = { ...next[gIdx], ...patch }
      return { ...p, groups: next }
    })
  }

  const moveGroup = (gIdx: number, dir: -1 | 1) => {
    const nextIdx = gIdx + dir
    if (nextIdx < 0 || nextIdx >= filters.groups.length) return
    const next = [...filters.groups]
    const [moved] = next.splice(gIdx, 1)
    next.splice(nextIdx, 0, moved)
    setFilters((p) => ({ ...p, groups: next }))
  }

  const toggleGroupCategory = (gIdx: number, catHandle: string) => {
    const grp = filters.groups[gIdx]
    const exists = grp.categoryHandles.includes(catHandle)
    const nextHandles = exists
      ? grp.categoryHandles.filter((h) => h !== catHandle)
      : [...grp.categoryHandles, catHandle]
    updateGroup(gIdx, { categoryHandles: nextHandles })
  }

  const addOption = (gIdx: number) => {
    const grp = filters.groups[gIdx]
    const nextOpt: FilterOption = {
      id: `opt_${Date.now()}_${grp.options.length + 1}`,
      label: "",
      shortLabel: "",
      combine: grp.matchMode === "or" ? "or" : "and",
    }
    updateGroup(gIdx, { options: [...grp.options, nextOpt] })
  }

  const updateOption = (gIdx: number, oIdx: number, patch: Partial<FilterOption>) => {
    const grp = filters.groups[gIdx]
    const nextOpts = [...grp.options]
    nextOpts[oIdx] = { ...nextOpts[oIdx], ...patch }
    updateGroup(gIdx, { options: nextOpts })
  }

  const moveOption = (gIdx: number, oIdx: number, dir: -1 | 1) => {
    const grp = filters.groups[gIdx]
    const nextIdx = oIdx + dir
    if (nextIdx < 0 || nextIdx >= grp.options.length) return
    const nextOpts = [...grp.options]
    const [moved] = nextOpts.splice(oIdx, 1)
    nextOpts.splice(nextIdx, 0, moved)
    updateGroup(gIdx, { options: nextOpts })
  }

  return (
    <div className="flex flex-col gap-y-4">
      <Container className="divide-y p-0">
        <div className="px-6 py-5 flex flex-wrap items-center justify-between gap-4">
          <div>
            <Heading level="h1">Категории и фильтры каталога</Heading>
            <Text size="small" className="text-ui-fg-subtle mt-1">
              Новые категории автоматически появляются в верхних плашках и левом сайдбаре каталога. Здесь также можно создавать, изменять и привязывать к категориям все группы фильтров.
            </Text>
          </div>
          <Button type="button" variant="primary" disabled={savingFilters || loading} isLoading={savingFilters} onClick={saveFilters}>
            Сохранить фильтры
          </Button>
        </div>
      </Container>

      {error ? <Alert variant="error">{error}</Alert> : null}
      {notice ? <Alert variant="success">{notice}</Alert> : null}

      {/* Categories Management */}
      <Container className="divide-y p-0">
        <div className="px-6 py-4">
          <Heading level="h2">Категории оборудования (синхронизированы с /catalog)</Heading>
          <Text size="small" className="text-ui-fg-subtle mt-1">
            Создание или переименование категории здесь (и в стандартном разделе Categories) сразу обновляет фильтр категорий на сайте.
          </Text>
        </div>

        <div className="px-6 py-4 space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-12 gap-3 items-end">
            <div className="md:col-span-4">
              <Label className="mb-1 block text-xs">Название новой категории</Label>
              <Input
                value={newCatName}
                placeholder="Например: Лазерные сканеры"
                onChange={(e) => setNewCatName(e.target.value)}
              />
            </div>
            <div className="md:col-span-3">
              <Label className="mb-1 block text-xs">Родительская категория</Label>
              <Select value={newCatParentId} onValueChange={setNewCatParentId}>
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
            <div className="md:col-span-3">
              <Label className="mb-1 block text-xs">URL handle (опц.)</Label>
              <Input
                value={newCatHandle}
                placeholder="Автоматически"
                onChange={(e) => setNewCatHandle(e.target.value)}
              />
            </div>
            <div className="md:col-span-2 flex justify-end">
              <Button
                type="button"
                variant="primary"
                disabled={busyCat || !newCatName.trim()}
                isLoading={busyCat}
                onClick={handleCreateCategory}
              >
                <Plus /> Создать
              </Button>
            </div>
          </div>

          {/* Subcategories builder right inside new category creation */}
          <div className="rounded-lg border border-dashed bg-ui-bg-subtle p-3.5 space-y-2.5">
            <div>
              <Label className="text-xs font-semibold block">
                Подкатегории для создаваемой категории (опционально)
              </Label>
              <Text size="xsmall" className="text-ui-fg-subtle">
                Можно сразу добавить одну или несколько подкатегорий — они создадутся автоматически вместе с новой категорией.
              </Text>
            </div>
            <div className="flex flex-wrap items-end gap-2">
              <div className="min-w-[200px] flex-1">
                <Input
                  size="small"
                  value={newSubcatName}
                  placeholder="Название подкатегории..."
                  onChange={(e) => setNewSubcatName(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      e.preventDefault()
                      handleAddPendingSubcat()
                    }
                  }}
                />
              </div>
              <div className="min-w-[160px]">
                <Input
                  size="small"
                  value={newSubcatHandle}
                  placeholder="Handle подкатегории (опц.)"
                  onChange={(e) => setNewSubcatHandle(e.target.value)}
                />
              </div>
              <Button
                type="button"
                size="small"
                variant="secondary"
                disabled={!newSubcatName.trim()}
                onClick={handleAddPendingSubcat}
              >
                <Plus /> Добавить подкатегорию
              </Button>
            </div>
            {pendingSubcats.length > 0 ? (
              <div className="flex flex-wrap gap-2 pt-1">
                {pendingSubcats.map((sub, idx) => (
                  <Badge key={`${sub.name}-${idx}`} color="blue">
                    <span>
                      ↳ {sub.name}
                      {sub.handle ? ` (${sub.handle})` : ""}
                    </span>
                    <button
                      type="button"
                      className="ml-1.5 hover:opacity-70"
                      onClick={() =>
                        setPendingSubcats((prev) => prev.filter((_, itemIdx) => itemIdx !== idx))
                      }
                    >
                      ×
                    </button>
                  </Badge>
                ))}
              </div>
            ) : null}
          </div>
        </div>

        <div className="divide-y">
          {treeCategories.map(({ category: cat, depth, childrenCount }) => {
            const blockedParents = editingCatId === cat.id ? getDescendantCategoryIds(categories, cat.id) : null
            return (
              <div
                key={cat.id}
                style={{ paddingLeft: `${24 + depth * 28}px` }}
                className={`pr-6 py-3 space-y-2.5 ${depth > 0 ? "bg-ui-bg-subtle/50" : ""}`}
              >
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex flex-wrap items-center gap-2.5">
                    {editingCatId === cat.id ? (
                      <div className="flex flex-wrap items-center gap-2">
                        <Input
                          size="small"
                          value={editingCatName}
                          onChange={(e) => setEditingCatName(e.target.value)}
                        />
                        <div className="w-56">
                          <Select value={editingCatParentId} onValueChange={setEditingCatParentId}>
                            <Select.Trigger>
                              <Select.Value />
                            </Select.Trigger>
                            <Select.Content>
                              <Select.Item value="__root__">Корневая категория</Select.Item>
                              {treeCategories
                                .filter(({ category: opt }) => !blockedParents?.has(opt.id))
                                .map(({ category: opt, depth: optDepth }) => (
                                  <Select.Item key={opt.id} value={opt.id}>
                                    {`${"— ".repeat(optDepth)}${opt.name}`}
                                  </Select.Item>
                                ))}
                            </Select.Content>
                          </Select>
                        </div>
                        <Button
                          type="button"
                          size="small"
                          variant="primary"
                          disabled={busyCat}
                          onClick={() => handleSaveCategoryEdit(cat.id)}
                        >
                          Сохранить
                        </Button>
                        <Button
                          type="button"
                          size="small"
                          variant="transparent"
                          onClick={() => {
                            setEditingCatId(null)
                            setEditingCatParentId("__root__")
                          }}
                        >
                          Отмена
                        </Button>
                      </div>
                    ) : (
                      <>
                        {depth > 0 ? (
                          <span className="text-ui-fg-muted text-xs font-mono">↳</span>
                        ) : null}
                        <Text size="small" weight="plus">
                          {cat.name}
                        </Text>
                        <Badge color="grey">{cat.handle}</Badge>
                        {childrenCount > 0 ? (
                          <Badge color="blue">Подкатегорий: {childrenCount}</Badge>
                        ) : null}
                        <Badge color={cat.is_active === false ? "red" : "green"}>
                          {cat.is_active === false ? "Скрыта" : "Активна"}
                        </Badge>
                      </>
                    )}
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <Button
                      type="button"
                      size="small"
                      variant="secondary"
                      disabled={busyCat}
                      onClick={() => {
                        if (subcatTargetId === cat.id) {
                          setSubcatTargetId(null)
                        } else {
                          setSubcatTargetId(cat.id)
                          setInlineSubName("")
                          setInlineSubHandle("")
                        }
                      }}
                    >
                      <Plus /> Подкатегория
                    </Button>
                    <Button
                      type="button"
                      size="small"
                      variant="secondary"
                      disabled={busyCat}
                      onClick={() => {
                        setEditingCatId(cat.id)
                        setEditingCatName(cat.name)
                        setEditingCatParentId(cat.parent_category_id || "__root__")
                      }}
                    >
                      Изменить
                    </Button>
                    <Button
                      type="button"
                      size="small"
                      variant="secondary"
                      disabled={busyCat}
                      onClick={() => handleToggleCategoryActive(cat)}
                    >
                      {cat.is_active === false ? "Включить" : "Скрыть"}
                    </Button>
                    <Button
                      type="button"
                      size="small"
                      variant="transparent"
                      disabled={busyCat}
                      onClick={() => handleDeleteCategory(cat)}
                    >
                      <Trash />
                    </Button>
                  </div>
                </div>

                {subcatTargetId === cat.id ? (
                  <div className="flex flex-wrap items-end gap-2 rounded-lg border bg-ui-bg-base p-3">
                    <div className="min-w-[200px] flex-1">
                      <Label className="mb-1 block text-xs">
                        Новая подкатегория для «{cat.name}»
                      </Label>
                      <Input
                        size="small"
                        value={inlineSubName}
                        placeholder="Название подкатегории..."
                        onChange={(e) => setInlineSubName(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === "Enter") {
                            e.preventDefault()
                            void handleCreateSubcategoryForExisting(cat)
                          }
                        }}
                      />
                    </div>
                    <div className="min-w-[160px]">
                      <Label className="mb-1 block text-xs">URL handle (опц.)</Label>
                      <Input
                        size="small"
                        value={inlineSubHandle}
                        placeholder="Автоматически"
                        onChange={(e) => setInlineSubHandle(e.target.value)}
                      />
                    </div>
                    <Button
                      type="button"
                      size="small"
                      variant="primary"
                      disabled={busyCat || !inlineSubName.trim()}
                      isLoading={busyCat}
                      onClick={() => handleCreateSubcategoryForExisting(cat)}
                    >
                      Создать подкатегорию
                    </Button>
                    <Button
                      type="button"
                      size="small"
                      variant="transparent"
                      onClick={() => setSubcatTargetId(null)}
                    >
                      Отмена
                    </Button>
                  </div>
                ) : null}
              </div>
            )
          })}
        </div>
      </Container>

      {/* Global Sidebar Filter Settings */}
      <Container className="divide-y p-0">
        <div className="px-6 py-4">
          <Heading level="h2">Базовые фильтры каталога</Heading>
        </div>
        <div className="px-6 py-4 flex flex-wrap gap-6">
          <Label className="flex items-center gap-2 text-xs">
            <Switch
              checked={filters.showPriceFilter}
              onCheckedChange={(v) => setFilters((p) => ({ ...p, showPriceFilter: v }))}
            />
            <span>Показывать фильтр по цене</span>
          </Label>
          <Label className="flex items-center gap-2 text-xs">
            <Switch
              checked={filters.showManufacturerFilter}
              onCheckedChange={(v) => setFilters((p) => ({ ...p, showManufacturerFilter: v }))}
            />
            <span>Показывать фильтр «Производитель»</span>
          </Label>
          <Label className="flex items-center gap-2 text-xs">
            <Switch
              checked={filters.showInStockFilter}
              onCheckedChange={(v) => setFilters((p) => ({ ...p, showInStockFilter: v }))}
            />
            <span>Показывать «Только в наличии»</span>
          </Label>
        </div>
      </Container>

      {/* Filter Groups Editor */}
      <Container className="divide-y p-0">
        <div className="px-6 py-4 flex flex-wrap items-center justify-between gap-2">
          <div>
            <Heading level="h2">Группы и параметры фильтров</Heading>
            <Text size="small" className="text-ui-fg-subtle">
              Управляйте всеми блоками фильтров в левой панели каталога. Если у группы не выбрана ни одна категория, она отображается для всего каталога.
            </Text>
          </div>
          <Button type="button" size="small" variant="secondary" onClick={addGroup}>
            <Plus /> Добавить группу фильтров
          </Button>
        </div>

        <div className="p-6 space-y-6">
          {filters.groups.map((grp, gIdx) => (
            <div key={grp.id || gIdx} className="border rounded-xl p-4 space-y-4">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="grid grid-cols-1 md:grid-cols-3 gap-3 flex-1">
                  <div>
                    <Label className="mb-1 block text-xs">Название группы в каталоге</Label>
                    <Input
                      value={grp.title}
                      onChange={(e) => updateGroup(gIdx, { title: e.target.value })}
                    />
                  </div>
                  <div>
                    <Label className="mb-1 block text-xs">Логика внутри группы</Label>
                    <select
                      value={grp.matchMode}
                      onChange={(e) => updateGroup(gIdx, { matchMode: e.target.value as FilterGroup["matchMode"] })}
                      className="h-9 w-full rounded-md border border-ui-border-base bg-ui-bg-field px-3 text-sm"
                    >
                      <option value="and">Все выбранные параметры (И)</option>
                      <option value="or">Любой из выбранных (ИЛИ)</option>
                      <option value="mixed">Смешанная (настраивается у опций)</option>
                    </select>
                  </div>
                  <div className="flex items-end pb-1">
                    <Label className="flex items-center gap-2 text-xs">
                      <Checkbox
                        checked={grp.showWhenAll}
                        onCheckedChange={(c) => updateGroup(gIdx, { showWhenAll: Boolean(c) })}
                      />
                      <span>Показывать при «Все товары»</span>
                    </Label>
                  </div>
                </div>
                <div className="flex items-center gap-1">
                  <Button type="button" size="small" variant="transparent" disabled={gIdx === 0} onClick={() => moveGroup(gIdx, -1)}>
                    <ArrowUpMini />
                  </Button>
                  <Button type="button" size="small" variant="transparent" disabled={gIdx === filters.groups.length - 1} onClick={() => moveGroup(gIdx, 1)}>
                    <ArrowDownMini />
                  </Button>
                  <Button
                    type="button"
                    size="small"
                    variant="transparent"
                    onClick={() => setFilters((p) => ({ ...p, groups: p.groups.filter((_, i) => i !== gIdx) }))}
                  >
                    <Trash />
                  </Button>
                </div>
              </div>

              <div className="space-y-1.5">
                <Label className="text-xs font-semibold block">
                  Привязка к категориям ({grp.categoryHandles.length === 0 ? "для всех категорий" : `выбрано: ${grp.categoryHandles.length}`})
                </Label>
                <div className="flex flex-wrap gap-2">
                  {treeCategories.map(({ category: cat, depth }) => (
                    <Label key={cat.id} className="flex items-center gap-1.5 text-xs border rounded px-2.5 py-1 cursor-pointer">
                      <Checkbox
                        checked={grp.categoryHandles.includes(cat.handle)}
                        onCheckedChange={() => toggleGroupCategory(gIdx, cat.handle)}
                      />
                      <span>{depth > 0 ? `↳ ${cat.name}` : cat.name}</span>
                    </Label>
                  ))}
                </div>
              </div>

              <div className="space-y-2 pt-2 border-t">
                <div className="flex items-center justify-between">
                  <Text size="xsmall" weight="plus">Параметры фильтрации</Text>
                  <Button type="button" size="small" variant="secondary" onClick={() => addOption(gIdx)}>
                    <Plus /> Добавить параметр
                  </Button>
                </div>
                {grp.options.map((opt, oIdx) => (
                  <div key={opt.id || oIdx} className="grid grid-cols-1 md:grid-cols-12 gap-2 items-center">
                    <div className={grp.matchMode === "mixed" ? "md:col-span-3" : "md:col-span-4"}>
                      <Input
                        size="small"
                        placeholder="Название в сайдбаре"
                        value={opt.label}
                        onChange={(e) => updateOption(gIdx, oIdx, { label: e.target.value })}
                      />
                    </div>
                    <div className="md:col-span-3">
                      <Input
                        size="small"
                        placeholder="Краткая метка (в чипсах)"
                        value={opt.shortLabel || ""}
                        onChange={(e) => updateOption(gIdx, oIdx, { shortLabel: e.target.value })}
                      />
                    </div>
                    <div className={grp.matchMode === "mixed" ? "md:col-span-2" : "md:col-span-3"}>
                      <Input
                        size="small"
                        placeholder="Системный ключ (id)"
                        value={opt.id}
                        onChange={(e) => updateOption(gIdx, oIdx, { id: e.target.value })}
                      />
                    </div>
                    {grp.matchMode === "mixed" ? (
                      <div className="md:col-span-2">
                        <select
                          value={opt.combine || "and"}
                          onChange={(e) => updateOption(gIdx, oIdx, { combine: e.target.value as "and" | "or" })}
                          className="h-8 w-full rounded-md border border-ui-border-base bg-ui-bg-field px-2 text-xs"
                        >
                          <option value="or">ИЛИ (группа типов)</option>
                          <option value="and">И (обязательный)</option>
                        </select>
                      </div>
                    ) : null}
                    <div className="md:col-span-2 flex items-center justify-end gap-1">
                      <Button type="button" size="small" variant="transparent" disabled={oIdx === 0} onClick={() => moveOption(gIdx, oIdx, -1)}>
                        <ArrowUpMini />
                      </Button>
                      <Button type="button" size="small" variant="transparent" disabled={oIdx === grp.options.length - 1} onClick={() => moveOption(gIdx, oIdx, 1)}>
                        <ArrowDownMini />
                      </Button>
                      <Button
                        type="button"
                        size="small"
                        variant="transparent"
                        onClick={() => updateGroup(gIdx, { options: grp.options.filter((_, i) => i !== oIdx) })}
                      >
                        <Trash />
                      </Button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          ))}

          <div className="flex justify-end">
            <Button type="button" variant="primary" disabled={savingFilters || loading} isLoading={savingFilters} onClick={saveFilters}>
              Сохранить все настройки фильтров
            </Button>
          </div>
        </div>
      </Container>
    </div>
  )
}

export const config = defineRouteConfig({
  label: "Категории и фильтры",
  icon: Adjustments,
})

export default CatalogFiltersPage
