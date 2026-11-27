import { PrismaClient, type Prisma, type Role } from '@prisma/client'
import bcrypt from 'bcryptjs'

const prisma = new PrismaClient()

async function ensureUser(email: string, name: string, password: string, role: Role) {
  return prisma.user.upsert({
    where: { email },
    update: {},
    create: { email, name, passwordHash: await bcrypt.hash(password, 10), role },
  })
}

async function ensureTicket(id: string, data: Omit<Prisma.TicketUncheckedCreateInput, 'id'>) {
  const { customerId, title, description } = data
  // A seed anterior usava IDs aleatórios para os mesmos chamados.
  const existing = await prisma.ticket.findFirst({ where: { customerId, title, description }, select: { id: true } })
  if (existing) return

  await prisma.ticket.upsert({
    where: { id },
    update: {},
    create: { id, ...data },
  })
}

async function main() {
  const admin = await ensureUser('admin@balcao.dev', 'Admin', 'Admin@123', 'admin')
  const agent = await ensureUser('agente@balcao.dev', 'Ana Atendente', 'Agente@123', 'agent')
  const customer = await ensureUser('cliente@balcao.dev', 'Carlos Cliente', 'Cliente@123', 'customer')

  await ensureTicket('00000000-0000-4000-8000-000000000001', {
    title: 'Não consigo emitir a segunda via do boleto',
    description: 'Quando clico em segunda via aparece uma tela em branco. Preciso pagar até sexta.',
    customerId: customer.id,
  })

  await ensureTicket('00000000-0000-4000-8000-000000000002', {
    title: 'Erro ao salvar o perfil',
    description: 'Ao alterar o telefone no perfil aparece a mensagem "erro inesperado".',
    status: 'in_progress',
    category: 'technical',
    priority: 'medium',
    triageStatus: 'done',
    customerId: customer.id,
    assigneeId: agent.id,
    replies: {
      create: [{ authorId: agent.id, body: 'Oi, Carlos! Já estamos olhando o problema.' }],
    },
  })

  await ensureTicket('00000000-0000-4000-8000-000000000003', {
    title: 'Dúvida sobre troca de senha',
    description: 'Qual o tamanho mínimo de senha que o sistema aceita?',
    status: 'resolved',
    category: 'account',
    priority: 'low',
    triageStatus: 'done',
    customerId: customer.id,
    assigneeId: agent.id,
    replies: {
      create: [
        { authorId: agent.id, body: 'A senha precisa ter pelo menos 8 caracteres.' },
        { authorId: customer.id, body: 'Obrigado!' },
      ],
    },
  })

  console.log(`seed ok: ${admin.email}, ${agent.email}, ${customer.email}`)
}

main()
  .catch((err) => {
    console.error(err)
    process.exit(1)
  })
  .finally(() => prisma.$disconnect())
