import type { MedusaRequest, MedusaResponse } from "@medusajs/framework/http"
import { ContainerRegistrationKeys } from "@medusajs/framework/utils"
import { sendLeadNotification, type NotificationField } from "../../../../lib/notifications"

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

    const delivery = await sendLeadNotification({
      eventType,
      eventTitle,
      formSource,
      topic,
      pageUrl,
      fields,
    })

    const emailOk = delivery.email.some((r) => r.ok)
    const tgOk = delivery.telegram.some((r) => r.ok)

    if (!emailOk && !tgOk) {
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
      `[LeadNotification] Sent (${delivery.mode}) event="${eventType}" topic="${topic}" emailOk=${emailOk} tgOk=${tgOk}${
        !tgOk ? ` telegramErrors=${JSON.stringify(delivery.telegram)}` : ""
      }`
    )

    return res.json({
      ok: true,
      mode: delivery.mode,
      email_delivered: delivery.email.filter((r) => r.ok).length,
      telegram_delivered: delivery.telegram.filter((r) => r.ok).length,
    })
  } catch (error) {
    const message = error instanceof Error ? error.message : "Ошибка отправки заявки"
    logger.error(`[LeadNotification] Error: ${message}`)
    return res.status(500).json({ message })
  }
}
