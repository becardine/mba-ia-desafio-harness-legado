export type Role = 'customer' | 'agent' | 'admin'

export interface CurrentUser {
  id: string
  role: Role
}

export interface User extends CurrentUser {
  name: string
  email: string
  passwordHash: string
  createdAt: Date
}
