import Link from "next/link"
import { SignOut } from "@/components/sign-out"
import { buttonVariants } from "@/components/ui/button"
import { getCurrentUser } from "@/lib/auth"

export async function AccountMenu({ nextPath }: { nextPath: string }) {
  const user = await getCurrentUser()
  if (!user) {
    return (
      <Link href={`/login?callbackUrl=${encodeURIComponent(nextPath)}`} className={buttonVariants({ className: "h-10 px-4" })}>
        Sign in
      </Link>
    )
  }
  return (
    <div className="flex items-center gap-2">
      <Link href="/host" className={buttonVariants({ variant: "outline", className: "h-9" })}>
        Boards
      </Link>
      <span className="hidden max-w-32 truncate text-sm sm:inline">{user.name}</span>
      <SignOut />
    </div>
  )
}
