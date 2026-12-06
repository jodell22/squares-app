export function publicBoardUrl(slug: string, canonicalBase: string): string {
  if (canonicalBase) return `${canonicalBase.replace(/\/$/, "")}/g/${slug}`
  return `/g/${slug}`
}
