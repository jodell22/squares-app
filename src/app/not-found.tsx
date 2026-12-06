import Link from "next/link"
import { SiteHeader } from "@/components/site-header"

export default function NotFound() {
  return (
    <div>
      <SiteHeader />
      <main className="mx-auto max-w-lg px-4 py-16">
        <h1 className="font-heading text-4xl">That board isn’t here.</h1>
        <p className="mt-2 text-sm text-muted-foreground">Check the link, or ask the host to send it again.</p>
        <Link href="/" className="mt-4 inline-block text-sm underline">
          Back home
        </Link>
      </main>
    </div>
  )
}
