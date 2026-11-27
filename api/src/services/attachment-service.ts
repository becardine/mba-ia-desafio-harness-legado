import fs from 'fs'
import path from 'path'
import crypto from 'crypto'
import { env } from '../config/env'
import { DomainError } from '../domain/errors'
import type { CurrentUser } from '../domain/user'
import type { AttachmentRepository } from '../repositories/attachment-repository'
import type { TicketService } from './ticket-service'

const MAX_SIZE = 5 * 1024 * 1024
const ALLOWED_TYPES = ['image/png', 'image/jpeg', 'application/pdf', 'text/plain']

type AttachmentUpload = {
  originalName: string
  mimeType: string
  sizeBytes: number
  buffer: Buffer
}

export class AttachmentService {
  constructor(
    private attachments: AttachmentRepository,
    private tickets: Pick<TicketService, 'getById'>,
  ) {}

  async upload(user: CurrentUser, ticketId: string, file?: AttachmentUpload) {
    await this.tickets.getById(user, ticketId)

    if (!file) {
      throw new DomainError(422, 'validation_error', 'Envie o arquivo no campo file')
    }
    if (file.sizeBytes > MAX_SIZE) {
      throw new DomainError(413, 'file_too_large', 'O arquivo pode ter no máximo 5 MB')
    }
    if (!ALLOWED_TYPES.includes(file.mimeType)) {
      throw new DomainError(415, 'unsupported_type', 'Tipo de arquivo não suportado')
    }

    fs.mkdirSync(env.UPLOAD_DIR, { recursive: true })
    const storedName = crypto.randomUUID() + path.extname(file.originalName)
    fs.writeFileSync(path.join(env.UPLOAD_DIR, storedName), file.buffer)

    return this.attachments.create({
      ticketId,
      uploaderId: user.id,
      originalName: file.originalName,
      storedName,
      mimeType: file.mimeType,
      sizeBytes: file.sizeBytes,
    })
  }

  async getForDownload(user: CurrentUser, attachmentId: string) {
    const attachment = await this.attachments.findById(attachmentId)
    if (!attachment) {
      throw new DomainError(404, 'not_found', 'Anexo não encontrado')
    }
    try {
      await this.tickets.getById(user, attachment.ticketId)
    } catch {
      throw new DomainError(404, 'not_found', 'Anexo não encontrado')
    }
    return { attachment, filePath: path.join(env.UPLOAD_DIR, attachment.storedName) }
  }
}
