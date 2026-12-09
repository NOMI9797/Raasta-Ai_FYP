/* global globalThis */
import GoogleProvider from "next-auth/providers/google";
import EmailProvider from "next-auth/providers/email";
import CredentialsProvider from "next-auth/providers/credentials";
import { compare, hash } from "bcryptjs";
import { db } from "@/libs/db";
import { users } from "@/libs/schema";
import { eq, sql } from "drizzle-orm";
import config from "@/config";

// The jwt callback runs on every request that reads the session (each API call), and it re-read the
// user's role, modes and name: one database round trip each time, about 0.3 s to the cloud database.
// Keep the answer for a short time per user id. Routes that change a user call forgetCachedUsers()
// (libs/auth-middleware.js), which clears this too. Kept on globalThis: Next dev builds each route as
// its own module instance, and a clear must reach all of them.
const CLAIMS_CACHE_MS = 30 * 1000;
const claimsCache = (globalThis.__raastaClaimsCache ??= new Map()); // user id -> { claims, at }

export function forgetCachedClaims() {
  claimsCache.clear();
}

async function userClaims(userId) {
  const hit = claimsCache.get(userId);
  if (hit && Date.now() - hit.at < CLAIMS_CACHE_MS) return hit.claims;
  const [row] = await db
    .select({ role: users.role, modes: users.modes, name: users.name, hasPassword: sql`${users.password} is not null` })
    .from(users)
    .where(eq(users.id, userId));
  const claims = row || null;
  claimsCache.set(userId, { claims, at: Date.now() });
  return claims;
}

export const authOptions = {
  // Set any random key in .env.local
  secret: process.env.NEXTAUTH_SECRET,
  providers: [
    GoogleProvider({
      // Follow the "Login with Google" tutorial to get your credentials
      clientId: process.env.GOOGLE_ID,
      clientSecret: process.env.GOOGLE_SECRET,
      async profile(profile) {
        return {
          id: profile.sub,
          name: profile.given_name ? profile.given_name : profile.name,
          email: profile.email,
          image: profile.picture,
          createdAt: new Date(),
        };
      },
    }),
    CredentialsProvider({
      name: "credentials",
      credentials: {
        email: { label: "Email", type: "email" },
        password: { label: "Password", type: "password" }
      },
      async authorize(credentials) {
        if (!credentials?.email || !credentials?.password) {
          return null;
        }

        try {
          // Find user by email
          const email = credentials.email.trim().toLowerCase();
          const result = await db.select().from(users).where(sql`lower(${users.email}) = ${email}`);
          const user = result[0];

          if (!user || !user.password) {
            return null;
          }

          // Check password
          const isPasswordValid = await compare(credentials.password, user.password);
          
          if (!isPasswordValid) {
            return null;
          }

          return {
            id: user.id,
            email: user.email,
            name: user.name,
            image: user.image,
          };
        } catch (error) {
          console.error("Auth error:", error);
          return null;
        }
      }
    }),
  ],
  
  callbacks: {
    jwt: async ({ token }) => {
      if (token.sub) {
        const row = await userClaims(token.sub);
        token.role = row?.role ?? "sales_operator";
        token.modes = Array.isArray(row?.modes) ? row.modes : [];
        // Re-read so a name changed in Settings shows up without signing in again
        if (row?.name) token.name = row.name;
        token.hasPassword = Boolean(row?.hasPassword);
      }
      return token;
    },
    session: async ({ session, token }) => {
      if (session?.user) {
        session.user.id = token.sub;
        session.user.role = token.role ?? "sales_operator";
        session.user.modes = Array.isArray(token.modes) ? token.modes : [];
        session.user.name = token.name ?? session.user.name;
        session.user.hasPassword = Boolean(token.hasPassword);
      }
      return session;
    },
  },
  session: {
    strategy: "jwt",
  },
  pages: {
    signIn: "/signin",
  },
  theme: {
    brandColor: config.colors.main,
    logo: `https://${config.domainName}/logoAndName.png`,
  },
};
