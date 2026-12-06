import { randomBytes, randomInt } from "node:crypto"

export function createId(size = 14): string {
  return randomBytes(size).toString("base64url").replace(/[^a-zA-Z0-9]/g, "").slice(0, size)
}

export function slugify(name: string): string {
  const base = name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 42)
  const suffix = randomBytes(4).toString("hex").slice(0, 6)
  return `${base || "board"}-${suffix}`
}

export function cryptoRandomInt(exclusiveMax: number): number {
  return randomInt(0, exclusiveMax)
}
