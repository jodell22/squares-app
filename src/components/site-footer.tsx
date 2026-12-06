import Link from "next/link"
import { Mark } from "@/components/mark"
import { publicAppDomain } from "@/lib/public-url"

export function SiteFooter() {
  const domain = publicAppDomain()
  return (
    <footer className="mx-auto flex max-w-6xl flex-wrap items-center gap-x-4 gap-y-1 px-4 py-8 text-sm text-muted-foreground">
      <span className="flex items-center gap-2">
        <Mark className="size-6" />
        <span>Sixth Gear · Scoring Plays{domain ? ` · ${domain}` : ""}</span>
      </span>
      <Link href="/privacy" className="inline-flex min-h-11 items-center underline-offset-4 hover:text-foreground hover:underline">
        Privacy
      </Link>
      <Link href="/terms" className="inline-flex min-h-11 items-center underline-offset-4 hover:text-foreground hover:underline">
        Terms
      </Link>
    </footer>
  )
}
