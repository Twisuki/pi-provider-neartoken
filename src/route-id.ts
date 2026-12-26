export function decodeRoute(id: string): { group?: string, model: string } {
  const at = id.lastIndexOf("::")
  if (at <= 0)
    return { model: id }
  return { group: id.slice(0, at), model: id.slice(at + 2) }
}
