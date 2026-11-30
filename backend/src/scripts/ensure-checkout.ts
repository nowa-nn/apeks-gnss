import type { ExecArgs } from "@medusajs/framework/types"
import { ContainerRegistrationKeys, Modules } from "@medusajs/framework/utils"
import { createShippingOptionsWorkflow } from "@medusajs/medusa/core-flows"

export default async function ensureCheckout({ container }: ExecArgs) {
  const logger = container.resolve(ContainerRegistrationKeys.LOGGER)
  const fulfillment = container.resolve(Modules.FULFILLMENT)
  const regionModule = container.resolve(Modules.REGION)

  const regions = await regionModule.listRegions({ currency_code: "rub" })
  const region = regions[0]
  if (!region) {
    logger.warn("[ensure-checkout] Russian region not found, skipping")
    return
  }

  const profiles = await fulfillment.listShippingProfiles({ type: "default" })
  const profile = profiles[0]
  const sets = await fulfillment.listFulfillmentSets({}, { relations: ["service_zones"] })
  const serviceZone = sets.find((s) => s.service_zones?.length)?.service_zones?.[0]
  if (!profile || !serviceZone) {
    logger.warn("[ensure-checkout] Shipping profile or service zone missing, skipping")
    return
  }

  const existingOptions = await fulfillment.listShippingOptions(
    {},
    { relations: ["type"] }
  )
  const hasManagerConfirm = existingOptions.some(
    (opt) => opt.type?.code === "manager_confirm"
  )

  if (hasManagerConfirm) {
    logger.info("[ensure-checkout] Shipping option 'manager_confirm' already exists")
    return
  }

  await createShippingOptionsWorkflow(container).run({
    input: [
      {
        name: "Согласование доставки с менеджером — бесплатно",
        price_type: "flat",
        provider_id: "manual_manual",
        service_zone_id: serviceZone.id,
        shipping_profile_id: profile.id,
        type: {
          label: "Согласование с менеджером",
          description: "Способ и стоимость доставки уточняются менеджером после заказа",
          code: "manager_confirm",
        },
        prices: [
          { currency_code: "rub", amount: 0 },
          { region_id: region.id, amount: 0 },
        ],
        rules: [
          { attribute: "enabled_in_store", value: "true", operator: "eq" },
          { attribute: "is_return", value: "false", operator: "eq" },
        ],
      },
    ],
  })

  logger.info("[ensure-checkout] Created shipping option 'manager_confirm'")
}
