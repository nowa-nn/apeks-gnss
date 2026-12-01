import type { ExecArgs } from "@medusajs/framework/types"
import { ContainerRegistrationKeys } from "@medusajs/framework/utils"
import { notifyOrderById } from "../lib/order-notifier"

export default async function notifyOrders({ container }: ExecArgs) {
  const logger = container.resolve(ContainerRegistrationKeys.LOGGER)
  const rawIds = String(process.env.ORDER_IDS || "")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean)

  if (!rawIds.length) {
    logger.warn("[notify-orders] ORDER_IDS is empty, nothing to send")
    return
  }

  for (const orderId of rawIds) {
    const result = await notifyOrderById(container, orderId)
    logger.info(`[notify-orders] ${orderId} => ${JSON.stringify(result)}`)
  }
}
