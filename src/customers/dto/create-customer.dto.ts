import { Transform } from 'class-transformer';
import {
  IsEmail,
  IsNotEmpty,
  IsOptional,
  IsPhoneNumber,
  IsString,
  Matches,
  MaxLength,
} from 'class-validator';

const trim = ({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value);
const normalizeEmail = ({ value }: { value: unknown }) =>
  typeof value === 'string' ? value.trim().toLowerCase() : value;

export class CreateCustomerDto {
  /** @example 'Ayşe Yılmaz' */
  @Transform(trim)
  @IsString()
  @IsNotEmpty()
  @MaxLength(150)
  name!: string;

  /** Stored lower-cased so uniqueness is case-insensitive. @example 'ayse.yilmaz@example.com' */
  @Transform(normalizeEmail)
  @IsEmail()
  @MaxLength(254)
  email!: string;

  /** 11-digit national identity number. @example '10000000146' */
  @Matches(/^\d{11}$/, { message: 'nationalId must be exactly 11 digits' })
  nationalId!: string;

  /** International format. @example '+905551112233' */
  @IsOptional()
  @IsPhoneNumber()
  phone?: string;
}
