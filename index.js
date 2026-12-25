/**
 * Host half of the usage header plugin.
 *
 * Reads the Command Code account endpoints with the same credential the
 * existing Command Code provider uses, and reads Google Vertex's project token
 * usage from Cloud Monitoring, then serves small normalized reports on the
 * authenticated /api channel. The browser only ever receives numbers, project
 * labels and reset/dimension names, never an API key, token or service account.
 */
import { createSign } from 'node:crypto'
import { readFile } from 'node:fs/promises'
import { homedir } from 'node:os'
import { join } from 'node:path'

export const name = 'usage-header'
export const inject = ['connection', 'credentials']

const API_PATH = '/api/dsh-usage-header'
const VERTEX_API_PATH = '/api/dsh-usage-header/vertex'
const CHATGPT_API_PATH = '/api/dsh-usage-header/chatgpt'
const CHATGPT_USAGE_URL = 'https://chatgpt.com/backend-api/wham/usage'
const CHATGPT_SUCCESS_CACHE_MS = 60_000
const CHATGPT_ERROR_CACHE_MS = 15_000
const DEFAULT_BASE_URL = 'https://api.commandcode.ai'
const DEFAULT_KEY_ENV = 'COMMANDCODE_API_KEY'
const KEY_ENV_FALLBACKS = ['COMMAND_CODE_API_KEY', 'COMMAND_API_KEY']
const SUCCESS_CACHE_MS = 60_000
const ERROR_CACHE_MS = 10_000
const REQUEST_TIMEOUT_MS = 20_000
const VERTEX_CREDENTIAL_RECORD = 'llm-pi-ai/google-vertex'
const VERTEX_METRIC = 'aiplatform.googleapis.com/publisher/online_serving/token_count'
const VERTEX_SUCCESS_CACHE_MS = 120_000
const VERTEX_ERROR_CACHE_MS = 60_000
const VERTEX_REQUEST_TIMEOUT_MS = 20_000
const GOOGLE_TOKEN_URL = 'https://oauth2.googleapis.com/token'
const GOOGLE_MONITORING_URL = 'https://monitoring.googleapis.com/v3/projects'

const PLAN_CREDITS = {
  'individual-go': 10,
  'individual-go-v1': 10,
  'individual-goat': 70,
  'individual-pro': 30,
  'individual-pro-v1': 80,
  'individual-provider': 15,
  'individual-max': 150,
  'individual-ultra': 300,
  'teams-pro': 40,
}

const PLAN_NAMES = {
  'individual-go': 'Go',
  'individual-go-v1': 'Go',
  'individual-goat': 'GOAT',
  'individual-pro': 'Pro',
  'individual-pro-v1': 'Pro',
  'individual-provider': 'Provider',
  'individual-max': 'Max',
  'individual-ultra': 'Ultra',
  'teams-pro': 'Teams Pro',
}

function num(value, fallback = 0) {
  if (typeof value === 'number' && Number.isFinite(value)) return value
  if (typeof value === 'string' && value.trim() !== '') {
    const parsed = Number(value)
    if (Number.isFinite(parsed)) return parsed
  }
  return fallback
}

function hasNumber(value) {
  if (typeof value === 'number') return Number.isFinite(value)
  if (typeof value === 'string' && value.trim() !== '') return Number.isFinite(Number(value))
  return false
}

function round(value, digits = 2) {
  if (!Number.isFinite(value)) return null
  const factor = 10 ** digits
  return Math.round(value * factor) / factor
}

function epochMs(value) {
  if (hasNumber(value)) {
    const n = Number(value)
    if (n >= 1e11) return n
    if (n >= 1e9) return n * 1000
    return null
  }
  if (typeof value === 'string' && value.trim() !== '') {
    const parsed = Date.parse(value)
    if (Number.isFinite(parsed)) return parsed
  }
  return null
}

function planFor(planId) {
  if (typeof planId !== 'string' || planId.length === 0) return null
  const normalized = planId.toLowerCase().replace(/_/g, '-')
  const key = PLAN_NAMES[normalized] !== undefined
    ? normalized
    : Object.keys(PLAN_NAMES)
        .sort((a, b) => b.length - a.length)
        .find((candidate) => normalized.startsWith(candidate))
  if (key === undefined) return null
  return { id: planId, name: PLAN_NAMES[key], credits: PLAN_CREDITS[key] ?? null }
}

function windowOf(entry) {
  if (entry === null || typeof entry !== 'object') return null
  const cap = num(entry.cap)
  const used = num(entry.used)
  return {
    used: round(used, 4),
    cap,
    percent: cap > 0 ? round(Math.min(100, Math.max(0, (used / cap) * 100)), 1) : null,
    remaining: cap > 0 ? round(Math.max(0, cap - used), 4) : null,
    resetAt: epochMs(entry.resetAt),
    exceeded: entry.exceeded === true,
  }
}

async function readKey(ctx, config) {
  const configured = config.apiKeyEnv
  const names = [
    typeof configured === 'string' && configured.trim() ? configured.trim() : DEFAULT_KEY_ENV,
    ...KEY_ENV_FALLBACKS,
  ]
  for (const ref of [...new Set(names)]) {
    try {
      const hit = await ctx.credentials.resolve(ref)
      if (hit?.value) return hit.value
    } catch {
      /* try the next reference */
    }
  }
  return undefined
}

async function getJson(base, path, key, timeoutMs, signal) {
  const timeout = AbortSignal.timeout(timeoutMs)
  const combined = signal ? AbortSignal.any([signal, timeout]) : timeout
  const response = await fetch(`${base}${path}`, {
    method: 'GET',
    headers: {
      authorization: `Bearer ${key}`,
      accept: 'application/json',
      'x-command-code-version': '1.44.0',
      'x-cli-environment': 'production',
    },
    signal: combined,
  })
  if (!response.ok) {
    const error = new Error(`HTTP ${response.status}`)
    error.status = response.status
    throw error
  }
  return response.json()
}

function normalizeReport({ credits, subscriptions, summary, failures }) {
  const subscription = subscriptions?.data ?? null
  const plan = planFor(subscription?.planId)
  const creditBlock = credits?.credits ?? null
  const limits = credits?.windowLimits ?? null
  const fiveHour = windowOf(limits?.fiveHour)
  const weekly = windowOf(limits?.weekly)

  const remainingKnown = hasNumber(creditBlock?.monthlyCredits)
  const remaining = remainingKnown ? num(creditBlock.monthlyCredits) : null
  const usedFromSummary = hasNumber(summary?.totalMonthlyCredits)
    ? num(summary.totalMonthlyCredits)
    : hasNumber(summary?.totalCredits)
      ? num(summary.totalCredits)
      : null
  const allowance = plan?.credits ?? null

  let total = null
  let used = usedFromSummary
  if (remaining !== null && usedFromSummary !== null) {
    total = allowance !== null ? Math.max(allowance, remaining + usedFromSummary) : remaining + usedFromSummary
  } else if (remaining !== null && allowance !== null) {
    total = Math.max(allowance, remaining)
    used = Math.max(0, total - remaining)
  } else if (allowance !== null && usedFromSummary !== null) {
    total = allowance
    used = usedFromSummary
  }
  const percent = total !== null && total > 0 && used !== null
    ? round(Math.min(100, Math.max(0, (used / total) * 100)), 1)
    : null

  return {
    ok: true,
    fetchedAt: Date.now(),
    plan: plan
      ? { id: plan.id, name: plan.name }
      : { id: subscription?.planId ?? null, name: subscription?.planId ?? null },
    credits: remaining === null && used === null && total === null
      ? null
      : {
          remaining: round(remaining, 4),
          used: round(used, 4),
          total: round(total, 4),
          percent,
          belowThreshold: creditBlock?.belowThreshold === true,
          purchased: round(num(creditBlock?.purchasedCredits), 4),
          free: round(num(creditBlock?.freeCredits), 4),
        },
    windows: {
      limited: limits?.limited === true,
      fiveHour,
      weekly,
    },
    failures,
  }
}

async function readVertexConfig(ctx) {
  let record
  try {
    record = await ctx.credentials.readRecord(VERTEX_CREDENTIAL_RECORD)
  } catch {
    record = undefined
  }
  const stored = record && record.kind === 'api-key' && record.env && typeof record.env === 'object'
    ? record.env
    : {}
  const pick = (...names) => {
    for (const name of names) {
      const values = [stored[name], process.env[name]]
      for (const value of values) {
        if (typeof value === 'string' && value.trim()) return value.trim()
      }
    }
    return undefined
  }
  return {
    project: pick('GOOGLE_CLOUD_PROJECT', 'GCLOUD_PROJECT'),
    location: pick('GOOGLE_CLOUD_LOCATION') || 'global',
    credentialsPath: pick('GOOGLE_APPLICATION_CREDENTIALS'),
  }
}

function gcloudAdcPath() {
  const override = process.env.CLOUDSDK_CONFIG
  return override
    ? join(override, 'application_default_credentials.json')
    : join(homedir(), '.config', 'gcloud', 'application_default_credentials.json')
}

function base64url(value) {
  return Buffer.from(value).toString('base64url')
}

async function googleAccessToken(document) {
  if (document.type === 'service_account') {
    const tokenUrl = typeof document.token_uri === 'string' && document.token_uri
      ? document.token_uri
      : GOOGLE_TOKEN_URL
    const now = Math.floor(Date.now() / 1000)
    const header = base64url(JSON.stringify({ alg: 'RS256', typ: 'JWT' }))
    const claim = base64url(JSON.stringify({
      iss: document.client_email,
      scope: 'https://www.googleapis.com/auth/monitoring.read',
      aud: tokenUrl,
      iat: now,
      exp: now + 3600,
    }))
    const signature = createSign('RSA-SHA256')
      .update(`${header}.${claim}`)
      .sign(document.private_key)
      .toString('base64url')
    const response = await fetch(tokenUrl, {
      method: 'POST',
      headers: { 'content-type': 'application/x-www-form-urlencoded', accept: 'application/json' },
      body: new URLSearchParams({
        grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer',
        assertion: `${header}.${claim}.${signature}`,
      }),
      signal: AbortSignal.timeout(VERTEX_REQUEST_TIMEOUT_MS),
    })
    const body = await response.json().catch(() => null)
    if (!response.ok || !body?.access_token) {
      const error = new Error(`Google token HTTP ${response.status}`)
      error.status = response.status
      throw error
    }
    return body.access_token
  }
  if (document.type === 'authorized_user') {
    const response = await fetch(GOOGLE_TOKEN_URL, {
      method: 'POST',
      headers: { 'content-type': 'application/x-www-form-urlencoded', accept: 'application/json' },
      body: new URLSearchParams({
        grant_type: 'refresh_token',
        client_id: String(document.client_id ?? ''),
        client_secret: String(document.client_secret ?? ''),
        refresh_token: String(document.refresh_token ?? ''),
      }),
      signal: AbortSignal.timeout(VERTEX_REQUEST_TIMEOUT_MS),
    })
    const body = await response.json().catch(() => null)
    if (!response.ok || !body?.access_token) {
      const error = new Error(`Google token HTTP ${response.status}`)
      error.status = response.status
      throw error
    }
    return body.access_token
  }
  throw new Error(`Unsupported Google credential type ${String(document.type ?? 'unknown')}`)
}

function vertexWindows(now, timezoneOffsetMinutes) {
  if (!Number.isFinite(timezoneOffsetMinutes) || Math.abs(timezoneOffsetMinutes) > 14 * 60) {
    return {
      today: {
        start: new Date(now.getFullYear(), now.getMonth(), now.getDate()),
        end: now,
      },
      month: {
        start: new Date(now.getFullYear(), now.getMonth(), 1),
        end: now,
      },
    }
  }
  // Browser Date#getTimezoneOffset is minutes west of local time, so local wall
  // clock fields are now minus that offset. Converting those fields back with
  // Date.UTC gives the browser's midnight as a UTC instant.
  const local = new Date(now.getTime() - timezoneOffsetMinutes * 60_000)
  const day = Date.UTC(local.getUTCFullYear(), local.getUTCMonth(), local.getUTCDate())
  const month = Date.UTC(local.getUTCFullYear(), local.getUTCMonth(), 1)
  return {
    today: {
      start: new Date(day + timezoneOffsetMinutes * 60_000),
      end: now,
    },
    month: {
      start: new Date(month + timezoneOffsetMinutes * 60_000),
      end: now,
    },
  }
}

async function vertexTokens(token, project, start, end) {
  const totals = { input: 0, output: 0, hasData: false }
  let pageToken
  for (let page = 0; page < 20; page += 1) {
    const url = new URL(`${GOOGLE_MONITORING_URL}/${encodeURIComponent(project)}/timeSeries`)
    url.searchParams.set('filter', `metric.type="${VERTEX_METRIC}"`)
    url.searchParams.set('interval.startTime', start.toISOString())
    url.searchParams.set('interval.endTime', end.toISOString())
    url.searchParams.set('aggregation.alignmentPeriod', '3600s')
    url.searchParams.set('aggregation.perSeriesAligner', 'ALIGN_SUM')
    url.searchParams.set('aggregation.crossSeriesReducer', 'REDUCE_SUM')
    url.searchParams.set('aggregation.groupByFields', 'metric.labels.type')
    url.searchParams.set('pageSize', '10000')
    if (pageToken) url.searchParams.set('pageToken', pageToken)
    const response = await fetch(url, {
      headers: { authorization: `Bearer ${token}`, accept: 'application/json' },
      signal: AbortSignal.timeout(VERTEX_REQUEST_TIMEOUT_MS),
    })
    if (!response.ok) {
      const error = new Error(`Google Monitoring HTTP ${response.status}`)
      error.status = response.status
      throw error
    }
    const body = await response.json()
    for (const series of body.timeSeries || []) {
      if (series.points && series.points.length > 0) totals.hasData = true
      const type = series.metric?.labels?.type === 'output' ? 'output' : 'input'
      for (const point of series.points || []) {
        const value = point.value || {}
        const count = Number(value.int64Value ?? value.doubleValue ?? 0)
        if (Number.isFinite(count)) totals[type] += count
      }
    }
    pageToken = body.nextPageToken
    if (!pageToken) break
  }
  return totals
}

async function readVertexCredit() {
  try {
    const config = JSON.parse(await readFile(new URL('./vertex-credit.local.json', import.meta.url), 'utf8'))
    const fields = ['totalKrw', 'usedKrw', 'inputUsdPer1M', 'outputUsdPer1M', 'krwPerUsd']
    if (!fields.every(key => Number.isFinite(config[key]) && config[key] >= 0)) return null
    if (!config.totalKrw || !Number.isFinite(Date.parse(config.baselineAt))) return null
    return config
  } catch {
    return null
  }
}

function estimateCredit(baseline, tokens) {
  if (!baseline) return null
  const addedUsd = (tokens.input * baseline.inputUsdPer1M + tokens.output * baseline.outputUsdPer1M) / 1_000_000
  const addedKrw = Math.round(addedUsd * baseline.krwPerUsd)
  const usedKrw = baseline.usedKrw + addedKrw
  return {
    usedKrw,
    totalKrw: baseline.totalKrw,
    addedKrw,
    percent: Math.min(100, usedKrw / baseline.totalKrw * 100),
    expiresAt: baseline.expiresAt,
  }
}

async function loadVertexUsage(ctx, timezoneOffsetMinutes) {
  const config = await readVertexConfig(ctx)
  const candidates = []
  if (config.credentialsPath) candidates.push(config.credentialsPath)
  const adcPath = gcloudAdcPath()
  if (!candidates.includes(adcPath)) candidates.push(adcPath)

  let permissionSeen = false
  let authSeen = false
  let lastError = null
  let readable = 0
  for (const path of candidates) {
    let document
    try {
      document = JSON.parse(await readFile(path, 'utf8'))
    } catch (error) {
      lastError = error
      continue
    }
    readable += 1
    const project = config.project || document.project_id || document.quota_project_id
    if (!project) {
      lastError = new Error('No Google Cloud project is configured for Vertex')
      continue
    }
    let token
    try {
      token = await googleAccessToken(document)
    } catch (error) {
      if (error?.status === 403 || error?.status === 401) authSeen = true
      lastError = error
      continue
    }
    const now = new Date()
    const windows = vertexWindows(now, timezoneOffsetMinutes)
    const baseline = await readVertexCredit()
    const baselineStart = baseline && new Date(baseline.baselineAt)
    try {
      const [today, month, sinceBaseline] = await Promise.all([
        vertexTokens(token, project, windows.today.start, windows.today.end),
        vertexTokens(token, project, windows.month.start, windows.month.end),
        baseline && now > baselineStart
          ? vertexTokens(token, project, baselineStart, now)
          : Promise.resolve({ input: 0, output: 0, hasData: false }),
      ])
      const withTotal = (window) => ({
        input: window.input,
        output: window.output,
        total: window.input + window.output,
      })
      return {
        ok: true,
        fetchedAt: Date.now(),
        project,
        location: config.location,
        hasData: today.hasData || month.hasData,
        today: withTotal(today),
        month: withTotal(month),
        credit: estimateCredit(baseline, sinceBaseline),
      }
    } catch (error) {
      if (error?.status === 403 || error?.status === 401) permissionSeen = true
      else if (error?.status === 404) lastError = error
      else lastError = error
    }
  }
  if (permissionSeen) {
    return {
      ok: false,
      code: 'permission',
      fetchedAt: Date.now(),
      project: config.project ?? null,
      location: config.location,
      error: 'Google Cloud Monitoring read permission is required.',
    }
  }
  if (readable === 0) {
    return {
      ok: false,
      code: 'no-credential',
      fetchedAt: Date.now(),
      project: config.project ?? null,
      location: config.location,
      error: 'No readable Vertex credentials were found.',
    }
  }
  return {
    ok: false,
    code: authSeen ? 'permission' : 'fetch-failed',
    fetchedAt: Date.now(),
    project: config.project ?? null,
    location: config.location,
    error: lastError?.message ?? 'Vertex usage is unavailable.',
  }
}

async function loadChatgptUsage(ctx) {
  const record = await ctx.credentials.readRecord('llm-pi-ai/openai-codex')
  const grant = record?.kind === 'grant' ? record.payload : null
  let source = 'dsh'
  let token = grant?.access
  let accountId = grant?.accountId
  // DSH refreshes OAuth during model use. The header never rotates credentials.
  if (!token || (grant.expires && grant.expires <= Date.now())) {
    let cli
    try {
      const authPath = join(homedir(), '.codex', 'auth.json')
      cli = JSON.parse(await readFile(authPath, 'utf8'))?.tokens
    } catch { /* Codex CLI login is optional. */ }
    if (cli?.access_token && (!record || (accountId && accountId === cli.account_id))) {
      source = 'codex-cli'
      token = cli.access_token
      accountId = cli.account_id
    }
  }
  if (!token) {
    return {
      ok: false,
      code: 'no-credential',
      fetchedAt: Date.now(),
      error: 'Codex access token is missing.',
    }
  }
  try {
    const headers = {
      authorization: `Bearer ${token}`,
      accept: 'application/json',
      'user-agent': 'codex-cli/0.1.0',
    }
    if (accountId) headers['chatgpt-account-id'] = accountId
    const response = await fetch(CHATGPT_USAGE_URL, {
      headers,
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    })
    if (response.status === 401 || response.status === 403) {
      return {
        ok: false,
        code: 'login-required',
        fetchedAt: Date.now(),
        error: `ChatGPT HTTP ${response.status}`,
      }
    }
    if (!response.ok) {
      return {
        ok: false,
        code: 'fetch-failed',
        fetchedAt: Date.now(),
        error: `ChatGPT HTTP ${response.status}`,
      }
    }
    const body = await response.json()
    const rate = body?.rate_limit || {}
    const normalizeWindow = (win) => {
      if (!win || typeof win !== 'object') return null
      if (!hasNumber(win.used_percent)) return null
      const usedPercent = Number(win.used_percent)
      return {
        usedPercent,
        limitWindowSeconds: Number(win.limit_window_seconds) || null,
        resetAfterSeconds: hasNumber(win.reset_after_seconds)
          ? Number(win.reset_after_seconds)
          : null,
        resetAt: Number(win.reset_at) > 0 ? epochMs(win.reset_at) : null,
      }
    }
    return {
      ok: true,
      fetchedAt: Date.now(),
      source,
      plan: typeof body?.plan_type === 'string' ? body.plan_type : null,
      primary: normalizeWindow(rate.primary_window),
      secondary: normalizeWindow(rate.secondary_window),
      allowed: rate.allowed !== false,
      limitReached: rate.limit_reached === true,
    }
  } catch (error) {
    return {
      ok: false,
      code: 'fetch-failed',
      fetchedAt: Date.now(),
      error: String(error?.message ?? error),
    }
  }
}

export function apply(ctx, rawConfig = {}) {
  const config = rawConfig && typeof rawConfig === 'object' ? rawConfig : {}
  const baseURL = (typeof config.baseURL === 'string' && config.baseURL.trim()
    ? config.baseURL.trim()
    : DEFAULT_BASE_URL).replace(/\/+$/, '')
  const timeoutMs = Number.isFinite(Number(config.timeoutMs)) && Number(config.timeoutMs) > 0
    ? Math.max(1000, Number(config.timeoutMs))
    : REQUEST_TIMEOUT_MS

  let cache = { key: '', at: 0, data: null }
  let inflight = null

  const load = async (force, signal) => {
    const key = await readKey(ctx, config)
    if (key === undefined) {
      const data = {
        ok: false,
        code: 'no-key',
        fetchedAt: Date.now(),
        error: 'No Command Code API key is available.',
      }
      cache = { key: '', at: Date.now(), data }
      return data
    }
    const now = Date.now()
    if (!force && cache.key === key && cache.data && now - cache.at < (cache.data.ok ? SUCCESS_CACHE_MS : ERROR_CACHE_MS)) {
      return cache.data
    }
    if (inflight !== null && !force) return inflight

    const request = (async () => {
      const failures = []
      const call = (path) => getJson(baseURL, path, key, timeoutMs, signal).catch((error) => {
        failures.push(`${path}: ${error?.message ?? String(error)}`)
        return null
      })
      const [creditsResult, subscriptionsResult, summaryResult] = await Promise.allSettled([
        call('/alpha/billing/credits'),
        call('/alpha/billing/subscriptions'),
        call('/alpha/usage/summary'),
      ])
      const credits = creditsResult.status === 'fulfilled' ? creditsResult.value : null
      const subscriptions = subscriptionsResult.status === 'fulfilled' ? subscriptionsResult.value : null
      const summary = summaryResult.status === 'fulfilled' ? summaryResult.value : null
      if (credits === null) {
        const unauthorized = failures.some((line) => /\b(401|403)\b/.test(line))
        const data = {
          ok: false,
          code: unauthorized ? 'auth' : 'fetch-failed',
          fetchedAt: Date.now(),
          error: failures.join('; ') || 'Command Code usage is unavailable.',
        }
        cache = { key, at: Date.now(), data }
        return data
      }
      const data = normalizeReport({ credits, subscriptions, summary, failures })
      cache = { key, at: Date.now(), data }
      return data
    })()
    inflight = request
    try {
      return await request
    } finally {
      if (inflight === request) inflight = null
    }
  }

  ctx.effect(() => {
    const unregister = ctx.connection.fetch.register({
      path: API_PATH,
      methods: ['GET'],
      requestBody: 'buffered',
      fetch: async (request) => {
        const url = new URL(request.url)
        const force = url.searchParams.get('refresh') === '1'
        try {
          const data = await load(force, request.signal)
          return new Response(JSON.stringify(data), {
            status: 200,
            headers: {
              'content-type': 'application/json; charset=utf-8',
              'cache-control': 'no-store',
            },
          })
        } catch (error) {
          return new Response(JSON.stringify({
            ok: false,
            code: 'internal',
            fetchedAt: Date.now(),
            error: String(error?.message ?? error),
          }), {
            status: 200,
            headers: {
              'content-type': 'application/json; charset=utf-8',
              'cache-control': 'no-store',
            },
          })
        }
      },
    })
    return () => unregister()
  }, 'dsh-usage-header: authenticated fetch route')

  let vertexCache = { key: '', at: 0, data: null }
  let vertexInflight = null
  const loadVertex = async (force, timezoneOffsetMinutes) => {
    const key = Number.isFinite(timezoneOffsetMinutes) ? String(timezoneOffsetMinutes) : ''
    const now = Date.now()
    if (!force && vertexCache.key === key && vertexCache.data && now - vertexCache.at < (vertexCache.data.ok ? VERTEX_SUCCESS_CACHE_MS : VERTEX_ERROR_CACHE_MS)) {
      return vertexCache.data
    }
    if (vertexInflight !== null && !force) return vertexInflight
    const request = loadVertexUsage(ctx, timezoneOffsetMinutes).then((data) => {
      vertexCache = { key, at: Date.now(), data }
      return data
    })
    vertexInflight = request
    try {
      return await request
    } finally {
      if (vertexInflight === request) vertexInflight = null
    }
  }

  ctx.effect(() => {
    const unregister = ctx.connection.fetch.register({
      path: VERTEX_API_PATH,
      methods: ['GET'],
      requestBody: 'buffered',
      fetch: async (request) => {
        const url = new URL(request.url)
        const force = url.searchParams.get('refresh') === '1'
        const timezoneParam = url.searchParams.get('tz')
        const timezoneOffsetMinutes = timezoneParam === null || timezoneParam === ''
          ? undefined
          : Number(timezoneParam)
        try {
          const data = await loadVertex(force, Number.isFinite(timezoneOffsetMinutes) ? timezoneOffsetMinutes : undefined)
          return new Response(JSON.stringify(data), {
            status: 200,
            headers: {
              'content-type': 'application/json; charset=utf-8',
              'cache-control': 'no-store',
            },
          })
        } catch (error) {
          return new Response(JSON.stringify({
            ok: false,
            code: 'internal',
            fetchedAt: Date.now(),
            error: String(error?.message ?? error),
          }), {
            status: 200,
            headers: {
              'content-type': 'application/json; charset=utf-8',
              'cache-control': 'no-store',
            },
          })
        }
      },
    })
    return () => unregister()
  }, 'dsh-usage-header: vertex fetch route')

  let chatgptCache = { at: 0, data: null }
  let chatgptInflight = null
  const loadChatgpt = async (force) => {
    const now = Date.now()
    if (!force && chatgptCache.data && now - chatgptCache.at < (chatgptCache.data.ok ? CHATGPT_SUCCESS_CACHE_MS : CHATGPT_ERROR_CACHE_MS)) {
      return chatgptCache.data
    }
    if (chatgptInflight !== null && !force) return chatgptInflight
    const request = loadChatgptUsage(ctx).then((data) => {
      chatgptCache = { at: Date.now(), data }
      return data
    })
    chatgptInflight = request
    try {
      return await request
    } finally {
      if (chatgptInflight === request) chatgptInflight = null
    }
  }

  ctx.effect(() => {
    const unregister = ctx.connection.fetch.register({
      path: CHATGPT_API_PATH,
      methods: ['GET'],
      requestBody: 'buffered',
      fetch: async (request) => {
        const url = new URL(request.url)
        const force = url.searchParams.get('refresh') === '1'
        try {
          const data = await loadChatgpt(force)
          return new Response(JSON.stringify(data), {
            status: 200,
            headers: {
              'content-type': 'application/json; charset=utf-8',
              'cache-control': 'no-store',
            },
          })
        } catch (error) {
          return new Response(JSON.stringify({
            ok: false,
            code: 'internal',
            fetchedAt: Date.now(),
            error: String(error?.message ?? error),
          }), {
            status: 200,
            headers: {
              'content-type': 'application/json; charset=utf-8',
              'cache-control': 'no-store',
            },
          })
        }
      },
    })
    return () => unregister()
  }, 'dsh-usage-header: chatgpt fetch route')
}
