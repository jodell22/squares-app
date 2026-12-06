import Link from "next/link"
import { Mark } from "./mark"
import { ThemeToggle } from "./theme-toggle"

export function SiteHeader({ children }: { children?: React.ReactNode }) {
  return (
    <header className="sticky top-0 z-30 border-b border-border bg-background/85 backdrop-blur-xl">
      <div className="team-band" />
      <div className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-4 py-3">
        <Link href="/" className="flex min-h-11 items-center gap-2.5 text-foreground">
          <Mark />
          <span className="font-heading text-[15px] font-semibold tracking-tight">Scoring Plays</span>
        </Link>
        <div className="flex items-center gap-2">
          <ThemeToggle />
          {children}
        </div>
      </div>
    </header>
  )
}
