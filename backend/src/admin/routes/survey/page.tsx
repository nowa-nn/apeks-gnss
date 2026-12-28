import { defineRouteConfig } from "@medusajs/admin-sdk"
import { ArrowDownTray, CheckCircleSolid, Trash } from "@medusajs/icons"
import { Alert, Badge, Button, Container, Heading, Input, Text } from "@medusajs/ui"
import { useCallback, useEffect, useMemo, useState } from "react"

type SurveyAnswer = {
  id: string
  question: string
  answer: string
  note?: string
}

type SurveySubmission = {
  id: string
  participant_number: number
  created_at: string
  telegram: string
  page_url: string
  answers: SurveyAnswer[]
}

type SurveyAdminState = {
  enabled: boolean
  env_enabled: boolean
  effective_enabled: boolean
  counter: number
  reset_at: string
  total_submissions: number
  submissions: SurveySubmission[]
}

function formatMskDate(iso: string): string {
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return iso
  return d.toLocaleString("ru-RU", {
    timeZone: "Europe/Moscow",
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  })
}

function csvCell(val: string): string {
  const s = String(val ?? "").replace(/"/g, '""')
  return `"${s}"`
}

const PromoSurveyPage = () => {
  const [state, setState] = useState<SurveyAdminState | null>(null)
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState("")
  const [notice, setNotice] = useState("")
  const [search, setSearch] = useState("")

  const loadState = useCallback(async () => {
    setLoading(true)
    setError("")
    try {
      const res = await fetch("/admin/survey", { credentials: "include" })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(data.message || "Не удалось загрузить данные анкеты")
      setState(data as SurveyAdminState)
    } catch (err: any) {
      setError(err?.message || "Ошибка загрузки")
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    loadState()
  }, [loadState])

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase()
    const items = state?.submissions || []
    if (!q) return items
    return items.filter((item) => {
      if (String(item.participant_number).includes(q)) return true
      if (item.telegram.toLowerCase().includes(q)) return true
      return item.answers.some(
        (a) =>
          a.answer.toLowerCase().includes(q) ||
          (a.note || "").toLowerCase().includes(q)
      )
    })
  }, [state, search])

  const handleToggle = async () => {
    if (!state) return
    setBusy(true)
    setError("")
    setNotice("")
    try {
      const res = await fetch("/admin/survey", {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "toggle", enabled: !state.enabled }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(data.message || "Не удалось изменить статус")
      setState(data.state)
      setNotice(
        data.state.enabled
          ? "Приём акционных анкет включён."
          : "Приём акционных анкет отключён (эндпоинт возвращает 410)."
      )
    } catch (err: any) {
      setError(err?.message || "Ошибка сохранения")
    } finally {
      setBusy(false)
    }
  }

  const handleReset = async () => {
    if (!window.confirm("Сбросить счётчик участников в 0 и очистить сохранённые ответы?")) {
      return
    }
    setBusy(true)
    setError("")
    setNotice("")
    try {
      const res = await fetch("/admin/survey", {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "reset", clear_submissions: true }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(data.message || "Не удалось сбросить счётчик")
      setState(data.state)
      setNotice("Счётчик участников сброшен в 0.")
    } catch (err: any) {
      setError(err?.message || "Ошибка сброса")
    } finally {
      setBusy(false)
    }
  }

  const handleDelete = async (id: string) => {
    setBusy(true)
    setError("")
    try {
      const res = await fetch("/admin/survey", {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "delete", id }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(data.message || "Не удалось удалить запись")
      setState(data.state)
    } catch (err: any) {
      setError(err?.message || "Ошибка удаления")
    } finally {
      setBusy(false)
    }
  }

  const handleExportCsv = () => {
    const rows = state?.submissions || []
    if (!rows.length) return
    const questionTitles = Array.from(
      new Set(rows.flatMap((r) => r.answers.map((a) => a.question)))
    )
    const header = ["№ участника", "Дата (МСК)", "Telegram", ...questionTitles].map(csvCell)
    const lines = [header.join(";")]
    for (const r of rows) {
      const ansMap = new Map(
        r.answers.map((a) => [a.question, a.note ? `${a.answer} (${a.note})` : a.answer])
      )
      lines.push(
        [
          String(r.participant_number),
          formatMskDate(r.created_at),
          r.telegram,
          ...questionTitles.map((qt) => ansMap.get(qt) || ""),
        ]
          .map(csvCell)
          .join(";")
      )
    }
    const blob = new Blob(["\uFEFF" + lines.join("\n")], {
      type: "text/csv;charset=utf-8;",
    })
    const url = URL.createObjectURL(blob)
    const a = document.createElement("a")
    a.href = url
    a.download = `apeks-survey-${new Date().toISOString().slice(0, 10)}.csv`
    a.click()
    URL.revokeObjectURL(url)
  }

  return (
    <Container className="divide-y p-0">
      <div className="flex flex-wrap items-center justify-between gap-4 px-6 py-5">
        <div>
          <Heading level="h1">Акционная анкета (/survey)</Heading>
          <Text size="small" className="text-ui-fg-subtle mt-1">
            Изолированный раздел промо-анкеты. Счётчик участников хранится на сервере и присваивается последовательно.
          </Text>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Badge color={state?.effective_enabled ? "green" : "red"}>
            {state?.effective_enabled ? "Приём открыт" : "Отключено"}
          </Badge>
          <Badge color="blue">
            Текущий счётчик: {state?.counter ?? 0}
          </Badge>
          <Button variant="secondary" size="small" onClick={loadState} disabled={loading || busy}>
            Обновить
          </Button>
          <Button
            variant="secondary"
            size="small"
            onClick={handleExportCsv}
            disabled={!state?.submissions?.length}
          >
            <ArrowDownTray />
            Экспорт CSV
          </Button>
          <Button
            variant={state?.enabled ? "secondary" : "primary"}
            size="small"
            onClick={handleToggle}
            disabled={busy || !state}
          >
            {state?.enabled ? "Отключить форму" : "Включить форму"}
          </Button>
          <Button
            variant="danger"
            size="small"
            onClick={handleReset}
            disabled={busy || !state}
          >
            Сбросить в 0
          </Button>
        </div>
      </div>

      {error && (
        <div className="px-6 py-3">
          <Alert variant="error">{error}</Alert>
        </div>
      )}
      {notice && (
        <div className="px-6 py-3">
          <Alert variant="success">{notice}</Alert>
        </div>
      )}

      <div className="px-6 py-4 flex flex-wrap items-center justify-between gap-3">
        <Input
          placeholder="Поиск по №, @telegram или ответу..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          className="max-w-sm"
        />
        <Text size="small" className="text-ui-fg-subtle">
          Последний сброс: {state?.reset_at ? formatMskDate(state.reset_at) : "—"} · Всего анкет: {state?.total_submissions ?? 0}
        </Text>
      </div>

      <div className="p-6 space-y-4">
        {loading ? (
          <Text size="small" className="text-ui-fg-subtle">Загрузка анкет...</Text>
        ) : filtered.length === 0 ? (
          <Text size="small" className="text-ui-fg-subtle">Заполненных анкет пока нет.</Text>
        ) : (
          filtered.map((item) => (
            <div
              key={item.id}
              className="rounded-lg border border-ui-border-base bg-ui-bg-base p-4 space-y-3"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2">
                  <Badge color="blue">Участник № {item.participant_number}</Badge>
                  <Text size="base" weight="plus">{item.telegram}</Text>
                  <Text size="small" className="text-ui-fg-subtle">
                    {formatMskDate(item.created_at)}
                  </Text>
                </div>
                <Button
                  variant="transparent"
                  size="small"
                  onClick={() => handleDelete(item.id)}
                  disabled={busy}
                >
                  <Trash />
                </Button>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                {item.answers.map((ans) => (
                  <div
                    key={ans.id}
                    className="rounded border border-ui-border-base bg-ui-bg-subtle px-3 py-2 text-xs"
                  >
                    <div className="text-ui-fg-subtle font-medium">{ans.question}</div>
                    <div className="text-ui-fg-base mt-0.5">
                      {ans.answer}
                      {ans.note ? ` (${ans.note})` : ""}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          ))
        )}
      </div>
    </Container>
  )
}

export const config = defineRouteConfig({
  label: "Анкета (акция)",
  icon: CheckCircleSolid,
})

export default PromoSurveyPage
