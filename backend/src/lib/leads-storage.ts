import crypto from "crypto"
import fs from "fs"
import path from "path"

export type LeadStatus = "new" | "in_progress" | "done"
export type LeadTelegramState = "sent" | "queued" | "partial" | "failed" | "skipped"

export interface LeadFieldItem {
  label: string
  value: string
}

export interface LeadDeliverySummary {
  mode: "test" | "prod"
  email_ok: number
  email_total: number
  telegram_ok: number
  telegram_queued: number
  telegram_total: number
  telegram_status: LeadTelegramState
  errors?: string[]
}

export interface SiteLead {
  id: string
  display_number: number
  created_at: string
  event_type: string
  event_title: string
  form_source: string
  topic: string
  page_url: string
  fields: LeadFieldItem[]
  status: LeadStatus
  note: string
  delivery: LeadDeliverySummary
}

const MAX_LEADS = 500
const VALID_STATUSES = new Set<LeadStatus>(["new", "in_progress", "done"])

function getLeadsFile(): string {
  return process.env.LEADS_FILE || "/var/lib/apeks/leads.json"
}

function readLeadsUnsafe(): SiteLead[] {
  const filePath = getLeadsFile()
  try {
    if (!fs.existsSync(filePath)) return []
    const parsed = JSON.parse(fs.readFileSync(filePath, "utf8"))
    return Array.isArray(parsed) ? parsed : []
  } catch {
    return []
  }
}

function writeLeadsAtomic(leads: SiteLead[]): void {
  const filePath = getLeadsFile()
  fs.mkdirSync(path.dirname(filePath), { recursive: true })
  const tmpPath = `${filePath}.${process.pid}.${Date.now()}.tmp`
  fs.writeFileSync(tmpPath, JSON.stringify(leads.slice(0, MAX_LEADS), null, 2), "utf8")
  fs.renameSync(tmpPath, filePath)
}

function computeTelegramState(
  ok: number,
  queued: number,
  total: number
): LeadTelegramState {
  if (total <= 0) return "skipped"
  if (ok >= total) return "sent"
  if (queued > 0) return "queued"
  if (ok > 0) return "partial"
  return "failed"
}

/** Lists persisted website lead submissions newest-first. */
export function listSiteLeads(): SiteLead[] {
  return readLeadsUnsafe()
}

/** Creates a persisted website lead entry and assigns a sequential display number. */
export function createSiteLead(input: {
  id?: string
  eventType: string
  eventTitle: string
  formSource: string
  topic: string
  pageUrl: string
  fields: LeadFieldItem[]
  delivery: LeadDeliverySummary
}): SiteLead {
  const current = readLeadsUnsafe()
  const maxNumber = current.reduce(
    (max, item) => Math.max(max, Number(item.display_number || 0)),
    0
  )
  const id =
    input.id || `lead_${Date.now()}_${crypto.randomBytes(4).toString("hex")}`
  const record: SiteLead = {
    id,
    display_number: maxNumber + 1,
    created_at: new Date().toISOString(),
    event_type: input.eventType,
    event_title: input.eventTitle,
    form_source: input.formSource,
    topic: input.topic,
    page_url: input.pageUrl,
    fields: input.fields,
    status: "new",
    note: "",
    delivery: input.delivery,
  }
  writeLeadsAtomic([record, ...current])
  return record
}

/** Updates email and initial Telegram counts on an existing lead without rolling back ACK progress. */
export function mergeSiteLeadDelivery(
  leadId: string,
  patch: {
    mode: "test" | "prod"
    email_ok: number
    email_total: number
    telegram_ok: number
    telegram_queued: number
    telegram_total: number
    errors?: string[]
  }
): SiteLead | null {
  const leads = readLeadsUnsafe()
  const idx = leads.findIndex((item) => item.id === leadId)
  if (idx === -1) return null

  const cur = leads[idx]
  const prevDelivery = cur.delivery || {
    mode: patch.mode,
    email_ok: 0,
    email_total: 0,
    telegram_ok: 0,
    telegram_queued: 0,
    telegram_total: 0,
    telegram_status: "queued" as LeadTelegramState,
  }

  // An outbox ACK can finish concurrently before email finishes; preserve higher sent progress.
  const telegramTotal = Math.max(prevDelivery.telegram_total || 0, patch.telegram_total)
  const telegramOk = Math.max(prevDelivery.telegram_ok || 0, patch.telegram_ok)
  const concurrentAcks = Math.max(0, telegramOk - patch.telegram_ok)
  const telegramQueued = Math.max(0, patch.telegram_queued - concurrentAcks)
  const combinedErrors = Array.from(
    new Set([...(prevDelivery.errors || []), ...(patch.errors || [])])
  ).slice(0, 10)

  const updated: SiteLead = {
    ...cur,
    delivery: {
      mode: patch.mode,
      email_ok: patch.email_ok,
      email_total: patch.email_total,
      telegram_ok: telegramOk,
      telegram_queued: telegramQueued,
      telegram_total: telegramTotal,
      telegram_status: computeTelegramState(telegramOk, telegramQueued, telegramTotal),
      ...(combinedErrors.length ? { errors: combinedErrors } : {}),
    },
  }
  leads[idx] = updated
  writeLeadsAtomic(leads)
  return updated
}

/** Updates a lead's Telegram delivery counters when an outbox relay ACK arrives. */
export function applyLeadTelegramAck(
  leadId: string,
  outcome: { ok: boolean; permanentFailure?: boolean; error?: string }
): SiteLead | null {
  const leads = readLeadsUnsafe()
  const idx = leads.findIndex((item) => item.id === leadId)
  if (idx === -1) return null

  const cur = leads[idx]
  const d = cur.delivery
  const total = d.telegram_total || 0
  let okCount = d.telegram_ok || 0
  let queuedCount = d.telegram_queued || 0
  const errors = [...(d.errors || [])]

  if (outcome.ok) {
    okCount = Math.min(total || okCount + 1, okCount + 1)
    queuedCount = Math.max(0, queuedCount - 1)
  } else {
    if (outcome.error && !errors.includes(outcome.error)) {
      errors.push(outcome.error)
    }
    if (outcome.permanentFailure) {
      queuedCount = Math.max(0, queuedCount - 1)
    }
  }

  const updated: SiteLead = {
    ...cur,
    delivery: {
      ...d,
      telegram_ok: okCount,
      telegram_queued: queuedCount,
      telegram_status: computeTelegramState(okCount, queuedCount, total),
      ...(errors.length ? { errors: errors.slice(0, 10) } : {}),
    },
  }
  leads[idx] = updated
  writeLeadsAtomic(leads)
  return updated
}

/** Updates status or manager note on a site lead from Medusa Admin. */
export function updateSiteLead(
  id: string,
  patch: { status?: string; note?: string }
): SiteLead | null {
  const leads = readLeadsUnsafe()
  const idx = leads.findIndex((item) => item.id === id)
  if (idx === -1) return null

  const cur = leads[idx]
  const nextStatus =
    patch.status && VALID_STATUSES.has(patch.status as LeadStatus)
      ? (patch.status as LeadStatus)
      : cur.status
  const nextNote =
    typeof patch.note === "string" ? patch.note.slice(0, 2000) : cur.note

  const updated: SiteLead = {
    ...cur,
    status: nextStatus,
    note: nextNote,
  }
  leads[idx] = updated
  writeLeadsAtomic(leads)
  return updated
}

/** Removes a lead record by ID (e.g., cleaning up test submissions). */
export function deleteSiteLead(id: string): boolean {
  const leads = readLeadsUnsafe()
  const next = leads.filter((item) => item.id !== id)
  if (next.length === leads.length) return false
  writeLeadsAtomic(next)
  return true
}
