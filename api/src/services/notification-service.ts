import type { Ticket } from '../domain/ticket'

export function formatTicketRef(ticket: Pick<Ticket, 'id' | 'title'>) {
  return `#${ticket.id.slice(0, 8)} (${ticket.title})`
}

export function notifyAssignee(ticket: Pick<Ticket, 'id' | 'title'>, assigneeId: string) {
  console.log(`[notificacao] chamado ${formatTicketRef(ticket)} atribuido para ${assigneeId}`)
}
