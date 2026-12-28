import crypto from "crypto"
import fs from "fs"
import path from "path"

export interface SurveyAnswerItem {
  id: string
  question: string
  answer: string
  note?: string
}

export interface SurveySubmission {
  id: string
  participant_number: number
  created_at: string
  telegram: string
  page_url: string
  answers: SurveyAnswerItem[]
}

export interface SurveyStoreState {
  enabled: boolean
  counter: number
  reset_at: string
  submissions: SurveySubmission[]
}

const MAX_SUBMISSIONS = 5000

function getSurveyFile(): string {
  return process.env.SURVEY_FILE || "/var/lib/apeks/survey.json"
}

export function isSurveyEnvEnabled(): boolean {
  const raw = String(process.env.SURVEY_ENABLED ?? "true").trim().toLowerCase()
  return raw !== "false" && raw !== "0" && raw !== "off"
}

function defaultState(): SurveyStoreState {
  return {
    enabled: true,
    counter: 0,
    reset_at: new Date().toISOString(),
    submissions: [],
  }
}

function readStateUnsafe(): SurveyStoreState {
  const filePath = getSurveyFile()
  try {
    if (!fs.existsSync(filePath)) return defaultState()
    const parsed = JSON.parse(fs.readFileSync(filePath, "utf8"))
    const counter = Number(parsed?.counter)
    return {
      enabled: parsed?.enabled !== false,
      counter: Number.isFinite(counter) && counter >= 0 ? Math.floor(counter) : 0,
      reset_at:
        typeof parsed?.reset_at === "string" && parsed.reset_at
          ? parsed.reset_at
          : new Date().toISOString(),
      submissions: Array.isArray(parsed?.submissions) ? parsed.submissions : [],
    }
  } catch {
    return defaultState()
  }
}

function writeStateAtomic(state: SurveyStoreState): void {
  const filePath = getSurveyFile()
  fs.mkdirSync(path.dirname(filePath), { recursive: true })
  const payload: SurveyStoreState = {
    enabled: Boolean(state.enabled),
    counter: Math.max(0, Math.floor(Number(state.counter) || 0)),
    reset_at: state.reset_at || new Date().toISOString(),
    submissions: Array.isArray(state.submissions)
      ? state.submissions.slice(0, MAX_SUBMISSIONS)
      : [],
  }
  const tmpPath = `${filePath}.${process.pid}.${Date.now()}.tmp`
  fs.writeFileSync(tmpPath, JSON.stringify(payload, null, 2), "utf8")
  fs.renameSync(tmpPath, filePath)
}

/** Public status without any respondent PII (used by storefront survey widget). */
export function getSurveyPublicStatus() {
  const state = readStateUnsafe()
  return {
    enabled: state.enabled && isSurveyEnvEnabled(),
    counter: state.counter,
    reset_at: state.reset_at,
  }
}

/** Full survey store state for the isolated admin panel. */
export function getSurveyAdminState() {
  const state = readStateUnsafe()
  return {
    enabled: state.enabled,
    env_enabled: isSurveyEnvEnabled(),
    effective_enabled: state.enabled && isSurveyEnvEnabled(),
    counter: state.counter,
    reset_at: state.reset_at,
    total_submissions: state.submissions.length,
    submissions: state.submissions,
  }
}

/** Atomically allocates the next sequential participant number and persists the survey response. */
export function createSurveySubmission(input: {
  telegram: string
  pageUrl: string
  answers: SurveyAnswerItem[]
}): { submission: SurveySubmission; resetAt: string } {
  if (!isSurveyEnvEnabled()) {
    throw new Error("SURVEY_DISABLED")
  }
  const state = readStateUnsafe()
  if (!state.enabled) {
    throw new Error("SURVEY_DISABLED")
  }

  const nextNumber = Math.max(0, state.counter) + 1
  const submission: SurveySubmission = {
    id: `survey_${Date.now()}_${crypto.randomBytes(4).toString("hex")}`,
    participant_number: nextNumber,
    created_at: new Date().toISOString(),
    telegram: input.telegram,
    page_url: input.pageUrl,
    answers: input.answers,
  }

  const nextState: SurveyStoreState = {
    enabled: state.enabled,
    counter: nextNumber,
    reset_at: state.reset_at,
    submissions: [submission, ...state.submissions],
  }
  writeStateAtomic(nextState)

  return { submission, resetAt: nextState.reset_at }
}

/** Resets participant counter to 0 (and optionally clears stored test submissions). */
export function resetSurveyState(opts?: {
  clearSubmissions?: boolean
  counter?: number
}): SurveyStoreState {
  const state = readStateUnsafe()
  const nextCounter =
    opts?.counter !== undefined && Number.isFinite(Number(opts.counter)) && Number(opts.counter) >= 0
      ? Math.floor(Number(opts.counter))
      : 0
  const clearSubmissions = opts?.clearSubmissions !== false
  const nextState: SurveyStoreState = {
    enabled: state.enabled,
    counter: nextCounter,
    reset_at: new Date().toISOString(),
    submissions: clearSubmissions ? [] : state.submissions,
  }
  writeStateAtomic(nextState)
  return nextState
}

/** Enables or disables accepting new promo survey submissions cleanly. */
export function setSurveyEnabled(enabled: boolean): SurveyStoreState {
  const state = readStateUnsafe()
  const nextState: SurveyStoreState = {
    ...state,
    enabled: Boolean(enabled),
  }
  writeStateAtomic(nextState)
  return nextState
}

/** Deletes a single survey response entry by ID without resetting the counter. */
export function deleteSurveySubmission(id: string): boolean {
  const state = readStateUnsafe()
  const next = state.submissions.filter((item) => item.id !== id)
  if (next.length === state.submissions.length) return false
  writeStateAtomic({
    ...state,
    submissions: next,
  })
  return true
}
