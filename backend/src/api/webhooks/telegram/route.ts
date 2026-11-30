import type { MedusaRequest, MedusaResponse } from "@medusajs/framework/http"
import { ContainerRegistrationKeys } from "@medusajs/framework/utils"
import { handleTelegramWebhookUpdate } from "../../../lib/notifications"

export async function POST(req: MedusaRequest, res: MedusaResponse) {
  const logger = req.scope.resolve(ContainerRegistrationKeys.LOGGER)
  try {
    const expectedSecret = process.env.TELEGRAM_WEBHOOK_SECRET
    if (expectedSecret) {
      const provided = req.headers["x-telegram-bot-api-secret-token"]
      if (provided !== expectedSecret) {
        return res.status(403).json({ ok: false, message: "Invalid webhook secret" })
      }
    }

    const update = (req.body || {}) as Record<string, any>
    const result = await handleTelegramWebhookUpdate(update)
    logger.info(`[TelegramWebhook] ${JSON.stringify(result)}`)
    return res.json({ ok: true, ...result })
  } catch (error) {
    const message = error instanceof Error ? error.message : "Webhook error"
    logger.error(`[TelegramWebhook] Error: ${message}`)
    return res.status(200).json({ ok: true })
  }
}
