import { describe, expect, it } from 'vitest'
import { DomainError } from '../domain/errors'
import type { User } from '../domain/user'
import type { NewUser, UserRepository } from '../repositories/user-repository'
import { AuthService } from './auth-service'

class FakeUserRepository implements UserRepository {
  users: User[] = []

  async findById(id: string) {
    return this.users.find((u) => u.id === id) || null
  }

  async findByEmail(email: string) {
    return this.users.find((u) => u.email === email) || null
  }

  async create(data: NewUser): Promise<User> {
    const user: User = { ...data, id: `u${this.users.length + 1}`, role: data.role ?? 'customer', createdAt: new Date() }
    this.users.push(user)
    return user
  }
}

describe('AuthService', () => {
  it('cadastra cliente sem expor o hash', async () => {
    const service = new AuthService(new FakeUserRepository())
    const user = await service.register({ name: 'Maria', email: 'maria@x.com', password: '12345678' })
    expect(user).toEqual({ id: 'u1', name: 'Maria', email: 'maria@x.com', role: 'customer' })
  })

  it('recusa e-mail repetido', async () => {
    const service = new AuthService(new FakeUserRepository())
    await service.register({ name: 'Maria', email: 'maria@x.com', password: '12345678' })
    const registration = service.register({ name: 'Outra', email: 'maria@x.com', password: '12345678' })
    await expect(registration).rejects.toMatchObject({
      status: 409,
      code: 'email_taken',
      message: 'E-mail já cadastrado',
    })
    await expect(registration).rejects.toBeInstanceOf(DomainError)
  })

  it('faz login com a senha certa e recusa a errada', async () => {
    const service = new AuthService(new FakeUserRepository())
    await service.register({ name: 'Maria', email: 'maria@x.com', password: '12345678' })
    const user = await service.login({ email: 'maria@x.com', password: '12345678' })
    expect(user.email).toBe('maria@x.com')
    const login = service.login({ email: 'maria@x.com', password: 'errada123' })
    await expect(login).rejects.toMatchObject({
      status: 401,
      code: 'invalid_credentials',
      message: 'E-mail ou senha inválidos',
    })
    await expect(login).rejects.toBeInstanceOf(DomainError)
  })
})
