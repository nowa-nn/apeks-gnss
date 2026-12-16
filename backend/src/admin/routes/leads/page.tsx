import { defineRouteConfig } from "@medusajs/admin-sdk"
import { InboxSolid, Trash } from "@medusajs/icons"
import {
  Alert,
  Badge,
  Button,
  Container,
  Heading,
  Input,
  Label,
  Select,
  Text,
  Textarea,
} from "@medusajs/ui"
import { useCallback, useEffect, useMemo, useState } from "react"

type LeadStatus = "new" | "in_progress" | "done"

type SiteLead = {
  id: string
  display_number: number
  created_at: string
  event_type: string
  event_title: string
  form_source: string
  topic: string
  page_url: string
  fields: Array<{ label: string; value: string }>
  status: LeadStatus
  note: string
  delivery: {
    mode: "test" | "prod"
    email_ok: number
    email_total: number
    telegram_ok: number
    telegram_queued: number
    telegram_total: number
    telegram_status: "sent" | "queued" | "partial" | "failed" | "skipped"
    errors?: string[]
  }
}

type NotificationsStatus = {
  mode: "test" | "prod"
  active_emails: string[]
  active_telegram_usernames: string[]
  registered_telegram_chats: Array<{
    username: string
    chat_id: number
    first_name: string
    updated_at: string
  }>
  pull_relay?: {
    online: boolean
    last_poll_at: string | null
    last_ack_at: string | null
    last_error: string | null
    outbox: { pending: number; sent: number; failed: number }
  }
}

const STATUS_LABELS: Record<LeadStatus, string> = {
  new: "Новая",
  in_progress: "В работе",
  done: "Обработана",
}

const STATUS_COLORS: Record<LeadStatus, "blue" | "orange" | "green"> = {
  new: "blue",
  in_progress: "orange",
  done: "green",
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

function tgBadgeProps(lead: SiteLead): { color: "green" | "orange" | "red" | "grey"; text: string } {
  const d = lead.delivery
  if (!d) return { color: "grey", text: "Telegram: —" }
  if (d.telegram_status === "sent") {
    return { color: "green", text: `Telegram: ${d.telegram_ok}/${d.telegram_total}` }
  }
  if (d.telegram_status === "queued") {
    return {
      color: "orange",
      text: `Telegram: в очереди (${d.telegram_ok}/${d.telegram_total})`,
    }
  }
  if (d.telegram_status === "partial") {
    return { color: "orange", text: `Telegram: частично ${d.telegram_ok}/${d.telegram_total}` }
  }
  if (d.telegram_status === "failed") {
    return { color: "red", text: "Telegram: ошибка" }
  }
  return { color: "grey", text: "Telegram: пропущено" }
}

const SiteLeadsPage = () => {
  const [leads, setLeads] = useState<SiteLead[]>([])
  const [statusInfo, setStatusInfo] = useState<NotificationsStatus | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState("")
  const [notice, setNotice] = useState("")
  const [filterStatus, setFilterStatus] = useState<"all" | LeadStatus>("all")
  const [search, setSearch] = useState("")
  const [savingId, setSavingId] = useState<string | null>(null)
  const [testingBot, setTestingBot] = useState(false)
  const [noteDrafts, setNoteDrafts] = useState<Record<string, string>>({})

  const loadLeads = useCallback(async () => {
    setLoading(true)
    setError("")
    try {
      const res = await fetch("/admin/apeks-leads", { credentials: "include" })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) {
        throw new Error(data.message || `Ошибка загрузки заявок (${res.status})`)
      }
      const list = Array.isArray(data.leads) ? (data.leads as SiteLead[]) : []
      setLeads(list)
      setStatusInfo(data.status || null)
      const drafts: Record<string, string> = {}
      for (const item of list) {
        drafts[item.id] = item.note || ""
      }
      setNoteDrafts(drafts)
    } catch (err) {
      setError(err instanceof Error ? err.message : "Не удалось загрузить заявки")
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    void loadLeads()
  }, [loadLeads])

  const filteredLeads = useMemo(() => {
    const q = search.trim().toLowerCase()
    return leads.filter((lead) => {
      if (filterStatus !== "all" && lead.status !== filterStatus) return false
      if (!q) return true
      const haystack = [
        `#${lead.display_number}`,
        lead.event_title,
        lead.form_source,
        lead.topic,
        ...lead.fields.map((f) => `${f.label} ${f.value}`),
        lead.note,
      ]
        .join(" ")
        .toLowerCase()
      return haystack.includes(q)
    })
  }, [leads, filterStatus, search])

  const counts = useMemo(() => {
    return {
      all: leads.length,
      new: leads.filter((l) => l.status === "new").length,
      in_progress: leads.filter((l) => l.status === "in_progress").length,
      done: leads.filter((l) => l.status === "done").length,
    }
  }, [leads])

  const patchLead = async (id: string, patch: { status?: LeadStatus; note?: string }) => {
    setSavingId(id)
    setError("")
    setNotice("")
    try {
      const res = await fetch(`/admin/apeks-leads/${encodeURIComponent(id)}`, {
        method: "PATCH",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(patch),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) {
        throw new Error(data.message || `Ошибка обновления (${res.status})`)
      }
      if (data.lead) {
        setLeads((prev) => prev.map((item) => (item.id === id ? data.lead : item)))
        setNotice(`Заявка #${data.lead.display_number} обновлена.`)
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Не удалось обновить заявку")
    } finally {
      setSavingId(null)
    }
  }

  const removeLead = async (lead: SiteLead) => {
    setSavingId(lead.id)
    setError("")
    setNotice("")
    try {
      const res = await fetch(`/admin/apeks-leads/${encodeURIComponent(lead.id)}`, {
        method: "DELETE",
        credentials: "include",
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) {
        throw new Error(data.message || `Ошибка удаления (${res.status})`)
      }
      setLeads((prev) => prev.filter((item) => item.id !== lead.id))
      setNotice(`Заявка #${lead.display_number} удалена.`)
    } catch (err) {
      setError(err instanceof Error ? err.message : "Не удалось удалить заявку")
    } finally {
      setSavingId(null)
    }
  }

  const testBotPing = async () => {
    setTestingBot(true)
    setError("")
    setNotice("")
    try {
      const res = await fetch("/admin/notifications/status", {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ username: "o_r_p_h" }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) {
        throw new Error(data.message || `Ошибка проверки бота (${res.status})`)
      }
      setNotice("Тестовое сообщение отправлено в очередь/бот для @o_r_p_h.")
      await loadLeads()
    } catch (err) {
      setError(err instanceof Error ? err.message : "Не удалось отправить тестовый пинг")
    } finally {
      setTestingBot(false)
    }
  }

  const pullRelay = statusInfo?.pull_relay

  return (
    <div className="flex flex-col gap-y-4">
      <Container className="p-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-1">
            <Heading level="h1">Заявки с сайта (формы обратной связи)</Heading>
            <Text size="small" className="text-ui-fg-subtle">
              Все обращения из форм «Заказать звонок», контактов на главной, услуг и партнёрства.
              Заказы через корзину находятся в разделе «Заказы».
            </Text>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Button
              type="button"
              variant="secondary"
              disabled={testingBot}
              isLoading={testingBot}
              onClick={testBotPing}
            >
              Тест Telegram (@O_R_P_H)
            </Button>
            <Button type="button" variant="primary" disabled={loading} onClick={loadLeads}>
              Обновить
            </Button>
          </div>
        </div>

        {statusInfo ? (
          <div className="mt-4 pt-4 border-t grid grid-cols-1 md:grid-cols-3 gap-3 text-xs">
            <div className="p-3 rounded-lg border bg-ui-bg-subtle space-y-1">
              <div className="font-medium text-ui-fg-base flex items-center justify-between gap-2">
                <span>Релей Telegram-бота</span>
                <Badge color={pullRelay?.online ? "green" : "orange"}>
                  {pullRelay?.online ? "Онлайн" : "Офлайн / Fallback"}
                </Badge>
              </div>
              <div className="text-ui-fg-subtle">
                Последний опрос:{" "}
                {pullRelay?.last_poll_at ? formatMskDate(pullRelay.last_poll_at) : "ещё не было"}
              </div>
              <div className="text-ui-fg-subtle">
                Очередь: {pullRelay?.outbox?.pending ?? 0} ожидают ·{" "}
                {pullRelay?.outbox?.sent ?? 0} отправлено · {pullRelay?.outbox?.failed ?? 0} ошибок
              </div>
            </div>

            <div className="p-3 rounded-lg border bg-ui-bg-subtle space-y-1">
              <div className="font-medium text-ui-fg-base flex items-center justify-between gap-2">
                <span>Получатели Telegram</span>
                <Badge color="blue">{statusInfo.mode === "prod" ? "Боевой" : "Тест"}</Badge>
              </div>
              <div className="text-ui-fg-subtle break-words">
                {statusInfo.active_telegram_usernames.map((u) => `@${u}`).join(", ")}
              </div>
              <div className="text-ui-fg-subtle">
                Подключено чатов: {statusInfo.registered_telegram_chats.length}
              </div>
            </div>

            <div className="p-3 rounded-lg border bg-ui-bg-subtle space-y-1">
              <div className="font-medium text-ui-fg-base">Получатели Email</div>
              <div className="text-ui-fg-subtle break-words">
                {statusInfo.active_emails.join(", ")}
              </div>
            </div>
          </div>
        ) : null}

        {error ? (
          <Alert variant="error" className="mt-4">
            {error}
          </Alert>
        ) : null}
        {notice ? (
          <Alert variant="success" className="mt-4">
            {notice}
          </Alert>
        ) : null}
      </Container>

      <Container className="p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap gap-2">
            {(
              [
                ["all", `Все (${counts.all})`],
                ["new", `Новые (${counts.new})`],
                ["in_progress", `В работе (${counts.in_progress})`],
                ["done", `Обработаны (${counts.done})`],
              ] as const
            ).map(([key, label]) => (
              <Button
                key={key}
                type="button"
                size="small"
                variant={filterStatus === key ? "primary" : "secondary"}
                onClick={() => setFilterStatus(key)}
              >
                {label}
              </Button>
            ))}
          </div>
          <div className="w-full sm:w-72">
            <Input
              placeholder="Поиск по имени, телефону, теме..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
        </div>

        {loading ? (
          <Text size="small" className="text-ui-fg-subtle py-6">
            Загрузка заявок...
          </Text>
        ) : filteredLeads.length === 0 ? (
          <div className="py-10 text-center space-y-1">
            <Text className="font-medium">Заявок пока нет</Text>
            <Text size="small" className="text-ui-fg-subtle">
              Новые обращения из форм на сайте автоматически сохранятся здесь вместе с историей
              доставки в Email и Telegram.
            </Text>
          </div>
        ) : (
          <div className="space-y-3">
            {filteredLeads.map((lead) => {
              const tgBadge = tgBadgeProps(lead)
              const emailBadgeOk = lead.delivery?.email_ok > 0
              return (
                <div
                  key={lead.id}
                  className="p-4 rounded-xl border bg-ui-bg-base space-y-3"
                >
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <Badge color={STATUS_COLORS[lead.status]}>
                          #{lead.display_number} · {STATUS_LABELS[lead.status]}
                        </Badge>
                        <Badge color={emailBadgeOk ? "green" : "red"}>
                          Почта: {lead.delivery?.email_ok ?? 0}/{lead.delivery?.email_total ?? 0}
                        </Badge>
                        <Badge color={tgBadge.color}>{tgBadge.text}</Badge>
                        <Text size="small" className="text-ui-fg-subtle">
                          {formatMskDate(lead.created_at)} (МСК)
                        </Text>
                      </div>
                      <Heading level="h2">{lead.event_title}</Heading>
                      <Text size="small" className="text-ui-fg-subtle">
                        {lead.form_source}
                        {lead.topic ? ` · Тема: ${lead.topic}` : ""}
                      </Text>
                    </div>

                    <div className="flex items-center gap-2">
                      <div className="w-44">
                        <Select
                          value={lead.status}
                          onValueChange={(value) =>
                            void patchLead(lead.id, { status: value as LeadStatus })
                          }
                          disabled={savingId === lead.id}
                        >
                          <Select.Trigger>
                            <Select.Value />
                          </Select.Trigger>
                          <Select.Content>
                            <Select.Item value="new">Новая</Select.Item>
                            <Select.Item value="in_progress">В работе</Select.Item>
                            <Select.Item value="done">Обработана</Select.Item>
                          </Select.Content>
                        </Select>
                      </div>
                      <Button
                        type="button"
                        size="small"
                        variant="secondary"
                        disabled={savingId === lead.id}
                        onClick={() => void removeLead(lead)}
                        title="Удалить заявку"
                      >
                        <Trash />
                      </Button>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-2 text-xs bg-ui-bg-subtle p-3 rounded-lg border">
                    {lead.fields.map((field, idx) => (
                      <div key={idx} className="space-y-0.5">
                        <div className="text-ui-fg-subtle font-medium">{field.label}</div>
                        <div className="text-ui-fg-base whitespace-pre-wrap break-words">
                          {field.value}
                        </div>
                      </div>
                    ))}
                  </div>

                  {lead.delivery?.errors?.length ? (
                    <div className="text-xs text-ui-fg-error space-y-0.5">
                      {lead.delivery.errors.map((errText, idx) => (
                        <div key={idx}>{errText}</div>
                      ))}
                    </div>
                  ) : null}

                  <div className="flex flex-col sm:flex-row gap-2 items-stretch sm:items-end">
                    <div className="flex-1 space-y-1">
                      <Label className="text-xs">Комментарий менеджера</Label>
                      <Textarea
                        rows={1}
                        value={noteDrafts[lead.id] ?? ""}
                        onChange={(e) =>
                          setNoteDrafts((prev) => ({ ...prev, [lead.id]: e.target.value }))
                        }
                        placeholder="Результат звонка или заметка по заявке..."
                      />
                    </div>
                    <Button
                      type="button"
                      size="small"
                      variant="secondary"
                      disabled={savingId === lead.id}
                      onClick={() =>
                        void patchLead(lead.id, { note: noteDrafts[lead.id] ?? "" })
                      }
                    >
                      Сохранить заметку
                    </Button>
                  </div>
                </div>
              )
            })}
          </div>
        )}
      </Container>
    </div>
  )
}

export const config = defineRouteConfig({
  label: "Заявки с сайта",
  icon: InboxSolid,
})

export default SiteLeadsPage
