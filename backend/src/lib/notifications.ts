import crypto from "crypto"
import fs from "fs"
import path from "path"
import nodemailer from "nodemailer"
import { applyLeadTelegramAck } from "./leads-storage"

export const PROD_EMAIL_ALLOWLIST = [
  "apeksgnss@mail.ru",
  "e_goltsew@mail.ru",
  "hex2152@gmail.com",
] as const
export const TEST_EMAIL_ALLOWLIST = ["hex2152@gmail.com"] as const

export const PROD_TELEGRAM_ALLOWLIST = [
  "apekshop",
  "alexsanderstar",
  "essentukikad",
  "tsukawa_work",
] as const
export const TEST_TELEGRAM_ALLOWLIST = ["tsukawa_work"] as const
export const TELEGRAM_ROLE_LABELS: Record<string, string> = {
  tsukawa_work: "lead-engineer",
}
export const EMAIL_ROLE_LABELS: Record<string, string> = {
  "hex2152@gmail.com": "lead-engineer",
}

export type NotifyMode = "test" | "prod"

export interface NotificationField {
  label: string
  value: string
}

export interface LeadNotificationInput {
  leadId?: string
  eventType: string
  eventTitle: string
  formSource?: string
  topic?: string
  pageUrl?: string
  fields: NotificationField[]
}

export interface OrderNotificationItem {
  title: string
  variantTitle?: string
  sku?: string
  quantity: number
  unitPrice: number
  total: number
}

export interface OrderNotificationInput {
  orderId: string
  displayId?: number | string | null
  createdAt?: string | Date
  checkoutMode: "simplified" | "full"
  customerName: string
  phone: string
  email?: string
  deliveryMethod: string
  deliveryAddress: string
  paymentMethod: string
  comment?: string
  total: number
  currencyCode?: string
  items: OrderNotificationItem[]
  extraFields?: NotificationField[]
}

export interface TelegramChatRecord {
  chat_id: number
  username: string
  first_name?: string
  last_name?: string
  updated_at: string
}

export function getNotifyMode(): NotifyMode {
  return String(process.env.NOTIFY_MODE || "prod").trim().toLowerCase() === "test"
    ? "test"
    : "prod"
}

export function normalizeTelegramUsername(username?: string | null): string {
  return String(username || "").trim().replace(/^@+/, "").toLowerCase()
}

export function isTelegramUsernameAllowedForRegistration(username?: string | null): boolean {
  const clean = normalizeTelegramUsername(username)
  if (!clean) return false
  return (
    (PROD_TELEGRAM_ALLOWLIST as readonly string[]).includes(clean) ||
    (TEST_TELEGRAM_ALLOWLIST as readonly string[]).includes(clean)
  )
}

export function getActiveEmailRecipients(): string[] {
  const mode = getNotifyMode()
  const allowlist: readonly string[] =
    mode === "test" ? TEST_EMAIL_ALLOWLIST : PROD_EMAIL_ALLOWLIST
  return [...allowlist]
}

export function getActiveTelegramUsernames(): string[] {
  const mode = getNotifyMode()
  const allowlist: readonly string[] =
    mode === "test" ? TEST_TELEGRAM_ALLOWLIST : PROD_TELEGRAM_ALLOWLIST
  return [...allowlist]
}

function getTelegramChatsFile(): string {
  return process.env.TELEGRAM_CHATS_FILE || "/var/lib/apeks/telegram-chats.json"
}

function getNotificationHistoryFile(): string {
  return process.env.NOTIFICATION_HISTORY_FILE || "/var/lib/apeks/notification-history.json"
}

function getTelegramOutboxFile(): string {
  return process.env.TELEGRAM_OUTBOX_FILE || "/var/lib/apeks/telegram-outbox.json"
}

function getTelegramRelayStateFile(): string {
  return process.env.TELEGRAM_RELAY_STATE_FILE || "/var/lib/apeks/telegram-relay-state.json"
}

function readJsonFileSafe<T>(filePath: string, fallback: T): T {
  try {
    if (!fs.existsSync(filePath)) return fallback
    return JSON.parse(fs.readFileSync(filePath, "utf8")) as T
  } catch {
    return fallback
  }
}

function writeJsonFileAtomic(filePath: string, data: unknown): void {
  fs.mkdirSync(path.dirname(filePath), { recursive: true })
  const tmpPath = `${filePath}.${process.pid}.${Date.now()}.tmp`
  fs.writeFileSync(tmpPath, JSON.stringify(data, null, 2), "utf8")
  fs.renameSync(tmpPath, filePath)
}

/** Extracts root cause details (e.g. TLS or socket error codes) from fetch/SMTP errors. */
function formatErrorMessage(err: unknown): string {
  if (!(err instanceof Error)) return String(err)
  const anyErr = err as Error & { code?: unknown; cause?: unknown }
  const parts: string[] = [err.message]
  if (anyErr.code) parts.push(`code=${String(anyErr.code)}`)
  if (anyErr.cause && typeof anyErr.cause === "object") {
    const c = anyErr.cause as { code?: unknown; message?: unknown }
    const causeParts = [c.code ? `cause_code=${String(c.code)}` : "", c.message ? String(c.message) : ""].filter(
      Boolean
    )
    if (causeParts.length) parts.push(`(${causeParts.join(": ")})`)
  }
  return parts.join(" ")
}

export interface NotificationDeliveryEntry {
  id?: string
  timestamp: string
  kind: "lead" | "order"
  title: string
  mode: NotifyMode
  email: Array<{ to: string; ok: boolean; error?: string }>
  telegram: Array<{
    username: string
    ok: boolean
    queued?: boolean
    chat_id?: number
    error?: string
  }>
}

export interface TelegramOutboxJob {
  id: string
  history_id?: string
  lead_id?: string
  username: string
  chat_id: number
  text_html: string
  status: "pending" | "sent" | "failed"
  attempts: number
  created_at: string
  next_attempt_at: string
  leased_until?: string
  sent_at?: string
  last_error?: string
}

interface TelegramRelayState {
  last_poll_at?: string
  last_ack_at?: string
  last_error?: string
}

const MAX_OUTBOX_JOBS = 200
const MAX_OUTBOX_ATTEMPTS = 20
const OUTBOX_LEASE_MS = 30_000
const PULL_RELAY_ONLINE_WINDOW_MS = 45_000

/** Verifies X-Relay-Secret using constant-time SHA-256 digest comparison. */
export function verifyTelegramRelaySecret(headerValue: unknown): boolean {
  const expected = String(process.env.TELEGRAM_RELAY_SECRET || "").trim()
  const rawProvided = Array.isArray(headerValue) ? headerValue[0] : headerValue
  const provided = String(rawProvided || "").trim()
  if (!expected || !provided) return false
  const digestExpected = crypto.createHash("sha256").update(expected).digest()
  const digestProvided = crypto.createHash("sha256").update(provided).digest()
  return crypto.timingSafeEqual(digestExpected, digestProvided)
}

function loadRelayState(): TelegramRelayState {
  const raw = readJsonFileSafe<unknown>(getTelegramRelayStateFile(), {})
  return raw && typeof raw === "object" && !Array.isArray(raw) ? (raw as TelegramRelayState) : {}
}

function saveRelayState(patch: Partial<TelegramRelayState>): void {
  try {
    const next = { ...loadRelayState(), ...patch }
    writeJsonFileAtomic(getTelegramRelayStateFile(), next)
  } catch {
    // State logging must never block outbox processing.
  }
}

function isPullRelayOnline(state = loadRelayState()): boolean {
  if (!state.last_poll_at) return false
  const ts = Date.parse(state.last_poll_at)
  return Number.isFinite(ts) && Date.now() - ts <= PULL_RELAY_ONLINE_WINDOW_MS
}

function loadTelegramOutbox(): TelegramOutboxJob[] {
  const parsed = readJsonFileSafe<unknown>(getTelegramOutboxFile(), [])
  return Array.isArray(parsed) ? (parsed as TelegramOutboxJob[]) : []
}

function saveTelegramOutbox(jobs: TelegramOutboxJob[]): void {
  const cutoff = Date.now() - 48 * 3600 * 1000
  const pruned = jobs
    .filter((job) => {
      if (job.status === "pending") return true
      const ts = Date.parse(job.sent_at || job.created_at || "")
      return !Number.isFinite(ts) || ts >= cutoff
    })
    .slice(-MAX_OUTBOX_JOBS)
  writeJsonFileAtomic(getTelegramOutboxFile(), pruned)
}

function enqueueTelegramOutboxJobs(
  items: Array<{
    historyId?: string
    leadId?: string
    username: string
    chatId: number
    textHtml: string
  }>
): TelegramOutboxJob[] {
  if (!items.length) return []
  const nowIso = new Date().toISOString()
  const created: TelegramOutboxJob[] = items.map((item) => ({
    id: `tg_${Date.now()}_${crypto.randomBytes(5).toString("hex")}`,
    ...(item.historyId ? { history_id: item.historyId } : {}),
    ...(item.leadId ? { lead_id: item.leadId } : {}),
    username: item.username,
    chat_id: item.chatId,
    text_html: item.textHtml,
    status: "pending",
    attempts: 0,
    created_at: nowIso,
    next_attempt_at: nowIso,
  }))
  const current = loadTelegramOutbox()
  saveTelegramOutbox([...current, ...created])
  return created
}

function loadNotificationHistory(): NotificationDeliveryEntry[] {
  const parsed = readJsonFileSafe<unknown>(getNotificationHistoryFile(), [])
  return Array.isArray(parsed) ? (parsed as NotificationDeliveryEntry[]) : []
}

function appendNotificationHistory(entry: NotificationDeliveryEntry): void {
  try {
    const current = loadNotificationHistory()
    const next = [entry, ...current].slice(0, 30)
    writeJsonFileAtomic(getNotificationHistoryFile(), next)
  } catch {
    // History persistence is best-effort and must not block notification delivery.
  }
}

function updateNotificationHistoryFromAck(
  historyId: string,
  username: string,
  ok: boolean,
  error?: string
): void {
  try {
    const current = loadNotificationHistory()
    const idx = current.findIndex((entry) => entry.id === historyId)
    if (idx === -1) return
    const entry = current[idx]
    const nextTg = entry.telegram.map((recipient) => {
      if (recipient.username !== username) return recipient
      return ok
        ? { username: recipient.username, ok: true, chat_id: recipient.chat_id }
        : {
            username: recipient.username,
            ok: false,
            queued: recipient.queued,
            chat_id: recipient.chat_id,
            ...(error ? { error } : {}),
          }
    })
    current[idx] = { ...entry, telegram: nextTg }
    writeJsonFileAtomic(getNotificationHistoryFile(), current)
  } catch {
    // History updates are best-effort.
  }
}

/** Leases due Telegram outbox jobs to an authenticated external pull relay. */
export function pullTelegramOutboxJobs(limit = 10): Array<{
  id: string
  username: string
  chat_id: number
  text_html: string
}> {
  const now = Date.now()
  saveRelayState({ last_poll_at: new Date(now).toISOString() })
  const jobs = loadTelegramOutbox()
  const leaseUntilIso = new Date(now + OUTBOX_LEASE_MS).toISOString()
  const pulled: Array<{ id: string; username: string; chat_id: number; text_html: string }> = []
  let dirty = false

  const nextJobs = jobs.map((job) => {
    if (pulled.length >= limit || job.status !== "pending") return job
    const nextDue = Date.parse(job.next_attempt_at || "")
    if (Number.isFinite(nextDue) && nextDue > now) return job
    const leasedUntil = job.leased_until ? Date.parse(job.leased_until) : 0
    if (Number.isFinite(leasedUntil) && leasedUntil > now) return job
    dirty = true
    pulled.push({
      id: job.id,
      username: job.username,
      chat_id: job.chat_id,
      text_html: job.text_html,
    })
    return { ...job, leased_until: leaseUntilIso }
  })

  if (dirty) {
    saveTelegramOutbox(nextJobs)
  }
  return pulled
}

/** Processes delivery results reported by the external pull relay. */
export function ackTelegramOutboxJobs(
  results: Array<{ id: string; ok: boolean; error?: string }>
): number {
  const now = Date.now()
  const nowIso = new Date(now).toISOString()
  if (results.length === 0) {
    saveRelayState({ last_ack_at: nowIso })
    return 0
  }

  const byId = new Map(results.map((r) => [r.id, r]))
  const jobs = loadTelegramOutbox()
  let updatedCount = 0
  let lastError = ""

  const nextJobs = jobs.map((job) => {
    const ack = byId.get(job.id)
    if (!ack) return job
    updatedCount += 1

    if (ack.ok) {
      if (job.history_id) {
        updateNotificationHistoryFromAck(job.history_id, job.username, true)
      }
      if (job.lead_id) {
        applyLeadTelegramAck(job.lead_id, { ok: true })
      }
      return {
        ...job,
        status: "sent" as const,
        sent_at: nowIso,
        leased_until: undefined,
        last_error: undefined,
      }
    }

    const attempts = (job.attempts || 0) + 1
    const permanent = attempts >= MAX_OUTBOX_ATTEMPTS
    const backoffSec = Math.min(300, 5 * Math.pow(2, Math.min(attempts - 1, 6)))
    const errText = ack.error || "Telegram send failed via relay"
    lastError = errText
    if (job.history_id) {
      updateNotificationHistoryFromAck(job.history_id, job.username, false, errText)
    }
    if (job.lead_id) {
      applyLeadTelegramAck(job.lead_id, {
        ok: false,
        permanentFailure: permanent,
        error: errText,
      })
    }
    return {
      ...job,
      status: (permanent ? "failed" : "pending") as "pending" | "failed",
      attempts,
      leased_until: undefined,
      next_attempt_at: new Date(now + backoffSec * 1000).toISOString(),
      last_error: errText,
    }
  })

  if (updatedCount > 0) {
    saveTelegramOutbox(nextJobs)
  }
  saveRelayState({
    last_ack_at: nowIso,
    last_error: lastError || undefined,
  })
  return updatedCount
}

function readTelegramChatsRaw(): Record<string, TelegramChatRecord> {
  const parsed = readJsonFileSafe<unknown>(getTelegramChatsFile(), {})
  return parsed && typeof parsed === "object" && !Array.isArray(parsed)
    ? (parsed as Record<string, TelegramChatRecord>)
    : {}
}

/** Loads Telegram chat IDs, auto-promoting allowlisted users seen in recent outbox history. */
export function loadTelegramChats(): Record<string, TelegramChatRecord> {
  const chats = readTelegramChatsRaw()
  const outbox = loadTelegramOutbox()
  let updated = false

  for (const job of outbox) {
    const clean = normalizeTelegramUsername(job.username)
    if (!clean || !job.chat_id || !isTelegramUsernameAllowedForRegistration(clean)) continue
    if (!chats[clean]?.chat_id) {
      chats[clean] = {
        chat_id: job.chat_id,
        username: clean,
        updated_at: job.created_at || new Date().toISOString(),
      }
      updated = true
    }
  }

  if (updated) {
    try {
      writeJsonFileAtomic(getTelegramChatsFile(), chats)
    } catch {
      // Best-effort backfill; still return merged chats in memory.
    }
  }
  return chats
}

export function saveTelegramChat(record: TelegramChatRecord): void {
  const clean = normalizeTelegramUsername(record.username)
  if (!isTelegramUsernameAllowedForRegistration(clean)) {
    throw new Error(`Telegram user @${clean} is not in allowlist`)
  }
  const current = readTelegramChatsRaw()
  current[clean] = {
    ...record,
    username: clean,
    updated_at: new Date().toISOString(),
  }
  writeJsonFileAtomic(getTelegramChatsFile(), current)
}

function escapeHtml(value: unknown): string {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
}

function formatMoneyRub(amount: number, currencyCode = "rub"): string {
  const code = String(currencyCode || "rub").toUpperCase()
  const formatted = Number(amount || 0).toLocaleString("ru-RU")
  return code === "RUB" ? `${formatted} ₽` : `${formatted} ${code}`
}

function formatMoscowTime(date?: string | Date): string {
  const d = date ? new Date(date) : new Date()
  if (Number.isNaN(d.getTime())) return String(date || "")
  return d.toLocaleString("ru-RU", {
    timeZone: "Europe/Moscow",
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  })
}

async function telegramApiCall(method: string, payload: Record<string, unknown>, timeoutMs = 8000) {
  const token = process.env.TELEGRAM_BOT_TOKEN
  if (!token) {
    throw new Error("TELEGRAM_BOT_TOKEN is not configured")
  }
  const apiBase = (process.env.TELEGRAM_API_BASE || "https://api.telegram.org").replace(/\/$/, "")
  const relaySecret = process.env.TELEGRAM_RELAY_SECRET
  try {
    const response = await fetch(`${apiBase}/bot${token}/${method}`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        ...(relaySecret ? { "X-Relay-Secret": relaySecret } : {}),
      },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(timeoutMs),
    })
    const body = (await response.json().catch(() => ({}))) as {
      ok?: boolean
      description?: string
      result?: unknown
    }
    if (!response.ok || !body.ok) {
      throw new Error(body.description || `Telegram API error (${response.status})`)
    }
    return body.result
  } catch (err) {
    throw new Error(formatErrorMessage(err))
  }
}

export async function sendTelegramDirectMessage(
  chatId: number,
  text: string,
  timeoutMs = 8000
) {
  return telegramApiCall(
    "sendMessage",
    {
      chat_id: chatId,
      text,
      parse_mode: "HTML",
      disable_web_page_preview: true,
    },
    timeoutMs
  )
}

async function deliverOrQueueSingleTelegram(
  username: string,
  chatId: number,
  textHtml: string
): Promise<{ ok: boolean; queued?: boolean }> {
  if (isPullRelayOnline()) {
    enqueueTelegramOutboxJobs([{ username, chatId, textHtml }])
    return { ok: false, queued: true }
  }
  try {
    await sendTelegramDirectMessage(chatId, textHtml, 2500)
    return { ok: true }
  } catch {
    enqueueTelegramOutboxJobs([{ username, chatId, textHtml }])
    return { ok: false, queued: true }
  }
}

export async function handleTelegramWebhookUpdate(update: Record<string, any>) {
  const message = update?.message || update?.edited_message
  if (!message || !message.chat?.id) {
    return { handled: false, reason: "no_message" }
  }
  const chatId = Number(message.chat.id)
  const username = normalizeTelegramUsername(message.from?.username)
  const firstName = String(message.from?.first_name || "").trim()
  const lastName = String(message.from?.last_name || "").trim()

  if (!username || !isTelegramUsernameAllowedForRegistration(username)) {
    await deliverOrQueueSingleTelegram(
      username || `chat_${chatId}`,
      chatId,
      "Доступ запрещён. Уведомления бота @apeks_gnss_bot доступны только авторизованным аккаунтам APEKS GNSS."
    ).catch(() => {})
    return { handled: true, allowed: false, username: username || null }
  }

  saveTelegramChat({
    chat_id: chatId,
    username,
    first_name: firstName || undefined,
    last_name: lastName || undefined,
    updated_at: new Date().toISOString(),
  })

  const mode = getNotifyMode()
  const isActiveNow = getActiveTelegramUsernames().includes(username)
  const statusNote = isActiveNow
    ? "Доставка уведомлений для вашего аккаунта активна."
    : mode === "test"
      ? "Аккаунт подтверждён. Сейчас бот работает в тестовом режиме — боевые уведомления включатся после переключения в prod-режим."
      : "Аккаунт подтверждён."

  await deliverOrQueueSingleTelegram(
    username,
    chatId,
    `✅ Аккаунт <b>@${escapeHtml(username)}</b> подключён к уведомлениям APEKS GNSS.\n${escapeHtml(statusNote)}`
  )

  return { handled: true, allowed: true, username, chat_id: chatId }
}

async function sendEmailMessage(subject: string, text: string, html: string) {
  const recipients = getActiveEmailRecipients()
  const smtpHost = process.env.SMTP_HOST || "127.0.0.1"
  const smtpPort = Number(process.env.SMTP_PORT || 25)
  const rawFrom = (process.env.SMTP_FROM || "noreply@apeksgnss.ru").trim()
  const from = rawFrom.includes("<") ? rawFrom : `"APEKS GNSS" <${rawFrom}>`

  const transporter = nodemailer.createTransport({
    host: smtpHost,
    port: smtpPort,
    secure: smtpPort === 465,
    auth:
      process.env.SMTP_USER && process.env.SMTP_PASS
        ? { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS }
        : undefined,
    tls: { rejectUnauthorized: false },
  })

  const results: Array<{ to: string; ok: boolean; messageId?: string; error?: string }> = []
  for (const to of recipients) {
    try {
      const info = await transporter.sendMail({
        from,
        to,
        subject,
        text,
        html,
      })
      results.push({ to, ok: true, messageId: info.messageId })
    } catch (err) {
      results.push({
        to,
        ok: false,
        error: formatErrorMessage(err),
      })
    }
  }
  return results
}

type TelegramDispatchResult = {
  username: string
  ok: boolean
  queued?: boolean
  chat_id?: number
  error?: string
}

async function sendTelegramNotifications(
  textHtml: string,
  opts?: { historyId?: string; leadId?: string; usernames?: string[] }
): Promise<TelegramDispatchResult[]> {
  const activeUsernames = opts?.usernames?.length
    ? opts.usernames.map(normalizeTelegramUsername).filter(Boolean)
    : getActiveTelegramUsernames()
  const chats = loadTelegramChats()
  const missing: TelegramDispatchResult[] = []
  const registered: Array<{ username: string; chatId: number }> = []

  for (const username of activeUsernames) {
    const record = chats[username]
    if (!record?.chat_id) {
      missing.push({
        username,
        ok: false,
        error: "Пользователь ещё не отправил /start боту @apeks_gnss_bot",
      })
    } else {
      registered.push({ username, chatId: record.chat_id })
    }
  }

  if (registered.length === 0) {
    return missing
  }

  // When the external pull relay is polling, enqueue immediately to avoid ISP push timeouts.
  if (isPullRelayOnline()) {
    enqueueTelegramOutboxJobs(
      registered.map((r) => ({
        historyId: opts?.historyId,
        leadId: opts?.leadId,
        username: r.username,
        chatId: r.chatId,
        textHtml,
      }))
    )
    return [
      ...missing,
      ...registered.map((r) => ({
        username: r.username,
        ok: false,
        queued: true,
        chat_id: r.chatId,
      })),
    ]
  }

  // Fallback: attempt direct/push sends in parallel with a short timeout, queuing failures.
  const settled = await Promise.all(
    registered.map(async (r) => {
      try {
        await sendTelegramDirectMessage(r.chatId, textHtml, 2500)
        return { username: r.username, ok: true, chat_id: r.chatId } as TelegramDispatchResult
      } catch (err) {
        return {
          username: r.username,
          ok: false,
          queued: true,
          chat_id: r.chatId,
          error: formatErrorMessage(err),
        } as TelegramDispatchResult
      }
    })
  )

  const failedPush = settled.filter((r) => !r.ok && r.queued && r.chat_id)
  if (failedPush.length > 0) {
    enqueueTelegramOutboxJobs(
      failedPush.map((r) => ({
        historyId: opts?.historyId,
        leadId: opts?.leadId,
        username: r.username,
        chatId: r.chat_id!,
        textHtml,
      }))
    )
  }

  return [...missing, ...settled]
}

function cleanFields(fields: NotificationField[]): NotificationField[] {
  return fields
    .map((f) => ({
      label: String(f.label || "").trim(),
      value: String(f.value ?? "").trim(),
    }))
    .filter((f) => f.label && f.value)
}

export async function sendLeadNotification(input: LeadNotificationInput) {
  const mode = getNotifyMode()
  const modePrefix = mode === "test" ? "[TEST] " : ""
  const timestamp = formatMoscowTime()
  const fields = cleanFields(input.fields)
  const topic = String(input.topic || "").trim()
  const formSource = String(input.formSource || "").trim() || input.eventTitle

  const subject = `${modePrefix}[${formSource}] ${input.eventTitle}${topic ? ` — ${topic}` : ""} | APEKS GNSS`

  const metaFields: NotificationField[] = [
    { label: "Событие", value: input.eventTitle },
    { label: "Форма / Источник", value: formSource },
    ...(topic ? [{ label: "Тема обращения", value: topic }] : []),
    ...(input.pageUrl ? [{ label: "Страница отправки", value: input.pageUrl }] : []),
    { label: "Время (МСК)", value: timestamp },
  ]
  const allRows = [...metaFields, ...fields]

  const textLines = [
    `Событие: ${input.eventTitle}`,
    `Форма / Источник: ${formSource}`,
    ...(topic ? [`Тема: ${topic}`] : []),
    `Время (МСК): ${timestamp}`,
    ...(input.pageUrl ? [`Страница: ${input.pageUrl}`] : []),
    "",
    "Данные из формы:",
    ...fields.map((f) => `- ${f.label}: ${f.value}`),
  ]

  const htmlRows = allRows
    .map((f, idx) => {
      const isMeta = idx < metaFields.length
      const bg = isMeta ? "#eef6f9" : "#f8fafc"
      return `<tr><td style="padding:7px 10px;border:1px solid #e2e8f0;font-weight:600;background:${bg};width:230px;">${escapeHtml(
        f.label
      )}</td><td style="padding:7px 10px;border:1px solid #e2e8f0;">${escapeHtml(
        f.value
      ).replace(/\n/g, "<br>")}</td></tr>`
    })
    .join("")

  const html = `
    <div style="font-family:Inter,Arial,sans-serif;color:#0f172a;max-width:680px;">
      <div style="margin:0 0 10px;padding:10px 14px;border-left:4px solid #016C8A;background:#f0f9ff;">
        <div style="font-size:12px;color:#0369a1;font-weight:700;text-transform:uppercase;letter-spacing:0.04em;">${escapeHtml(
          formSource
        )}</div>
        <h2 style="margin:4px 0 0;color:#0f172a;font-size:18px;">${escapeHtml(
          modePrefix + input.eventTitle
        )}</h2>
      </div>
      <table style="border-collapse:collapse;width:100%;font-size:14px;">${htmlRows}</table>
    </div>
  `

  const tgLines = [
    `📩 <b>${escapeHtml(modePrefix + input.eventTitle)}</b>`,
    `<b>Форма / Источник:</b> ${escapeHtml(formSource)}`,
    ...(topic ? [`<b>Тема:</b> ${escapeHtml(topic)}`] : []),
    `<b>Время (МСК):</b> ${escapeHtml(timestamp)}`,
    ...(input.pageUrl ? [`<b>Страница:</b> ${escapeHtml(input.pageUrl)}`] : []),
    "",
    "<b>Данные формы:</b>",
    ...fields.map((f) => `• <b>${escapeHtml(f.label)}:</b> ${escapeHtml(f.value)}`),
  ]

  const historyId = `hist_${Date.now()}_${crypto.randomBytes(4).toString("hex")}`
  const [emailResults, telegramResults] = await Promise.all([
    sendEmailMessage(subject, textLines.join("\n"), html),
    sendTelegramNotifications(tgLines.join("\n"), {
      historyId,
      leadId: input.leadId,
    }),
  ])

  appendNotificationHistory({
    id: historyId,
    timestamp: new Date().toISOString(),
    kind: "lead",
    title: `${input.eventTitle}${topic ? ` — ${topic}` : ""}`,
    mode,
    email: emailResults.map(({ to, ok, error }) => ({ to, ok, ...(error ? { error } : {}) })),
    telegram: telegramResults,
  })

  return {
    mode,
    email: emailResults,
    telegram: telegramResults,
  }
}

export async function sendOrderNotification(input: OrderNotificationInput) {
  const mode = getNotifyMode()
  const modePrefix = mode === "test" ? "[TEST] " : ""
  const orderLabel = input.displayId ? `#AP-${input.displayId}` : `#${input.orderId}`
  const modeTitle =
    input.checkoutMode === "simplified"
      ? "Упрощённый чекаут (без онлайн-оплаты)"
      : "Оформление заказа"
  const timestamp = formatMoscowTime(input.createdAt)
  const currency = input.currencyCode || "rub"

  const firstItemName = input.items[0]?.title || "Оборудование APEKS"
  const formSource =
    input.checkoutMode === "simplified"
      ? "Страница упрощённого чекаута (/checkout, без онлайн-оплаты)"
      : "Страница полного чекаута (/checkout-full)"
  const subject = `${modePrefix}[${formSource}] Новый заказ ${orderLabel} (${firstItemName}) | APEKS GNSS`

  const itemsText = input.items.map((item, idx) => {
    const variantPart = item.variantTitle ? ` [${item.variantTitle}]` : ""
    const skuPart = item.sku ? ` (SKU: ${item.sku})` : ""
    return `${idx + 1}. ${item.title}${variantPart}${skuPart} — ${item.quantity} шт. × ${formatMoneyRub(
      item.unitPrice,
      currency
    )} = ${formatMoneyRub(item.total, currency)}`
  })

  const userFields = cleanFields([
    { label: "Форма / Источник", value: formSource },
    { label: "ФИО / Получатель", value: input.customerName },
    { label: "Телефон", value: input.phone },
    ...(input.email ? [{ label: "Email", value: input.email }] : []),
    { label: "Способ доставки", value: input.deliveryMethod },
    { label: "Адрес доставки", value: input.deliveryAddress },
    { label: "Способ оплаты", value: input.paymentMethod },
    ...(input.comment ? [{ label: "Комментарий", value: input.comment }] : []),
    ...(input.extraFields || []),
  ])

  const textLines = [
    `Событие: Новый заказ ${orderLabel}`,
    `Тип чекаута: ${modeTitle}`,
    `Время (МСК): ${timestamp}`,
    `Итого: ${formatMoneyRub(input.total, currency)}`,
    "",
    "Товары в заказе:",
    ...itemsText,
    "",
    "Данные покупателя:",
    ...userFields.map((f) => `- ${f.label}: ${f.value}`),
  ]

  const itemsHtml = input.items
    .map((item, idx) => {
      const variantPart = item.variantTitle ? ` [${escapeHtml(item.variantTitle)}]` : ""
      const skuPart = item.sku ? ` <span style="color:#64748b;">(${escapeHtml(item.sku)})</span>` : ""
      return `<tr>
        <td style="padding:6px 10px;border:1px solid #e2e8f0;">${idx + 1}. ${escapeHtml(
        item.title
      )}${variantPart}${skuPart}</td>
        <td style="padding:6px 10px;border:1px solid #e2e8f0;text-align:center;">${item.quantity}</td>
        <td style="padding:6px 10px;border:1px solid #e2e8f0;text-align:right;">${escapeHtml(
          formatMoneyRub(item.total, currency)
        )}</td>
      </tr>`
    })
    .join("")

  const fieldsHtml = userFields
    .map(
      (f) =>
        `<tr><td style="padding:6px 10px;border:1px solid #e2e8f0;font-weight:600;background:#f8fafc;width:220px;">${escapeHtml(
          f.label
        )}</td><td style="padding:6px 10px;border:1px solid #e2e8f0;">${escapeHtml(
          f.value
        ).replace(/\n/g, "<br>")}</td></tr>`
    )
    .join("")

  const html = `
    <div style="font-family:Inter,Arial,sans-serif;color:#0f172a;max-width:720px;">
      <h2 style="margin:0 0 8px;color:#016C8A;">${escapeHtml(
        `${modePrefix}Новый заказ ${orderLabel}`
      )}</h2>
      <p style="margin:0 0 6px;"><strong>Событие:</strong> ${escapeHtml(modeTitle)}</p>
      <p style="margin:0 0 6px;color:#475569;font-size:13px;"><strong>Время (МСК):</strong> ${escapeHtml(
        timestamp
      )}</p>
      <p style="margin:0 0 14px;font-size:16px;"><strong>Итого по заказу:</strong> ${escapeHtml(
        formatMoneyRub(input.total, currency)
      )}</p>
      <h3 style="margin:14px 0 8px;font-size:14px;">Состав заказа</h3>
      <table style="border-collapse:collapse;width:100%;font-size:14px;margin-bottom:16px;">
        <thead>
          <tr style="background:#f1f5f9;">
            <th style="padding:6px 10px;border:1px solid #e2e8f0;text-align:left;">Товар</th>
            <th style="padding:6px 10px;border:1px solid #e2e8f0;text-align:center;">Кол-во</th>
            <th style="padding:6px 10px;border:1px solid #e2e8f0;text-align:right;">Сумма</th>
          </tr>
        </thead>
        <tbody>${itemsHtml}</tbody>
      </table>
      <h3 style="margin:14px 0 8px;font-size:14px;">Данные покупателя</h3>
      <table style="border-collapse:collapse;width:100%;font-size:14px;">${fieldsHtml}</table>
    </div>
  `

  const tgItems = input.items.map((item, idx) => {
    const variantPart = item.variantTitle ? ` [${item.variantTitle}]` : ""
    return `${idx + 1}. ${escapeHtml(item.title + variantPart)} — ${item.quantity} шт. (${escapeHtml(
      formatMoneyRub(item.total, currency)
    )})`
  })

  const tgLines = [
    `🛒 <b>${escapeHtml(`${modePrefix}Новый заказ ${orderLabel}`)}</b>`,
    `<b>Событие:</b> ${escapeHtml(modeTitle)}`,
    `<b>Время (МСК):</b> ${escapeHtml(timestamp)}`,
    `<b>Итого:</b> ${escapeHtml(formatMoneyRub(input.total, currency))}`,
    "",
    "<b>Товары:</b>",
    ...tgItems,
    "",
    "<b>Данные покупателя:</b>",
    ...userFields.map((f) => `• <b>${escapeHtml(f.label)}:</b> ${escapeHtml(f.value)}`),
  ]

  const historyId = `hist_${Date.now()}_${crypto.randomBytes(4).toString("hex")}`
  const [emailResults, telegramResults] = await Promise.all([
    sendEmailMessage(subject, textLines.join("\n"), html),
    sendTelegramNotifications(tgLines.join("\n"), { historyId }),
  ])

  appendNotificationHistory({
    id: historyId,
    timestamp: new Date().toISOString(),
    kind: "order",
    title: `Заказ ${orderLabel} (${firstItemName})`,
    mode,
    email: emailResults.map(({ to, ok, error }) => ({ to, ok, ...(error ? { error } : {}) })),
    telegram: telegramResults,
  })

  return {
    mode,
    email: emailResults,
    telegram: telegramResults,
  }
}

function getPullRelaySummary() {
  const state = loadRelayState()
  const outbox = loadTelegramOutbox()
  const pendingCount = outbox.filter((j) => j.status === "pending").length
  const failedCount = outbox.filter((j) => j.status === "failed").length
  const sentCount = outbox.filter((j) => j.status === "sent").length
  return {
    online: isPullRelayOnline(state),
    last_poll_at: state.last_poll_at || null,
    last_ack_at: state.last_ack_at || null,
    last_error: state.last_error || null,
    outbox: {
      pending: pendingCount,
      sent: sentCount,
      failed: failedCount,
    },
  }
}

/** Sends a test message strictly to an allowlisted Telegram account (default @tsukawa_work). */
export async function sendAdminTestTelegramPing(username = "tsukawa_work") {
  const clean = normalizeTelegramUsername(username)
  if (!isTelegramUsernameAllowedForRegistration(clean)) {
    throw new Error("Пользователь не входит в allowlist")
  }
  const timestamp = formatMoscowTime()
  const historyId = `hist_${Date.now()}_${crypto.randomBytes(4).toString("hex")}`
  const textHtml = [
    `🔔 <b>Проверка Telegram-бота APEKS GNSS</b>`,
    `<b>Получатель:</b> @${escapeHtml(clean)}`,
    `<b>Время (МСК):</b> ${escapeHtml(timestamp)}`,
    `<b>Канал:</b> ${isPullRelayOnline() ? "Pull-очередь через релей" : "Прямой / fallback"}`,
  ].join("\n")

  const telegramResults = await sendTelegramNotifications(textHtml, {
    historyId,
    usernames: [clean],
  })

  appendNotificationHistory({
    id: historyId,
    timestamp: new Date().toISOString(),
    kind: "lead",
    title: `Тест Telegram-бота (@${clean})`,
    mode: getNotifyMode(),
    email: [],
    telegram: telegramResults,
  })

  return { telegram: telegramResults, pull_relay: getPullRelaySummary() }
}

/** Tests live Telegram Bot API/relay connectivity without messaging users. */
export async function probeTelegramConnection() {
  const rawBase = (process.env.TELEGRAM_API_BASE || "https://api.telegram.org").trim()
  let apiBaseHost = "invalid"
  try {
    apiBaseHost = new URL(rawBase).host
  } catch {
    apiBaseHost = "unparseable"
  }

  const extraCaPath = String(process.env.NODE_EXTRA_CA_CERTS || "").trim()
  let extraCaReadable = false
  if (extraCaPath) {
    try {
      fs.accessSync(extraCaPath, fs.constants.R_OK)
      extraCaReadable = true
    } catch {
      extraCaReadable = false
    }
  }

  const t0 = Date.now()
  let getMe: Record<string, unknown>
  try {
    const me = (await telegramApiCall("getMe", {}, 3500)) as { username?: string; id?: number }
    getMe = {
      ok: true,
      latency_ms: Date.now() - t0,
      bot_username: me?.username || null,
      bot_id: me?.id || null,
    }
  } catch (err) {
    getMe = {
      ok: false,
      latency_ms: Date.now() - t0,
      error: formatErrorMessage(err),
    }
  }

  let webhookInfo: Record<string, unknown> | null = null
  let chatChecks: Array<Record<string, unknown>> = []
  if (getMe.ok) {
    try {
      const info = (await telegramApiCall("getWebhookInfo", {}, 4000)) as Record<string, unknown>
      webhookInfo = {
        ok: true,
        url: info?.url || "",
        pending_update_count: info?.pending_update_count ?? 0,
        last_error_message: info?.last_error_message || null,
        last_error_date: info?.last_error_date || null,
      }
    } catch (err) {
      webhookInfo = { ok: false, error: formatErrorMessage(err) }
    }

    const chats = loadTelegramChats()
    const active = getActiveTelegramUsernames()
    chatChecks = await Promise.all(
      active.map(async (username) => {
        const rec = chats[username]
        if (!rec?.chat_id) {
          return { username, registered: false, ok: false, error: "Not registered" }
        }
        try {
          await telegramApiCall("getChat", { chat_id: rec.chat_id }, 4000)
          return { username, registered: true, chat_id: rec.chat_id, ok: true }
        } catch (err) {
          return {
            username,
            registered: true,
            chat_id: rec.chat_id,
            ok: false,
            error: formatErrorMessage(err),
          }
        }
      })
    )
  }

  return {
    token_configured: Boolean(process.env.TELEGRAM_BOT_TOKEN),
    api_base_host: apiBaseHost,
    is_direct_telegram: apiBaseHost === "api.telegram.org",
    relay_secret_configured: Boolean(process.env.TELEGRAM_RELAY_SECRET),
    extra_ca_certs: {
      configured: Boolean(extraCaPath),
      readable: extraCaReadable,
    },
    pull_relay: getPullRelaySummary(),
    get_me: getMe,
    webhook_info: webhookInfo,
    chat_checks: chatChecks,
  }
}

export function getNotificationsStatus() {
  const mode = getNotifyMode()
  const chats = loadTelegramChats()
  const activeEmails = getActiveEmailRecipients()
  const activeTg = getActiveTelegramUsernames()

  return {
    mode,
    active_emails: activeEmails,
    email_labels: { ...EMAIL_ROLE_LABELS },
    active_telegram_usernames: activeTg,
    telegram_labels: { ...TELEGRAM_ROLE_LABELS },
    prod_allowlists: {
      emails: [...PROD_EMAIL_ALLOWLIST],
      telegram_usernames: [...PROD_TELEGRAM_ALLOWLIST],
    },
    test_allowlists: {
      emails: [...TEST_EMAIL_ALLOWLIST],
      telegram_usernames: [...TEST_TELEGRAM_ALLOWLIST],
    },
    registered_telegram_chats: Object.values(chats)
      .filter((c) => isTelegramUsernameAllowedForRegistration(c.username))
      .map((c) => ({
        username: c.username,
        chat_id: c.chat_id,
        first_name: c.first_name || "",
        updated_at: c.updated_at,
      })),
    pull_relay: getPullRelaySummary(),
    recent_deliveries: loadNotificationHistory(),
  }
}
