import { IsNotEmpty, IsString, MaxLength } from 'class-validator';

export class LoginDto {
  /** @example 'demo' */
  @IsString()
  @IsNotEmpty()
  @MaxLength(50)
  username!: string;

  /** @example 'Demo123!' */
  @IsString()
  @IsNotEmpty()
  @MaxLength(128)
  password!: string;
}
