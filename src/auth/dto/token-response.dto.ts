export class TokenResponseDto {
  accessToken!: string;
  /** @example 'Bearer' */
  tokenType!: 'Bearer';
  /** Lifetime in seconds. @example 3600 */
  expiresIn!: number;
}
