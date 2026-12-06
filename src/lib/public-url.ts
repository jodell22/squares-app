/** Absolute origin for share links. Empty when the request host should be used. */
export function publicAppUrl(): string {
  const explicit = process.env.NEXT_PUBLIC_APP_URL?.trim().replace(/\/$/, "")
  if (explicit) return explicit
  const domain = process.env.NEXT_PUBLIC_APP_DOMAIN?.trim()
    .replace(/^https?:\/\//, "")
    .replace(/\/$/, "")
  if (domain) return `https://${domain}`
  return ""
}

export function publicAppDomain(): string {
  const configured = process.env.NEXT_PUBLIC_APP_DOMAIN?.trim()
    .replace(/^https?:\/\//, "")
    .replace(/\/$/, "")
  if (configured) return configured
  const url = process.env.NEXT_PUBLIC_APP_URL?.trim()
  if (!url) return ""
  try {
    return new URL(url).host
  } catch {
    return ""
  }
}

export function boardPath(slug: string): string {
  return `/g/${slug}`
}

export function absoluteBoardUrl(slug: string): string {
  const base = publicAppUrl()
  return base ? `${base}${boardPath(slug)}` : boardPath(slug)
}
