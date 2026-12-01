import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

export class ErrorResponseDto {
  @ApiProperty({ example: 422 })
  statusCode!: number;

  @ApiProperty({ example: 'INSUFFICIENT_BALANCE' })
  errorCode!: string;

  @ApiProperty({ example: 'Account balance is not sufficient for this operation' })
  message!: string;

  @ApiPropertyOptional({ type: [String], example: ['amount must be a positive number'] })
  details?: string[];

  @ApiProperty({ example: '2026-12-02T10:15:30.000Z' })
  timestamp!: string;

  @ApiProperty({ example: '/api/v1/transactions/transfer' })
  path!: string;

  @ApiProperty({ example: '6f1c2a9e-3b7d-4a51-9a0e-2a3c4d5e6f70' })
  correlationId!: string;
}
