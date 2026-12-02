import { Controller, Get, Param, ParseUUIDPipe, Query } from '@nestjs/common';
import { ApiBadRequestResponse, ApiNotFoundResponse, ApiTags } from '@nestjs/swagger';
import { ErrorResponseDto } from '../common/dto/error-response.dto';
import {
  ApiPaginatedResponse,
  PaginatedResponseDto,
} from '../common/pagination/paginated-response.dto';
import { TransactionHistoryQueryDto } from './dto/transaction-history-query.dto';
import { AccountTransactionDto } from './dto/account-transaction.dto';
import { TransactionHistoryService } from './transaction-history.service';

@ApiTags('transactions')
@Controller('accounts/:accountId/transactions')
export class AccountTransactionsController {
  constructor(private readonly historyService: TransactionHistoryService) {}

  @Get()
  @ApiPaginatedResponse(AccountTransactionDto)
  @ApiBadRequestResponse({ type: ErrorResponseDto, description: 'Invalid filter, range or sort' })
  @ApiNotFoundResponse({ type: ErrorResponseDto, description: 'ACCOUNT_NOT_FOUND' })
  async list(
    @Param('accountId', ParseUUIDPipe) accountId: string,
    @Query() query: TransactionHistoryQueryDto,
  ): Promise<PaginatedResponseDto<AccountTransactionDto>> {
    const page = await this.historyService.listForAccount(accountId, query);
    return PaginatedResponseDto.of(page, query, AccountTransactionDto.fromHistory);
  }
}
