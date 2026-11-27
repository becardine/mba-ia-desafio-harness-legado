import type { NextFunction, Request, RequestHandler, Response } from 'express'
import { DomainError } from '../domain/errors'

export function asyncHandler(fn: (req: Request, res: Response) => Promise<unknown>): RequestHandler {
  return (req, res, next) => {
    fn(req, res).catch(next)
  }
}

export function notFoundHandler(_req: Request, res: Response) {
  res.status(404).json({ error: 'not_found', message: 'Rota não encontrada' })
}

export function errorHandler(err: unknown, _req: Request, res: Response, _next: NextFunction) {
  if (err instanceof DomainError) {
    return res.status(err.status).json({ error: err.code, message: err.message })
  }
  if (typeof err === 'object' && err !== null) {
    if ('name' in err && err.name === 'MulterError') {
      return res.status(422).json({ error: 'validation_error', message: 'message' in err ? err.message : undefined })
    }
    if ('type' in err && err.type === 'entity.parse.failed') {
      return res.status(400).json({ error: 'bad_request', message: 'JSON inválido' })
    }
  }
  console.log('erro inesperado', err)
  res.status(500).json({ error: 'internal_error', message: 'Erro interno' })
}
