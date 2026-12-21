import type { StoredUser, UserRole } from "../types/domain.js";

export interface CreateUserInput {
  readonly email: string;
  readonly passwordHash: string;
  readonly name: string;
  readonly role: UserRole;
}

export interface IUserRepository {
  findByEmail(email: string): Promise<StoredUser | null>;
  findById(id: string): Promise<StoredUser | null>;
  create(input: CreateUserInput): Promise<StoredUser>;
  upsertSeedUser(input: CreateUserInput): Promise<StoredUser>;
}
