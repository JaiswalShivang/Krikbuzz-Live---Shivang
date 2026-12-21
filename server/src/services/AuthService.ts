import { AppError } from "../core/errors/AppError.js";
import type { IPasswordHasher } from "../core/interfaces/IPasswordHasher.js";
import type { ITokenService } from "../core/interfaces/ITokenService.js";
import type { IUserRepository } from "../core/interfaces/IUserRepository.js";
import type { PublicUser, StoredUser } from "../core/types/domain.js";

export interface SignupInput {
  readonly email: string;
  readonly password: string;
  readonly name: string;
}

export interface LoginInput {
  readonly email: string;
  readonly password: string;
}

export interface AuthResult {
  readonly token: string;
  readonly user: PublicUser;
}

function toPublicUser(user: StoredUser): PublicUser {
  return {
    id: user.id,
    email: user.email,
    name: user.name,
    role: user.role,
  };
}

export class AuthService {
  constructor(
    private readonly users: IUserRepository,
    private readonly hasher: IPasswordHasher,
    private readonly tokens: ITokenService,
  ) {}

  async signup(input: SignupInput): Promise<AuthResult> {
    const email = input.email.trim().toLowerCase();
    const existing = await this.users.findByEmail(email);
    if (existing) {
      throw new AppError(409, "An account with this email already exists");
    }

    const passwordHash = await this.hasher.hash(input.password);
    const created = await this.users.create({
      email,
      passwordHash,
      name: input.name.trim(),
      role: "FAN",
    });

    const user = toPublicUser(created);
    const token = this.tokens.sign({
      sub: user.id,
      email: user.email,
      name: user.name,
      role: user.role,
    });

    return { token, user };
  }

  async login(input: LoginInput): Promise<AuthResult> {
    const email = input.email.trim().toLowerCase();
    const existing = await this.users.findByEmail(email);
    if (!existing) {
      throw new AppError(401, "Invalid email or password");
    }

    const valid = await this.hasher.verify(input.password, existing.passwordHash);
    if (!valid) {
      throw new AppError(401, "Invalid email or password");
    }

    const user = toPublicUser(existing);
    const token = this.tokens.sign({
      sub: user.id,
      email: user.email,
      name: user.name,
      role: user.role,
    });

    return { token, user };
  }

  async authenticateToken(token: string): Promise<PublicUser> {
    const payload = this.tokens.verify(token);
    const existing = await this.users.findById(payload.sub);
    if (!existing) {
      throw new AppError(401, "User account no longer exists");
    }
    return toPublicUser(existing);
  }
}
