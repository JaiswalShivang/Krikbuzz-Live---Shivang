import type { AuthTokenPayload } from "../types/domain.js";

export interface ITokenService {
  sign(payload: AuthTokenPayload): string;
  verify(token: string): AuthTokenPayload;
}
