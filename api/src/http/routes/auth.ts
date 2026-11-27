import { Router } from 'express'
import { z } from 'zod'
import { DomainError } from '../../domain/errors'
import type { AuthService } from '../../services/auth-service'
import { asyncHandler } from '../errors'
import { getAuthenticatedUser, requireAuth, signToken } from '../middlewares/auth'

const registerSchema = z.object({
  name: z.string().trim().min(1, 'Nome é obrigatório'),
  email: z.string().trim().toLowerCase().email('E-mail inválido'),
  password: z.string().min(8, 'A senha precisa ter pelo menos 8 caracteres'),
})

const loginSchema = z.object({
  email: z.string().trim().toLowerCase(),
  password: z.string(),
})

export function createAuthRoutes(authService: AuthService) {
  const router = Router()

  router.post(
    '/register',
    asyncHandler(async (req, res) => {
      const parsed = registerSchema.safeParse(req.body)
      if (!parsed.success) {
        throw new DomainError(422, 'validation_error', parsed.error.issues[0].message)
      }
      const user = await authService.register(parsed.data)
      res.status(201).json(user)
    }),
  )

  router.post(
    '/login',
    asyncHandler(async (req, res) => {
      const parsed = loginSchema.safeParse(req.body)
      if (!parsed.success) {
        throw new DomainError(422, 'validation_error', parsed.error.issues[0].message)
      }
      const user = await authService.login(parsed.data)
      res.json({ token: signToken(user), user })
    }),
  )

  router.get(
    '/me',
    requireAuth,
    asyncHandler(async (req, res) => {
      const user = await authService.findPublicUser(getAuthenticatedUser(req).id)
      if (!user) throw new DomainError(401, 'unauthorized', 'Usuário não encontrado')
      res.json(user)
    }),
  )

  return router
}
