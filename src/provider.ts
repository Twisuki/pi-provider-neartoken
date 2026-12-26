import type { Provider } from "@earendil-works/pi-ai"
import type { ExtensionAPI } from "@earendil-works/pi-coding-agent"
import type { NearTokenApi } from "./model.js"
import { anthropicMessagesApi, createProvider, envApiKeyAuth, googleGenerativeAIApi, openAICompletionsApi, openAIResponsesApi } from "@earendil-works/pi-ai/compat"
import { fetchCatalog } from "./catalog.js"
import { readConfig } from "./config.js"
import { NEARTOKEN_API_KEY_ENV, NEARTOKEN_BASE_URL, PROVIDER_ID_PREFIX, PROVIDER_NAME_PREFIX } from "./const.js"
import { buildModels } from "./model.js"

function credentialKey(credential: { type?: string, key?: string } | undefined): string | undefined {
  return credential?.type === "api_key" && credential.key ? credential.key : undefined
}

export function buildProvider(id: string, baseUrl: string = NEARTOKEN_BASE_URL): Provider<NearTokenApi> {
  const normalized = baseUrl.replace(/\/+$/, "")
  return createProvider<NearTokenApi>({
    id,
    name: `${PROVIDER_NAME_PREFIX}${id.startsWith(PROVIDER_ID_PREFIX) ? id.slice(PROVIDER_ID_PREFIX.length) : id}`,
    baseUrl: normalized,
    auth: {
      apiKey: envApiKeyAuth("NearToken API key", [NEARTOKEN_API_KEY_ENV]),
    },
    models: [],
    api: {
      "anthropic-messages": anthropicMessagesApi(),
      "openai-completions": openAICompletionsApi(),
      "openai-responses": openAIResponsesApi(),
      "google-generative-ai": googleGenerativeAIApi(),
    },
    fetchModels: async (context) => {
      const siteBase = context.baseUrl ?? normalized
      const catalog = await fetchCatalog({
        baseUrl: siteBase,
        apiKey: credentialKey(context.credential),
        signal: context.signal,
      })
      return buildModels({ provider: id, baseUrl: siteBase, catalog })
    },
  })
}

export function restoreProviders(pi: ExtensionAPI): void {
  const config = readConfig()
  if (!config)
    return
  for (const [id, entry] of Object.entries(config.providers)) {
    try {
      pi.registerProvider(buildProvider(id, entry.baseUrl))
    }
    catch {}
  }
}
