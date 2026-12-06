import { SiteHeader } from "@/components/site-header"
import { NewGridForm } from "@/components/new-grid-form"
import { publicAppUrl } from "@/lib/public-url"

export const dynamic = "force-dynamic"

export default function NewGridPage() {
  return (
    <div>
      <SiteHeader />
      <NewGridForm shareBase={publicAppUrl()} />
    </div>
  )
}
