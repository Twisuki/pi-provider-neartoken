/**
 * NearToken catalog: reads the site's pricing payload and expands it into one
 * route per (group, model) pair.
 *
 * The account view (`/api/dsh/device/pricing`, authenticated with the relay
 * key) is preferred because it publishes groups only that account may bill; the
 * public `/api/pricing` is the fallback. The payload fields mirror the official
 * DSH plugin (`dsh-neartoken`): `enable_groups`, `group_refs`, `group_ratio`,
 * `supported_endpoint_types`, plus the optional capacity and wire declarations.
 */

import { REFRESH_TIMEOUT_MS } from "./const.js"

export type NearTokenApiStyle = "chat" | "responses" | "anthropic" | "genai"

export interface NearTokenGroupClient {
  apiStyle?: NearTokenApiStyle
  statefulResponses?: boolean
}

export interface NearTokenRoute {
  /** Catalog route id, `<group>::<model>`. */
  id: string
  /** Display name, `<model> @ <group>`. */
  name: string
  group: string
  /** Site routing reference (`#7`), sent as `x-neartoken-group`. */
  groupRef?: string
  model: string
  /** The group's billing multiplier from `group_ratio`. */
  groupRatio: number
  contextWindow?: number
  maxTokens?: number
  endpoints?: readonly string[]
  input?: readonly string[]
  reasoning?: readonly string[]
  apiStyle?: NearTokenApiStyle
  statefulResponses?: boolean
  modelRatio?: number
  completionRatio?: number
  cacheRatio?: number
  createCacheRatio?: number
}

interface PricingModel {
  model_name: string
  enable_groups: readonly string[]
  contextWindow?: number
  maxTokens?: number
  endpoints?: readonly string[]
  input?: readonly string[]
  reasoning?: readonly string[]
  apiStyle?: NearTokenApiStyle
  statefulResponses?: boolean
  client?: Readonly<Record<string, NearTokenGroupClient>>
  modelRatio?: number
  completionRatio?: number
  cacheRatio?: number
  createCacheRatio?: number
}

interface NearTokenPricing {
  models: readonly PricingModel[]
  groupRatio: Readonly<Record<string, number>>
  groupRefs: Readonly<Record<string, string>>
}

export interface Ratios {
  modelRatios: Record<string, number>
  completionRatios: Record<string, number>
  cacheRatios: Record<string, number>
  createCacheRatios: Record<string, number>
}

export const EMPTY_RATIOS: Ratios = {
  modelRatios: {},
  completionRatios: {},
  cacheRatios: {},
  createCacheRatios: {},
}

export interface CatalogSnapshot {
  routes: readonly NearTokenRoute[]
  ratios: Ratios
}

const GROUP_REF_PATTERN = /^#\d+$/

const API_STYLE_WIRES = new Map<string, NearTokenApiStyle>([
  ["chat", "chat"],
  ["responses", "responses"],
  ["anthropic", "anthropic"],
  ["gemini", "genai"],
])

const PUBLIC_PRICING_PATH = "/api/pricing"
const ACCOUNT_PRICING_PATH = "/api/dsh/device/pricing"
const RATIO_CONFIG_PATH = "/api/ratio_config"

const NON_TEXT = /image|tts|transcribe|asr|embedding|lyria|midjourney|nano-banana|veo|dall-e|^sd\d/i
const CODING_VARIANT = /-c$/i
const CHAT_ENDPOINTS: ReadonlySet<string> = new Set(["openai", "openai-response", "anthropic", "gemini"])

function tokenCount(value: unknown): number | undefined {
  return typeof value === "number" && Number.isSafeInteger(value) && value > 0 ? value : undefined
}

function ratioOf(value: unknown): number | undefined {
  return typeof value === "number" && Number.isFinite(value) && value >= 0 ? value : undefined
}

function endpointTypes(value: unknown): readonly string[] | undefined {
  if (!Array.isArray(value))
    return undefined
  const names = value.filter((entry): entry is string => typeof entry === "string" && entry.length > 0)
  return names.length === 0 ? undefined : names
}

function inputModalities(value: unknown): readonly string[] | undefined {
  if (!Array.isArray(value))
    return undefined
  const names = value.filter((entry): entry is string => entry === "text" || entry === "image" || entry === "audio")
  return names.length === 0 ? undefined : names
}

function reasoningLevelNames(value: unknown): readonly string[] | undefined {
  if (!Array.isArray(value))
    return undefined
  const names = value.filter((entry): entry is string => typeof entry === "string" && entry.length > 0)
  return names.length === 0 ? undefined : names
}

function apiStyleOf(value: unknown): NearTokenApiStyle | undefined {
  return typeof value === "string" ? API_STYLE_WIRES.get(value) : undefined
}

function clientOverrides(value: unknown): Readonly<Record<string, NearTokenGroupClient>> | undefined {
  if (typeof value !== "object" || value === null || Array.isArray(value))
    return undefined
  const overrides: Record<string, NearTokenGroupClient> = {}
  for (const [group, entry] of Object.entries(value as Record<string, unknown>)) {
    if (group.trim().length === 0)
      continue
    if (typeof entry !== "object" || entry === null || Array.isArray(entry))
      continue
    const row = entry as Record<string, unknown>
    const apiStyle = apiStyleOf(row.api_style)
    const statefulResponses = typeof row.responses_stateful === "boolean" ? row.responses_stateful : undefined
    if (apiStyle === undefined && statefulResponses === undefined)
      continue
    overrides[group] = {
      ...apiStyle === undefined ? {} : { apiStyle },
      ...statefulResponses === undefined ? {} : { statefulResponses },
    }
  }
  return Object.keys(overrides).length === 0 ? undefined : overrides
}

export function isChatOffering(model: string, endpoints?: readonly string[]): boolean {
  if (NON_TEXT.test(model) || CODING_VARIANT.test(model))
    return false
  if (endpoints === undefined || endpoints.length === 0)
    return true
  return endpoints.some(endpoint => CHAT_ENDPOINTS.has(endpoint))
}

export function expandRoutes(pricing: NearTokenPricing): readonly NearTokenRoute[] {
  const routes: NearTokenRoute[] = []
  for (const model of pricing.models) {
    for (const group of model.enable_groups) {
      const groupRef = pricing.groupRefs[group]
      const client = model.client?.[group]
      const apiStyle = client?.apiStyle ?? model.apiStyle
      const statefulResponses = (client?.statefulResponses ?? model.statefulResponses) === true ? true : undefined
      routes.push({
        id: `${group}::${model.model_name}`,
        name: `${model.model_name} @ ${group}`,
        group,
        ...groupRef === undefined ? {} : { groupRef },
        model: model.model_name,
        groupRatio: pricing.groupRatio[group] ?? 1,
        ...model.contextWindow === undefined ? {} : { contextWindow: model.contextWindow },
        ...model.maxTokens === undefined ? {} : { maxTokens: model.maxTokens },
        ...model.endpoints === undefined ? {} : { endpoints: model.endpoints },
        ...model.input === undefined ? {} : { input: model.input },
        ...model.reasoning === undefined ? {} : { reasoning: model.reasoning },
        ...apiStyle === undefined ? {} : { apiStyle },
        ...statefulResponses === undefined ? {} : { statefulResponses },
        ...model.modelRatio === undefined ? {} : { modelRatio: model.modelRatio },
        ...model.completionRatio === undefined ? {} : { completionRatio: model.completionRatio },
        ...model.cacheRatio === undefined ? {} : { cacheRatio: model.cacheRatio },
        ...model.createCacheRatio === undefined ? {} : { createCacheRatio: model.createCacheRatio },
      })
    }
  }
  return routes
}

export function parsePricing(value: unknown): NearTokenPricing {
  if (typeof value !== "object" || value === null)
    throw new Error("neartoken: pricing payload is not an object")
  const record = value as Record<string, unknown>
  const models: PricingModel[] = []
  for (const entry of Array.isArray(record.data) ? record.data : []) {
    if (typeof entry !== "object" || entry === null)
      continue
    const row = entry as Record<string, unknown>
    const name = row.model_name
    const groups = row.enable_groups
    if (typeof name !== "string" || !Array.isArray(groups))
      continue
    const contextWindow = tokenCount(row.context_window)
    const maxTokens = tokenCount(row.max_tokens)
    const endpoints = endpointTypes(row.supported_endpoint_types)
    const input = inputModalities(row.input_modalities)
    const reasoning = reasoningLevelNames(row.reasoning_levels)
    const apiStyle = apiStyleOf(row.api_style)
    const statefulResponses = row.responses_stateful === true ? true : undefined
    const client = clientOverrides(row.client_endpoints)
    const modelRatio = ratioOf(row.model_ratio)
    const completionRatio = ratioOf(row.completion_ratio)
    const cacheRatio = ratioOf(row.cache_ratio)
    const createCacheRatio = ratioOf(row.create_cache_ratio)
    models.push({
      model_name: name,
      enable_groups: groups.filter((group): group is string => typeof group === "string"),
      ...contextWindow === undefined ? {} : { contextWindow },
      ...maxTokens === undefined ? {} : { maxTokens },
      ...endpoints === undefined ? {} : { endpoints },
      ...input === undefined ? {} : { input },
      ...reasoning === undefined ? {} : { reasoning },
      ...apiStyle === undefined ? {} : { apiStyle },
      ...statefulResponses === undefined ? {} : { statefulResponses },
      ...client === undefined ? {} : { client },
      ...modelRatio === undefined ? {} : { modelRatio },
      ...completionRatio === undefined ? {} : { completionRatio },
      ...cacheRatio === undefined ? {} : { cacheRatio },
      ...createCacheRatio === undefined ? {} : { createCacheRatio },
    })
  }
  const groupRatio: Record<string, number> = {}
  if (typeof record.group_ratio === "object" && record.group_ratio !== null) {
    for (const [group, value] of Object.entries(record.group_ratio as Record<string, unknown>)) {
      if (typeof value === "number" && Number.isFinite(value))
        groupRatio[group] = value
    }
  }
  const groupRefs: Record<string, string> = {}
  if (typeof record.group_refs === "object" && record.group_refs !== null) {
    for (const [group, value] of Object.entries(record.group_refs as Record<string, unknown>)) {
      if (typeof value === "string" && GROUP_REF_PATTERN.test(value))
        groupRefs[group] = value
    }
  }
  return { models, groupRatio, groupRefs }
}

function refRank(route: NearTokenRoute): number {
  const ref = route.groupRef
  if (ref === undefined || !GROUP_REF_PATTERN.test(ref))
    return Number.POSITIVE_INFINITY
  const id = Number.parseInt(ref.slice(1), 10)
  return Number.isSafeInteger(id) ? id : Number.POSITIVE_INFINITY
}

export function stableCatalogOrder(routes: readonly NearTokenRoute[]): readonly NearTokenRoute[] {
  const byModel = new Map<string, NearTokenRoute[]>()
  for (const route of routes) {
    const listed = byModel.get(route.model)
    if (listed === undefined)
      byModel.set(route.model, [route])
    else
      listed.push(route)
  }
  const ordered: NearTokenRoute[] = []
  for (const listed of byModel.values()) {
    ordered.push(...listed.sort((left, right) => {
      const leftRank = refRank(left)
      const rightRank = refRank(right)
      if (leftRank !== rightRank)
        return leftRank < rightRank ? -1 : 1
      if (left.group === right.group)
        return 0
      return left.group < right.group ? -1 : 1
    }))
  }
  return ordered
}

function asRatioMap(value: unknown): Record<string, number> {
  if (typeof value !== "object" || value === null)
    return {}
  const output: Record<string, number> = {}
  for (const [key, item] of Object.entries(value as Record<string, unknown>)) {
    if (typeof item === "number" && Number.isFinite(item))
      output[key] = item
  }
  return output
}

function parseRatioConfig(json: unknown): Ratios {
  if (typeof json !== "object" || json === null)
    return EMPTY_RATIOS
  const root = json as Record<string, unknown>
  if (root.success === false)
    return EMPTY_RATIOS
  const data = (root.data ?? root) as Record<string, unknown>
  return {
    modelRatios: asRatioMap(data.model_ratio),
    completionRatios: asRatioMap(data.completion_ratio),
    cacheRatios: asRatioMap(data.cache_ratio),
    createCacheRatios: asRatioMap(data.create_cache_ratio),
  }
}

export function findRatio(modelId: string, ratios: Record<string, number>): number | undefined {
  if (modelId in ratios)
    return ratios[modelId]
  const lower = modelId.toLowerCase()
  for (const [key, value] of Object.entries(ratios)) {
    if (key.toLowerCase() === lower)
      return value
  }
  for (const [key, value] of Object.entries(ratios)) {
    if (lower.startsWith(key.toLowerCase()))
      return value
  }
  return undefined
}

async function fetchJson(url: string, headers: Record<string, string>, signal: AbortSignal): Promise<unknown> {
  const response = await fetch(url, { headers, signal })
  if (!response.ok)
    throw new Error(`neartoken: ${new URL(url).pathname} answered ${response.status}`)
  return response.json()
}

async function readPricing(baseUrl: string, apiKey: string | undefined, signal: AbortSignal): Promise<NearTokenPricing> {
  if (apiKey !== undefined && apiKey !== "") {
    try {
      const payload = await fetchJson(
        `${baseUrl}${ACCOUNT_PRICING_PATH}`,
        { accept: "application/json", authorization: `Bearer ${apiKey}` },
        signal,
      )
      return parsePricing(payload)
    }
    catch (error) {
      if (signal.aborted)
        throw error
    }
  }
  const payload = await fetchJson(`${baseUrl}${PUBLIC_PRICING_PATH}`, { accept: "application/json" }, signal)
  return parsePricing(payload)
}

async function readRatios(baseUrl: string, signal: AbortSignal): Promise<Ratios> {
  const payload = await fetchJson(`${baseUrl}${RATIO_CONFIG_PATH}`, { accept: "application/json" }, signal)
  return parseRatioConfig(payload)
}

export async function fetchCatalog(options: {
  baseUrl: string
  apiKey?: string
  signal: AbortSignal
}): Promise<CatalogSnapshot> {
  const baseUrl = options.baseUrl.replace(/\/+$/, "")
  const signal = AbortSignal.any([options.signal, AbortSignal.timeout(REFRESH_TIMEOUT_MS)])
  const pricing = await readPricing(baseUrl, options.apiKey, signal)
  const routes = stableCatalogOrder(expandRoutes(pricing))
    .filter(route => isChatOffering(route.model, route.endpoints))
  const ratios = await readRatios(baseUrl, signal).catch(() => EMPTY_RATIOS)
  return { routes, ratios }
}
