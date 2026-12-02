import { Body, Controller, Get, Param, ParseUUIDPipe, Patch, Query } from '@nestjs/common';
import {
  ApiBadRequestResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiTags,
} from '@nestjs/swagger';
import { CurrentUser } from '../auth/current-user.decorator';
import { AccessTokenPayload } from '../auth/jwt-auth.guard';
import { ErrorResponseDto } from '../common/dto/error-response.dto';
import {
  ApiPaginatedResponse,
  PaginatedResponseDto,
} from '../common/pagination/paginated-response.dto';
import { PaginationQueryDto } from '../common/pagination/pagination-query.dto';
import { AccountsService } from './accounts.service';
import { AccountLookupQueryDto } from './dto/account-lookup-query.dto';
import { AccountLookupResponseDto } from './dto/account-lookup-response.dto';
import { AccountResponseDto } from './dto/account-response.dto';
import { AccountStatusChangeResponseDto } from './dto/account-status-change-response.dto';
import { UpdateAccountStatusDto } from './dto/update-account-status.dto';

@ApiTags('accounts')
@ApiBadRequestResponse({ type: ErrorResponseDto, description: 'Validation failed' })
@ApiNotFoundResponse({ type: ErrorResponseDto, description: 'ACCOUNT_NOT_FOUND' })
@Controller('accounts')
export class AccountsController {
  constructor(private readonly accountsService: AccountsService) {}

  @Get()
  @ApiOkResponse({
    type: AccountLookupResponseDto,
    description: 'The account with this number and its owner name (no balance)',
  })
  async lookup(@Query() query: AccountLookupQueryDto): Promise<AccountLookupResponseDto> {
    return AccountLookupResponseDto.from(
      await this.accountsService.getByAccountNumber(query.accountNumber),
    );
  }

  @Get(':id')
  @ApiOkResponse({
    type: AccountResponseDto,
    description: 'Account details including current balance',
  })
  async getById(@Param('id', ParseUUIDPipe) id: string): Promise<AccountResponseDto> {
    return AccountResponseDto.from(await this.accountsService.getById(id));
  }

  @Patch(':id/status')
  @ApiOkResponse({
    type: AccountResponseDto,
    description: 'Status updated; a real change is also written to the status history',
  })
  async changeStatus(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateAccountStatusDto,
    @CurrentUser() user: AccessTokenPayload,
  ): Promise<AccountResponseDto> {
    return AccountResponseDto.from(
      await this.accountsService.changeStatus(id, dto.status, user.sub),
    );
  }

  @Get(':id/status-history')
  @ApiPaginatedResponse(AccountStatusChangeResponseDto)
  async statusHistory(
    @Param('id', ParseUUIDPipe) id: string,
    @Query() query: PaginationQueryDto,
  ): Promise<PaginatedResponseDto<AccountStatusChangeResponseDto>> {
    const page = await this.accountsService.statusHistory(id, query);
    return PaginatedResponseDto.of(page, query, AccountStatusChangeResponseDto.from);
  }
}
