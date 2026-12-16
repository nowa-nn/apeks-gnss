import crypto from "crypto"
import type { MedusaRequest, MedusaResponse } from "@medusajs/framework/http"
import { ContainerRegistrationKeys } from "@medusajs/framework/utils"
import { createSiteLead, mergeSiteLeadDelivery } from "../../../../lib/leads-storage"
import {
  getActiveEmailRecipients,
  getActiveTelegramUsernames,
  getNotifyMode,
  sendLeadNotification,
  type NotificationField,
} from "../../../../lib/notifications"

const MAX_FIELDS = 25
const MAX_FIELD_VALUE_LEN = 2000

export async function POST(req: MedusaRequest, res: MedusaResponse) {
  const logger = req.scope.resolve(ContainerRegistrationKeys.LOGGER)
  try {
    const body = (req.body || {}) as {
      eventType?: string
      eventTitle?: string
      formSource?: string
      topic?: string
      pageUrl?: string
      fields?: Array<{ label?: string; value?: unknown }>
    }

    const eventType = String(body.eventType || "contact").trim().slice(0, 80)
    const eventTitle = String(body.eventTitle || "Обращение с сайта").trim().slice(0, 160)
    const formSource = String(body.formSource || "").trim().slice(0, 240)
    const topic = String(body.topic || "").trim().slice(0, 240)
    const pageUrl = String(body.pageUrl || "").trim().slice(0, 500)

    if (!Array.isArray(body.fields) || body.fields.length === 0) {
      return res.status(400).json({ message: "Не переданы данные формы" })
    }

    const fields: NotificationField[] = body.fields
      .slice(0, MAX_FIELDS)
      .map((f) => ({
        label: String(f?.label || "").trim().slice(0, 120),
        value: String(f?.value ?? "").trim().slice(0, MAX_FIELD_VALUE_LEN),
      }))
      .filter((f) => f.label && f.value)

    if (fields.length === 0) {
      return res.status(400).json({ message: "Форма не содержит заполненных полей" })
    }

    const leadId = `lead_${Date.now()}_${crypto.randomBytes(4).toString("hex")}`
    const initialMode = getNotifyMode()
    const expectedTgTotal = getActiveTelegramUsernames().length
    const expectedEmailTotal = getActiveEmailRecipients().length

    // Persist the lead immediately so it appears in Admin and can receive concurrent relay ACKs.
    createSiteLead({
      id: leadId,
      eventType,
      eventTitle,
      formSource: formSource || eventTitle,
      topic,
      pageUrl,
      fields,
      delivery: {
        mode: initialMode,
        email_ok: 0,
        email_total: expectedEmailTotal,
        telegram_ok: 0,
        telegram_queued: expectedTgTotal,
        telegram_total: expectedTgTotal,
        telegram_status: expectedTgTotal > 0 ? "queued" : "skipped",
      },
    })

    const delivery = await sendLeadNotification({
      leadId,
      eventType,
      eventTitle,
      formSource,
      topic,
      pageUrl,
      fields,
    })

    const emailOkCount = delivery.email.filter((r) => r.ok).length
    const tgOkCount = delivery.telegram.filter((r) => r.ok).length
    const tgQueuedCount = delivery.telegram.filter((r) => !r.ok && r.queued).length
    const errors = [
      ...delivery.email.filter((r) => !r.ok && r.error).map((r) => `Email (${r.to}): ${r.error}`),
      ...delivery.telegram
        .filter((r) => !r.ok && r.error)
        .map((r) => `Telegram (@${r.username}): ${r.error}`),
    ]

    mergeSiteLeadDelivery(leadId, {
      mode: delivery.mode,
      email_ok: emailOkCount,
      email_total: delivery.email.length,
      telegram_ok: tgOkCount,
      telegram_queued: tgQueuedCount,
      telegram_total: delivery.telegram.length,
      errors,
    })

    const emailOk = emailOkCount > 0
    const tgAccepted = tgOkCount > 0 || tgQueuedCount > 0

    if (!emailOk && !tgAccepted) {
      logger.error(
        `[LeadNotification] All channels failed (${eventType}): email=${JSON.stringify(
          delivery.email
        )} telegram=${JSON.stringify(delivery.telegram)}`
      )
      return res.status(502).json({
        message: "Не удалось отправить заявку. Пожалуйста, свяжитесь с нами по телефону.",
      })
    }

    logger.info(
      `[LeadNotification] Sent (${delivery.mode}) lead=${leadId} event="${eventType}" topic="${topic}" emailOk=${emailOk} tgOk=${tgOkCount} tgQueued=${tgQueuedCount}${
        tgOkCount === 0 && tgQueuedCount === 0 ? ` telegramErrors=${JSON.stringify(delivery.telegram)}` : ""
      }`
    )

    return res.json({
      ok: true,
      lead_id: leadId,
      mode: delivery.mode,
      email_delivered: emailOkCount,
      telegram_delivered: tgOkCount,
      telegram_queued: tgQueuedCount,
    })
  } catch (error) {
    const message = error instanceof Error ? error.message : "Ошибка отправки заявки"
    logger.error(`[LeadNotification] Error: ${message}`)
    return res.status(500).json({ message })
  }
}
