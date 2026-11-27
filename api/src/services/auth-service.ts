import bcrypt from 'bcryptjs'
import { DomainError } from '../domain/errors'
import type { User } from '../domain/user'
import type { UserRepository } from '../repositories/user-repository'

function serializeUser(user: User) {
  return { id: user.id, name: user.name, email: user.email, role: user.role }
}

export class AuthService {
  constructor(private users: UserRepository) {}

  async register(input: { name: string; email: string; password: string }) {
    const existing = await this.users.findByEmail(input.email)
    if (existing) throw new DomainError(409, 'email_taken', 'E-mail já cadastrado')
    const passwordHash = await bcrypt.hash(input.password, 10)
    const user = await this.users.create({ name: input.name, email: input.email, passwordHash, role: 'customer' })
    return serializeUser(user)
  }

  async login(input: { email: string; password: string }) {
    const user = await this.users.findByEmail(input.email)
    if (!user || !(await bcrypt.compare(input.password, user.passwordHash))) {
      throw new DomainError(401, 'invalid_credentials', 'E-mail ou senha inválidos')
    }
    return serializeUser(user)
  }

  async findPublicUser(id: string) {
    const user = await this.users.findById(id)
    return user ? serializeUser(user) : null
  }
}
