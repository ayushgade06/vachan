// Signing in is optional. Neon's Managed Better Auth proves that an email address belongs to someone;
// after that the app goes on using only its own reader cookie (lib/session.ts).
import { createNeonAuth } from '@neon/auth/next/server'

export const canSignIn = () => !!process.env.NEON_AUTH_BASE_URL && !!process.env.NEON_AUTH_COOKIE_SECRET
let made: ReturnType<typeof createNeonAuth> | undefined
export const auth = () => (made ??= createNeonAuth({ baseUrl: process.env.NEON_AUTH_BASE_URL!, cookies: { secret: process.env.NEON_AUTH_COOKIE_SECRET! }, logLevel: 'error' }))
