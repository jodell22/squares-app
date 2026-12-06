export function normalizeHex(value: string | null | undefined): string | null {
  if (!value) return null
  const hex = value.trim().replace(/^#/, "")
  if (!/^[0-9a-fA-F]{6}$/.test(hex)) return null
  return `#${hex.toLowerCase()}`
}

export function readableOn(hex: string): string {
  const raw = hex.replace("#", "")
  const red = Number.parseInt(raw.slice(0, 2), 16)
  const green = Number.parseInt(raw.slice(2, 4), 16)
  const blue = Number.parseInt(raw.slice(4, 6), 16)
  const luminance = (0.299 * red + 0.587 * green + 0.114 * blue) / 255
  return luminance > 0.62 ? "#07110c" : "#f4f7fb"
}

export function teamPaint(color: string | null | undefined, fallback: string): { background: string; text: string } {
  const background = normalizeHex(color) ?? fallback
  return { background, text: readableOn(background) }
}
