import jwt, { type SignOptions } from "jsonwebtoken";
import { AppError } from "../core/errors/AppError.js";
import type { ITokenService } from "../core/interfaces/ITokenService.js";
import type { AuthTokenPayload, UserRole } from "../core/types/domain.js";

function isUserRole(value: unknown): value is UserRole {
  return value === "FAN" || value === "ADMIN";
}

export class JwtTokenService implements ITokenService {
  constructor(
    private readonly secret: string,
    private readonly expiresIn: string,
  ) {}

  sign(payload: AuthTokenPayload): string {
    const options: SignOptions = {
      expiresIn: this.expiresIn as SignOptions["expiresIn"],
    };
    return jwt.sign(payload, this.secret, options);
  }

  verify(token: string): AuthTokenPayload {
    try {
      const decoded = jwt.verify(token, this.secret);
      if (typeof decoded !== "object" || decoded === null) {
        throw new AppError(401, "Invalid authentication token");
      }
      const record = decoded as Record<string, unknown>;
      const sub = record["sub"];
      const email = record["email"];
      const name = record["name"];
      const role = record["role"];

      if (
        typeof sub !== "string" ||
        typeof email !== "string" ||
        typeof name !== "string" ||
        !isUserRole(role)
      ) {
        throw new AppError(401, "Malformed authentication token");
      }

      return { sub, email, name, role };
    } catch (err) {
      if (err instanceof AppError) {
        throw err;
      }
      throw new AppError(401, "Invalid or expired authentication token");
    }
  }
}
