import type { ExtensionAPI, ExtensionContext } from "@earendil-works/pi-coding-agent"
import { CLIENT_HEADER, SESSION_HEADER } from "./const.js"
import { decodeRoute } from "./route-id.js"

const HEADER_VALUE = /^[\x20-\x7E]{1,200}$/

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value)
}

function isNearTokenModel(ctx: ExtensionContext): boolean {
  const model = ctx.model
  if (model === undefined)
    return false
  return model.headers?.[CLIENT_HEADER] !== undefined
}

export function registerHooks(pi: ExtensionAPI): void {
  pi.on("before_provider_headers", (event, ctx) => {
    if (!isNearTokenModel(ctx))
      return
    const sessionId = ctx.sessionManager.getSessionId()
    if (HEADER_VALUE.test(sessionId))
      event.headers[SESSION_HEADER] = sessionId
  })

  pi.on("before_provider_request", (event, ctx) => {
    if (!isNearTokenModel(ctx))
      return
    const payload = event.payload
    if (!isRecord(payload))
      return
    const next: Record<string, unknown> = { ...payload }
    const model = ctx.model
    if (model !== undefined) {
      if (payload.model !== model.id)
        return
      const bare = decodeRoute(model.id).model
      if (bare !== model.id)
        next.model = bare
      const sessionId = ctx.sessionManager.getSessionId()
      if (sessionId !== "") {
        if (model.api === "openai-completions" || model.api === "openai-responses") {
          next.prompt_cache_key = sessionId
        }
        else if (model.api === "anthropic-messages") {
          next.metadata = {
            ...(isRecord(next.metadata) ? next.metadata : {}),
            user_id: sessionId,
          }
        }
      }
    }
    return next
  })
}
