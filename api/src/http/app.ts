import cors from 'cors'
import express from 'express'
import { env } from '../config/env'
import type { AttachmentService } from '../services/attachment-service'
import type { AuthService } from '../services/auth-service'
import type { TicketService } from '../services/ticket-service'
import { errorHandler, notFoundHandler } from './errors'
import { createAttachmentRoutes } from './routes/attachments'
import { createAuthRoutes } from './routes/auth'
import { createHealthRoutes } from './routes/health'
import statsRoutes from './routes/stats'
import { createTicketRoutes } from './routes/tickets'

type Dependencies = {
  auth: AuthService
  tickets: TicketService
  attachments: AttachmentService
  checkDatabase: () => Promise<unknown>
}

export function createApp({ auth, tickets, attachments, checkDatabase }: Dependencies) {
  const app = express()

  app.use(cors({ origin: env.WEB_ORIGIN }))
  app.use(express.json())

  app.use('/api/health', createHealthRoutes(checkDatabase))
  app.use('/api/auth', createAuthRoutes(auth))
  app.use('/api/tickets', createTicketRoutes(tickets, attachments, auth))
  app.use('/api/attachments', createAttachmentRoutes(attachments))
  app.use('/api/stats', statsRoutes)

  app.use(notFoundHandler)
  app.use(errorHandler)

  return app
}
