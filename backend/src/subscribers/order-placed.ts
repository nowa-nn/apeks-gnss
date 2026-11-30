import type { SubscriberArgs, SubscriberConfig } from "@medusajs/framework"
import { ContainerRegistrationKeys } from "@medusajs/framework/utils"
import { sendOrderNotification } from "../lib/notifications"

function paymentLabelFromCode(code: string): string {
  switch (code) {
    case "cash_on_delivery":
      return "Оплата наличными при получении"
    case "cash_pickup":
      return "Наличными при самовывозе"
    case "sbp_later":
    case "sbp":
      return "Система быстрых платежей (СБП) — после подтверждения менеджером"
    default:
      return code || "Оплата при получении / по согласованию с менеджером"
  }
}

function deliveryLabelFromCode(code: string, methodName?: string): string {
  if (methodName) return methodName
  switch (code) {
    case "pickup":
      return "Самовывоз"
    case "cdek":
      return "СДЭК"
    case "manager_confirm":
      return "Согласование доставки с менеджером"
    default:
      return code || "По согласованию с менеджером"
  }
}

export default async function orderPlacedHandler({
  event: { data },
  container,
}: SubscriberArgs<{ id: string }>) {
  const logger = container.resolve(ContainerRegistrationKeys.LOGGER)
  try {
    const query = container.resolve(ContainerRegistrationKeys.QUERY)
    const { data: orders } = await query.graph({
      entity: "order",
      fields: [
        "id",
        "display_id",
        "created_at",
        "email",
        "total",
        "subtotal",
        "shipping_total",
        "currency_code",
        "metadata",
        "items.*",
        "shipping_address.*",
        "shipping_methods.*",
      ],
      filters: { id: data.id },
    })

    const order = orders?.[0] as Record<string, any> | undefined
    if (!order) {
      logger.warn(`[OrderNotification] Order ${data.id} not found`)
      return
    }

    const metadata = (order.metadata || {}) as Record<string, unknown>
    const addr = (order.shipping_address || {}) as Record<string, unknown>
    const shippingMethod = Array.isArray(order.shipping_methods)
      ? order.shipping_methods[0]
      : undefined

    const customerName =
      String(metadata.customer_name || "").trim() ||
      [addr.last_name, addr.first_name].filter(Boolean).join(" ").trim() ||
      "Покупатель"

    const phone =
      String(metadata.customer_phone || "").trim() ||
      String(addr.phone || "").trim() ||
      "Не указан"

    const customerEmail = String(metadata.customer_email || "").trim() || (
      order.email && order.email !== "order@apeksgnss.ru" ? String(order.email) : ""
    )

    const deliveryType = String(metadata.delivery_type || "manager_confirm")
    const deliveryAddress =
      String(metadata.delivery_address || "").trim() ||
      [addr.city, addr.address_1].filter((v) => v && v !== "Не указан").join(", ") ||
      "Не указан"

    const paymentCode = String(metadata.payment_intent || "cash_on_delivery")
    const paymentMethod =
      String(metadata.payment_label || "").trim() || paymentLabelFromCode(paymentCode)

    const checkoutMode =
      metadata.checkout_mode === "full" ? "full" : "simplified"

    const items = Array.isArray(order.items)
      ? order.items.map((item: Record<string, any>) => {
          const quantity = Number(item.quantity || 1)
          const unitPrice = Number(item.unit_price || 0)
          const lineTotal =
            typeof item.total === "number" ? item.total : unitPrice * quantity
          return {
            title: String(item.product_title || item.title || "Товар"),
            variantTitle:
              item.variant_title && item.variant_title !== "Базовая"
                ? String(item.variant_title)
                : String(item.variant_title || ""),
            sku: item.variant_sku ? String(item.variant_sku) : undefined,
            quantity,
            unitPrice,
            total: lineTotal,
          }
        })
      : []

    const computedTotal =
      typeof order.total === "number"
        ? order.total
        : items.reduce((sum, i) => sum + i.total, 0)

    const result = await sendOrderNotification({
      orderId: String(order.id),
      displayId: order.display_id,
      createdAt: order.created_at,
      checkoutMode,
      customerName,
      phone,
      email: customerEmail || undefined,
      deliveryMethod: deliveryLabelFromCode(deliveryType, shippingMethod?.name),
      deliveryAddress,
      paymentMethod,
      comment: String(metadata.comment || "").trim() || undefined,
      total: computedTotal,
      currencyCode: String(order.currency_code || "rub"),
      items,
      extraFields: [
        { label: "ID заказа в Medusa", value: String(order.id) },
      ],
    })

    logger.info(
      `[OrderNotification] Order ${order.id} (display_id=${order.display_id}) mode=${result.mode} email=${JSON.stringify(
        result.email
      )} telegram=${JSON.stringify(result.telegram)}`
    )
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error)
    logger.error(`[OrderNotification] Failed for order ${data.id}: ${message}`)
  }
}

export const config: SubscriberConfig = {
  event: "order.placed",
}
