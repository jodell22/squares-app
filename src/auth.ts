import NextAuth from "next-auth"
import Google from "next-auth/providers/google"
import { googleCredentials, setSessionCookie, upsertGoogleUser } from "@/lib/auth"

const google = googleCredentials()

export const { handlers, auth, signIn } = NextAuth({
  trustHost: true,
  secret: process.env.AUTH_SECRET,
  providers: google.configured
    ? [Google({ clientId: google.clientId, clientSecret: google.clientSecret })]
    : [],
  pages: {
    signIn: "/login",
    error: "/login",
  },
  callbacks: {
    async signIn({ account, profile }) {
      if (account?.provider !== "google") return true
      const email = profile?.email
      if (!email || !account.providerAccountId) return false
      const picture = profile && "picture" in profile && typeof profile.picture === "string" ? profile.picture : null
      const user = await upsertGoogleUser({
        sub: account.providerAccountId,
        email,
        name: profile?.name || email,
        image: picture,
      })
      await setSessionCookie(user.id, user.role)
      return true
    },
  },
})
