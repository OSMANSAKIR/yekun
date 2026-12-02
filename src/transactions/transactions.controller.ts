import {
  applyDecorators,
  Body,
  Controller,
  Get,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Post,
  Query,
  Res,
} from '@nestjs/common';
import {
  ApiBadRequestResponse,
  ApiConflictResponse,
  ApiCreatedResponse,
  ApiHeader,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiTags,
  ApiUnprocessableEntityResponse,
} from '@nestjs/swagger';
import { Prisma } from '@prisma/client';
import { Response } from 'express';
import { CurrentUser } from '../auth/current-user.decorator';
import { AccessTokenPayload } from '../auth/jwt-auth.guard';
import { ErrorResponseDto } from '../common/dto/error-response.dto';
import { IdempotencyKey } from '../common/idempotency/idempotency-key.decorator';
import {
  ApiPaginatedResponse,
  PaginatedResponseDto,
} from '../common/pagination/paginated-response.dto';
import { AccountOperationDto } from './dto/account-operation.dto';
import { TransactionDetailResponseDto } from './dto/transaction-detail-response.dto';
import { TransactionListItemDto } from './dto/transaction-list-item.dto';
import { TransactionResponseDto } from './dto/transaction-response.dto';
import { TransactionSearchQueryDto } from './dto/transaction-search-query.dto';
import { TransferDto } from './dto/transfer.dto';
import { TransactionHistoryService } from './transaction-history.service';
import { TransactionResult } from './transaction.types';
import { TransactionsService } from './transactions.service';

const REPLAYED_HEADER = 'Idempotent-Replayed';

/** OpenAPI contract shared by deposit, withdrawal and transfer. */
function ApiMoneyMovement(): MethodDecorator {
  return applyDecorators(
    ApiHeader({
      name: 'Idempotency-Key',
      required: false,
      description:
        'Unique per logical operation (e.g. a UUID). A retry with the same key returns the original result.',
    }),
    ApiCreatedResponse({ type: TransactionResponseDto, description: 'Executed successfully' }),
    ApiOkResponse({
      type: TransactionResponseDto,
      description: `Replayed (${REPLAYED_HEADER}: true)`,
    }),
    ApiBadRequestResponse({ type: ErrorResponseDto, description: 'Validation failed' }),
    ApiNotFoundResponse({ type: ErrorResponseDto, description: 'ACCOUNT_NOT_FOUND' }),
    ApiConflictResponse({ type: ErrorResponseDto, description: 'DUPLICATE_REQUEST_IN_PROGRESS' }),
    ApiUnprocessableEntityResponse({
      type: ErrorResponseDto,
      description:
        'INSUFFICIENT_BALANCE, ACCOUNT_NOT_ACTIVE, CURRENCY_MISMATCH, SAME_ACCOUNT_TRANSFER, IDEMPOTENCY_KEY_REUSED',
    }),
  );
}

@ApiTags('transactions')
@Controller('transactions')
export class TransactionsController {
  constructor(
    private readonly transactionsService: TransactionsService,
    private readonly historyService: TransactionHistoryService,
  ) {}

  @Post('deposits')
  @ApiMoneyMovement()
  async deposit(
    @Body() dto: AccountOperationDto,
    @IdempotencyKey() idempotencyKey: string | undefined,
    @CurrentUser() user: AccessTokenPayload,
    @Res({ passthrough: true }) response: Response,
  ): Promise<TransactionResponseDto> {
    const result = await this.transactionsService.deposit({
      accountId: dto.accountId,
      amount: new Prisma.Decimal(dto.amount),
      idempotencyKey,
      performedBy: user.sub,
    });
    return this.respond(result, response);
  }

  @Post('withdrawals')
  @ApiMoneyMovement()
  async withdraw(
    @Body() dto: AccountOperationDto,
    @IdempotencyKey() idempotencyKey: string | undefined,
    @CurrentUser() user: AccessTokenPayload,
    @Res({ passthrough: true }) response: Response,
  ): Promise<TransactionResponseDto> {
    const result = await this.transactionsService.withdraw({
      accountId: dto.accountId,
      amount: new Prisma.Decimal(dto.amount),
      idempotencyKey,
      performedBy: user.sub,
    });
    return this.respond(result, response);
  }

  @Post('transfers')
  @ApiMoneyMovement()
  async transfer(
    @Body() dto: TransferDto,
    @IdempotencyKey() idempotencyKey: string | undefined,
    @CurrentUser() user: AccessTokenPayload,
    @Res({ passthrough: true }) response: Response,
  ): Promise<TransactionResponseDto> {
    const result = await this.transactionsService.transfer({
      sourceAccountId: dto.sourceAccountId,
      targetAccountId: dto.targetAccountId,
      amount: new Prisma.Decimal(dto.amount),
      idempotencyKey,
      performedBy: user.sub,
    });
    return this.respond(result, response);
  }

  @Get()
  @ApiPaginatedResponse(TransactionListItemDto)
  @ApiBadRequestResponse({ type: ErrorResponseDto, description: 'Invalid filter, range or sort' })
  async search(
    @Query() query: TransactionSearchQueryDto,
  ): Promise<PaginatedResponseDto<TransactionListItemDto>> {
    const page = await this.historyService.search(query);
    return PaginatedResponseDto.of(page, query, TransactionListItemDto.fromItem);
  }

  @Get(':id')
  @ApiOkResponse({ type: TransactionDetailResponseDto })
  @ApiBadRequestResponse({ type: ErrorResponseDto, description: 'Malformed id' })
  @ApiNotFoundResponse({ type: ErrorResponseDto, description: 'TRANSACTION_NOT_FOUND' })
  async getById(@Param('id', ParseUUIDPipe) id: string): Promise<TransactionDetailResponseDto> {
    return TransactionDetailResponseDto.fromDetail(await this.historyService.getById(id));
  }

  private respond(result: TransactionResult, response: Response): TransactionResponseDto {
    if (result.replayed) {
      response.status(HttpStatus.OK).setHeader(REPLAYED_HEADER, 'true');
    }
    return TransactionResponseDto.from(result.transaction);
  }
}
