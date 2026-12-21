import type {
  CreateUserInput,
  IUserRepository,
} from "../core/interfaces/IUserRepository.js";
import type { StoredUser } from "../core/types/domain.js";
import type { PrismaClient } from "../generated/prisma/client.js";

export class PrismaUserRepository implements IUserRepository {
  constructor(private readonly prisma: PrismaClient) {}

  async findByEmail(email: string): Promise<StoredUser | null> {
    return this.prisma.user.findUnique({ where: { email } });
  }

  async findById(id: string): Promise<StoredUser | null> {
    return this.prisma.user.findUnique({ where: { id } });
  }

  async create(input: CreateUserInput): Promise<StoredUser> {
    return this.prisma.user.create({
      data: {
        email: input.email,
        passwordHash: input.passwordHash,
        name: input.name,
        role: input.role,
      },
    });
  }

  async upsertSeedUser(input: CreateUserInput): Promise<StoredUser> {
    return this.prisma.user.upsert({
      where: { email: input.email },
      update: {},
      create: {
        email: input.email,
        passwordHash: input.passwordHash,
        name: input.name,
        role: input.role,
      },
    });
  }
}
