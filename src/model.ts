import type { Model, ModelInputModality, ThinkingLevelMap } from "@earendil-works/pi-ai"
import type { CatalogSnapshot, NearTokenApiStyle, NearTokenRoute } from "./catalog.js"
import { createRequire } from "node:module"
import { findRatio } from "./catalog.js"
import { CLIENT_HEADER, DEFAULT_CONTEXT_WINDOW, DEFAULT_MAX_TOKENS, GROUP_HEADER } from "./const.js"

export type NearTokenApi = "anthropic-messages" | "openai-completions" | "openai-responses" | "google-generative-ai"

type WireProtocol = "chat" | "anthropic" | "genai" | "responses"

const { version } = createRequire(import.meta.url)("../package.json") as { version: string }

const CLIENT_VALUE = `pi-provider-neartoken/${version}`

const GROUP_REF_PATTERN = /^#\d+$/

const ANTHROPIC_PREFIXES = ["claude", "anthropic"]
const GENAI_PREFIXES = ["gemini", "gemma", "google/"]
const RESPONSES_PREFIXES = ["gpt", "chatgpt", "codex", "o1", "o3", "o4"]
const VENDOR_PREFIX = /^(?:[a-z\d-]+\/)+/

const WIRE_APIS: Readonly<Record<WireProtocol, NearTokenApi>> = {
  chat: "openai-completions",
  anthropic: "anthropic-messages",
  genai: "google-generative-ai",
  responses: "openai-responses",
}

const PI_THINKING_LEVELS = ["minimal", "low", "medium", "high", "xhigh", "max"] as const

const QUOTA_PER_USD = 500_000
const TOKENS_PER_COST = 1_000_000

const CHAT_COMPAT = {
  supportsStore: false,
  supportsDeveloperRole: false,
  supportsReasoningEffort: true,
  maxTokensField: "max_tokens",
  thinkingFormat: "openai",
  supportsLongCacheRetention: false,
  sendSessionAffinityHeaders: false,
} as const

const ANTHROPIC_COMPAT = {
  forceAdaptiveThinking: true,
} as const

function wireByName(model: string): WireProtocol {
  const name = model.trim().toLowerCase().replace(VENDOR_PREFIX, "")
  if (ANTHROPIC_PREFIXES.some(prefix => name.startsWith(prefix)))
    return "anthropic"
  if (GENAI_PREFIXES.some(prefix => name.startsWith(prefix)))
    return "genai"
  if (RESPONSES_PREFIXES.some(prefix => name.startsWith(prefix)))
    return "responses"
  return "chat"
}

function wireFor(model: string, declared: NearTokenApiStyle | undefined): WireProtocol {
  return declared ?? wireByName(model)
}

function apiBaseUrl(siteBase: string, api: NearTokenApi): string {
  switch (api) {
    case "openai-completions":
    case "openai-responses":
      return `${siteBase}/v1`
    case "google-generative-ai":
      return `${siteBase}/v1beta`
    default:
      return siteBase
  }
}

function modalitiesOf(reported: readonly string[] | undefined): ModelInputModality[] {
  const modalities = (reported ?? []).filter(
    (modality): modality is ModelInputModality => modality === "text" || modality === "image",
  )
  return modalities.length === 0 ? ["text"] : modalities
}

function thinkingMapOf(api: NearTokenApi, levels: readonly string[]): ThinkingLevelMap {
  const declared = new Set(levels)
  const map: ThinkingLevelMap = {}
  for (const level of PI_THINKING_LEVELS) {
    if (!declared.has(level)) {
      map[level] = null
      continue
    }
    if (api === "anthropic-messages" && level === "minimal") {
      map[level] = "low"
      continue
    }
    if (api === "google-generative-ai" && (level === "xhigh" || level === "max")) {
      map[level] = "high"
      continue
    }
    map[level] = level
  }
  return map
}

function costOf(route: NearTokenRoute, ratios: CatalogSnapshot["ratios"]): { input: number, output: number, cacheRead: number, cacheWrite: number } {
  const modelRate = route.modelRatio ?? findRatio(route.model, ratios.modelRatios) ?? 0
  const completionRate = route.completionRatio ?? findRatio(route.model, ratios.completionRatios) ?? 1
  const cacheRate = route.cacheRatio ?? findRatio(route.model, ratios.cacheRatios) ?? 0
  const createCacheRate = route.createCacheRatio ?? findRatio(route.model, ratios.createCacheRatios) ?? 0
  const factor = route.groupRatio * (TOKENS_PER_COST / QUOTA_PER_USD)
  return {
    input: modelRate * factor,
    output: modelRate * completionRate * factor,
    cacheRead: modelRate * cacheRate * factor,
    cacheWrite: modelRate * createCacheRate * factor,
  }
}

function buildModel(
  provider: string,
  siteBase: string,
  route: NearTokenRoute,
  ratios: CatalogSnapshot["ratios"],
): Model<NearTokenApi> {
  const api = WIRE_APIS[wireFor(route.model, route.apiStyle)]
  const headers: Record<string, string> = { [CLIENT_HEADER]: CLIENT_VALUE }
  if (route.groupRef !== undefined && GROUP_REF_PATTERN.test(route.groupRef))
    headers[GROUP_HEADER] = route.groupRef
  const levels = route.reasoning ?? []
  const compat = api === "openai-completions"
    ? CHAT_COMPAT
    : api === "anthropic-messages"
      ? ANTHROPIC_COMPAT
      : undefined
  return {
    id: route.id,
    name: route.name,
    api,
    provider,
    baseUrl: apiBaseUrl(siteBase, api),
    input: modalitiesOf(route.input),
    cost: costOf(route, ratios),
    contextWindow: route.contextWindow ?? DEFAULT_CONTEXT_WINDOW,
    maxTokens: route.maxTokens ?? DEFAULT_MAX_TOKENS,
    reasoning: levels.length > 0,
    ...levels.length === 0 ? {} : { thinkingLevelMap: thinkingMapOf(api, levels) },
    headers,
    ...compat === undefined ? {} : { compat },
  } as Model<NearTokenApi>
}

export function buildModels(params: {
  provider: string
  baseUrl: string
  catalog: CatalogSnapshot
}): Model<NearTokenApi>[] {
  const baseUrl = params.baseUrl.replace(/\/+$/, "")
  return params.catalog.routes.map(route => buildModel(params.provider, baseUrl, route, params.catalog.ratios))
}
