import type { ExtensionAPI } from "@earendil-works/pi-coding-agent"
import { emptyConfig, readConfig, writeConfig } from "./config.js"
import { COMMAND_ADD, COMMAND_LIST, COMMAND_REMOVE, NEARTOKEN_BASE_URL, PROVIDER_ID_PREFIX, REACHABILITY_TIMEOUT_MS } from "./const.js"
import { buildProvider } from "./provider.js"
import { checkReachable, hasCredential } from "./utils.js"

function normalizeId(name: string): string {
  const bare = name.startsWith(PROVIDER_ID_PREFIX) ? name.slice(PROVIDER_ID_PREFIX.length) : name
  return `${PROVIDER_ID_PREFIX}${bare}`
}

function registerAddCommand(pi: ExtensionAPI): void {
  pi.registerCommand(COMMAND_ADD, {
    description: "Add a NearToken provider (id is prefixed with nt-).",
    handler: async (args, ctx) => {
      const [rawName = "", rawBaseUrl = ""] = args.trim().split(/\s+/)
      const name = rawName || await ctx.ui.input("Provider name:", "demo")
      if (!name)
        return
      const id = normalizeId(name)
      const baseUrl = (rawBaseUrl || NEARTOKEN_BASE_URL).replace(/\/+$/, "")

      const existing = readConfig()
      if (existing && existing.providers[id]) {
        ctx.ui.notify(`Provider "${id}" already exists.`, "error")
        return
      }

      const reach = await checkReachable(baseUrl, REACHABILITY_TIMEOUT_MS)
      if (!reach.ok)
        ctx.ui.notify(`Reachability warning: ${reach.error} (continuing anyway)`, "warning")

      try {
        pi.registerProvider(buildProvider(id, baseUrl))
      }
      catch (err) {
        ctx.ui.notify(`Failed to build provider: ${err instanceof Error ? err.message : String(err)}`, "error")
        return
      }

      const config = readConfig() ?? emptyConfig()
      config.providers[id] = { baseUrl }
      writeConfig(config)

      ctx.ui.notify(`Provider "${id}" added. Run /login ${id} to authenticate.`, "info")
    },
  })
}

function registerRemoveCommand(pi: ExtensionAPI): void {
  pi.registerCommand(COMMAND_REMOVE, {
    description: "Remove a NearToken provider.",
    handler: async (args, ctx) => {
      const id = args.trim()
      if (!id) {
        ctx.ui.notify(`Usage: /${COMMAND_REMOVE} <id>`, "warning")
        return
      }

      if (hasCredential(id)) {
        ctx.ui.notify(`Provider "${id}" has a stored credential. Run /logout first.`, "error")
        return
      }

      const config = readConfig()
      if (!config || !config.providers[id]) {
        ctx.ui.notify(`Provider "${id}" not found.`, "error")
        return
      }

      delete config.providers[id]
      writeConfig(config)
      pi.unregisterProvider(id)

      ctx.ui.notify(`Provider "${id}" removed.`, "info")
    },
  })
}

function registerListCommand(pi: ExtensionAPI): void {
  pi.registerCommand(COMMAND_LIST, {
    description: "List added NearToken providers with their current status.",
    handler: async (_args, ctx) => {
      const config = readConfig()
      const entries = config ? Object.entries(config.providers) : []
      if (entries.length === 0) {
        ctx.ui.notify(`No NearToken providers configured. Run /${COMMAND_ADD} to add one.`, "info")
        return
      }

      const lines = entries.map(([id, entry]) => {
        const auth = hasCredential(id) ? "auth: true" : "auth: false"
        return `${id} | ${entry.baseUrl} | ${auth}`
      })
      ctx.ui.notify(`NearToken providers (${entries.length}):\n${lines.join("\n")}`, "info")
    },
  })
}

export function registerCommands(pi: ExtensionAPI): void {
  registerAddCommand(pi)
  registerRemoveCommand(pi)
  registerListCommand(pi)
}
