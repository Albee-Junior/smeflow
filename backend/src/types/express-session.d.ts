import 'express-session'

declare module 'express-session' {
  interface SessionData {
    auth?: {
      userId: string
      activeBusinessId: string
      rememberMe: boolean
    }
  }
}
