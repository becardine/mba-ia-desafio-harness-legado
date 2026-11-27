import { Router } from 'express'
import multer from 'multer'
import { DomainError } from '../../domain/errors'
import type { Reply, Ticket } from '../../domain/ticket'
import { suggestReply } from '../../integrations/ai-client'
import type { AttachmentService } from '../../services/attachment-service'
import type { AuthService } from '../../services/auth-service'
import type { TicketService } from '../../services/ticket-service'
import { asyncHandler } from '../errors'
import { getAuthenticatedUser, requireAuth } from '../middlewares/auth'

const upload = multer({ storage: multer.memoryStorage() })

function toTicketJson(ticket: Ticket) {
  return {
    id: ticket.id,
    title: ticket.title,
    description: ticket.description,
    status: ticket.status,
    category: ticket.category,
    priority: ticket.priority,
    triageStatus: ticket.triageStatus,
    customerId: ticket.customerId,
    assigneeId: ticket.assigneeId,
    createdAt: ticket.createdAt.toISOString(),
    updatedAt: ticket.updatedAt.toISOString(),
  }
}

function toReplyJson(reply: Reply) {
  return {
    id: reply.id,
    ticketId: reply.ticketId,
    authorId: reply.authorId,
    body: reply.body,
    createdAt: reply.createdAt.toISOString(),
    author: reply.author,
  }
}

export function createTicketRoutes(
  ticketService: TicketService,
  attachmentService: AttachmentService,
  authService: AuthService,
) {
  const router = Router()
  router.use(requireAuth)

  router.get(
    '/',
    asyncHandler(async (req, res) => {
      const result = await ticketService.list(getAuthenticatedUser(req), req.query)
      res.json({ ...result, items: result.items.map(toTicketJson) })
    }),
  )

  router.post(
    '/',
    asyncHandler(async (req, res) => {
      const ticket = await ticketService.create(getAuthenticatedUser(req), req.body)
      res.status(201).json(toTicketJson(ticket))
    }),
  )

  router.get(
    '/:id',
    asyncHandler(async (req, res) => {
      const ticket = await ticketService.getDetails(getAuthenticatedUser(req), req.params.id)
      res.json({
        ...toTicketJson(ticket),
        replies: ticket.replies.map(toReplyJson),
        attachments: ticket.attachments,
      })
    }),
  )

  router.post(
    '/:id/assign',
    asyncHandler(async (req, res) => {
      const ticket = await ticketService.assign(getAuthenticatedUser(req), req.params.id)
      res.json(toTicketJson(ticket))
    }),
  )

  router.post(
    '/:id/resolve',
    asyncHandler(async (req, res) => {
      const ticket = await ticketService.resolve(getAuthenticatedUser(req), req.params.id)
      res.json(toTicketJson(ticket))
    }),
  )

  router.post(
    '/:id/replies',
    asyncHandler(async (req, res) => {
      const reply = await ticketService.addReply(getAuthenticatedUser(req), req.params.id, req.body)
      res.status(201).json(toReplyJson(reply))
    }),
  )

  router.post(
    '/:id/attachments',
    upload.single('file'),
    asyncHandler(async (req, res) => {
      const file = req.file && {
        originalName: req.file.originalname,
        mimeType: req.file.mimetype,
        sizeBytes: req.file.size,
        buffer: req.file.buffer,
      }
      const attachment = await attachmentService.upload(getAuthenticatedUser(req), req.params.id, file)
      res.status(201).json(attachment)
    }),
  )

  router.post(
    '/:id/suggest-reply',
    asyncHandler(async (req, res) => {
      const user = getAuthenticatedUser(req)
      if (user.role === 'customer') {
        throw new DomainError(403, 'forbidden', 'Só atendentes e admins podem pedir sugestão')
      }
      const ticket = await ticketService.getById(user, req.params.id)
      const customer = await authService.findPublicUser(ticket.customerId)
      const suggestion = await suggestReply({
        customerName: customer ? customer.name : 'cliente',
        title: ticket.title,
        description: ticket.description,
      })
      res.json({ suggestion })
    }),
  )

  return router
}
