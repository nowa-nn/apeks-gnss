import type { MedusaRequest, MedusaResponse } from "@medusajs/framework/http"
import {
  deleteSurveySubmission,
  getSurveyAdminState,
  resetSurveyState,
  setSurveyEnabled,
} from "../../../lib/survey-storage"

export async function GET(_req: MedusaRequest, res: MedusaResponse) {
  res.setHeader("Cache-Control", "no-store")
  return res.json(getSurveyAdminState())
}

export async function POST(req: MedusaRequest, res: MedusaResponse) {
  res.setHeader("Cache-Control", "no-store")
  const body = (req.body || {}) as {
    action?: string
    enabled?: boolean
    clear_submissions?: boolean
    counter?: number
    id?: string
  }

  if (body.action === "reset") {
    resetSurveyState({
      clearSubmissions: body.clear_submissions !== false,
      counter: body.counter,
    })
    return res.json({ ok: true, state: getSurveyAdminState() })
  }

  if (body.action === "toggle") {
    setSurveyEnabled(Boolean(body.enabled))
    return res.json({ ok: true, state: getSurveyAdminState() })
  }

  if (body.action === "delete" && body.id) {
    const deleted = deleteSurveySubmission(String(body.id))
    return res.json({ ok: deleted, state: getSurveyAdminState() })
  }

  return res.status(400).json({ message: "Неизвестное действие для анкеты" })
}

export async function DELETE(_req: MedusaRequest, res: MedusaResponse) {
  res.setHeader("Cache-Control", "no-store")
  resetSurveyState({ clearSubmissions: true, counter: 0 })
  return res.json({ ok: true, state: getSurveyAdminState() })
}
