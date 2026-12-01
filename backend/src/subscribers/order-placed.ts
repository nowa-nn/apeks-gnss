import type { SubscriberArgs, SubscriberConfig } from "@medusajs/framework"
import { ContainerRegistrationKeys } from "@medusajs/framework/utils"
import { notifyOrderById } from "../lib/order-notifier"

export default async function orderPlacedHandler({
  event: { data },
  container,
}: SubscriberArgs<{ id: string }>) {
  const logger = container.resolve(ContainerRegistrationKeys.LOGGER)
  try {
    await notifyOrderById(container, data.id)
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error)
    logger.error(`[OrderNotification] Failed for order ${data.id}: ${message}`)
  }
}

export const config: SubscriberConfig = {
  event: "order.placed",
}
