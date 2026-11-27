import { describe, expect, it } from 'vitest'
import { DomainError } from '../domain/errors'
import type { Ticket } from '../domain/ticket'
import type { CurrentUser } from '../domain/user'
import type { AttachmentRepository } from '../repositories/attachment-repository'
import { AttachmentService } from './attachment-service'
import type { TicketService } from './ticket-service'

const customer: CurrentUser = { id: 'c1', role: 'customer' }
const ticket: Ticket = {
  id: 't1',
  customerId: customer.id,
  title: 'Erro no aplicativo',
  description: 'O aplicativo fecha ao abrir.',
  status: 'open',
  category: null,
  priority: null,
  triageStatus: 'pending',
  assigneeId: null,
  createdAt: new Date(),
  updatedAt: new Date(),
}

const tickets: Pick<TicketService, 'getById'> = {
  async getById(user, id) {
    if (id !== ticket.id || (user.role === 'customer' && user.id !== ticket.customerId)) {
      throw new DomainError(404, 'not_found', 'Chamado não encontrado')
    }
    return ticket
  },
}

const attachments: AttachmentRepository = {
  create: async (data) => ({ id: 'att1', createdAt: new Date(), ...data }),
  findById: async () => null,
}

describe('AttachmentService', () => {
  const service = new AttachmentService(attachments, tickets)

  it('exige arquivo', async () => {
    await expect(service.upload(customer, 't1')).rejects.toMatchObject({ status: 422 })
  })

  it('recusa arquivo maior que 5 MB', async () => {
    const file = { sizeBytes: 5 * 1024 * 1024 + 1, mimeType: 'text/plain', originalName: 'a.txt', buffer: Buffer.from('') }
    await expect(service.upload(customer, 't1', file)).rejects.toMatchObject({ status: 413, code: 'file_too_large' })
  })

  it('recusa tipo não suportado', async () => {
    const file = { sizeBytes: 10, mimeType: 'image/gif', originalName: 'a.gif', buffer: Buffer.from('') }
    await expect(service.upload(customer, 't1', file)).rejects.toMatchObject({ status: 415, code: 'unsupported_type' })
  })

  it('não deixa outro cliente enviar', async () => {
    const otherCustomer: CurrentUser = { id: 'c2', role: 'customer' }
    await expect(service.upload(otherCustomer, 't1')).rejects.toMatchObject({ status: 404 })
  })
})
