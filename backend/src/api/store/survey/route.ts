import type { MedusaRequest, MedusaResponse } from "@medusajs/framework/http"
import { ContainerRegistrationKeys } from "@medusajs/framework/utils"
import { sendLeadNotification, type NotificationField } from "../../../lib/notifications"
import {
  createSurveySubmission,
  getSurveyPublicStatus,
  type SurveyAnswerItem,
} from "../../../lib/survey-storage"

const MAX_ANSWERS = 25
const MAX_VALUE_LEN = 1000

export async function GET(_req: MedusaRequest, res: MedusaResponse) {
  res.setHeader("Cache-Control", "no-store")
  return res.json(getSurveyPublicStatus())
}

export async function POST(req: MedusaRequest, res: MedusaResponse) {
  const logger = req.scope.resolve(ContainerRegistrationKeys.LOGGER)

  const status = getSurveyPublicStatus()
  if (!status.enabled) {
    return res.status(410).json({
      message: "Акция завершена. Приём анкет закрыт.",
    })
  }

  try {
    const body = (req.body || {}) as {
      telegram?: unknown
      consent?: unknown
      pageUrl?: unknown
      answers?: Array<{
        id?: unknown
        question?: unknown
        answer?: unknown
        note?: unknown
      }>
    }

    const rawTg = String(body.telegram ?? "").trim().slice(0, 120)
    if (!rawTg) {
      return res.status(400).json({ message: "Укажите ваш никнейм в Telegram." })
    }
    const normalizedTg = rawTg.startsWith("@") ? rawTg : `@${rawTg}`

    if (body.consent !== true) {
      return res.status(400).json({
        message: "Подтвердите согласие на обработку персональных данных.",
      })
    }

    if (!Array.isArray(body.answers) || body.answers.length === 0) {
      return res.status(400).json({ message: "Не заполнены ответы анкеты." })
    }

    const answers: SurveyAnswerItem[] = body.answers
      .slice(0, MAX_ANSWERS)
      .map((item, idx) => ({
        id: String(item?.id || `q_${idx + 1}`).trim().slice(0, 64),
        question: String(item?.question || "").trim().slice(0, 300),
        answer: String(item?.answer || "").trim().slice(0, MAX_VALUE_LEN),
        ...(item?.note && String(item.note).trim()
          ? { note: String(item.note).trim().slice(0, MAX_VALUE_LEN) }
          : {}),
      }))
      .filter((item) => item.question && item.answer)

    if (answers.length === 0) {
      return res.status(400).json({ message: "Не заполнены обязательные ответы анкеты." })
    }

    const pageUrl = String(body.pageUrl || "").trim().slice(0, 500)

    const { submission, resetAt } = createSurveySubmission({
      telegram: normalizedTg,
      pageUrl,
      answers,
    })

    // Best-effort isolated notification: participant number is authoritative even if SMTP/TG relay has a blip.
    try {
      const fields: NotificationField[] = [
        { label: "Порядковый номер участника", value: `№ ${submission.participant_number}` },
        { label: "Никнейм Telegram", value: submission.telegram },
        ...answers.map((a) => ({
          label: a.question,
          value: a.note ? `${a.answer} (${a.note})` : a.answer,
        })),
      ]
      await sendLeadNotification({
        eventType: "promo_survey",
        eventTitle: `Анкета участника № ${submission.participant_number}`,
        formSource: "Акционная анкета (/survey)",
        topic: "Анкета специалиста геодезии",
        pageUrl,
        fields,
      })
    } catch (notifyErr: any) {
      logger.warn(
        `[PromoSurvey] Saved participant #${submission.participant_number} (${submission.id}), notification failed: ${notifyErr?.message || notifyErr}`
      )
    }

    logger.info(
      `[PromoSurvey] Registered participant #${submission.participant_number} id=${submission.id} tg=${submission.telegram}`
    )

    return res.status(201).json({
      ok: true,
      id: submission.id,
      participant_number: submission.participant_number,
      telegram: submission.telegram,
      submitted_at: submission.created_at,
      reset_at: resetAt,
    })
  } catch (error: any) {
    if (error?.message === "SURVEY_DISABLED") {
      return res.status(410).json({ message: "Акция завершена. Приём анкет закрыт." })
    }
    logger.error(`[PromoSurvey] Unexpected error: ${error?.message || error}`)
    return res.status(500).json({ message: "Не удалось сохранить анкету. Попробуйте ещё раз." })
  }
}
