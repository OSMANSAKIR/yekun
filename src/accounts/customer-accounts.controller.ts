import { Body, Controller, Get, Param, ParseUUIDPipe, Post, Query } from '@nestjs/common';
import {
  ApiBadRequestResponse,
  ApiCreatedResponse,
  ApiNotFoundResponse,
  ApiTags,
} from '@nestjs/swagger';
import { ErrorResponseDto } from '../common/dto/error-response.dto';
import {
  ApiPaginatedResponse,
  PaginatedResponseDto,
} from '../common/pagination/paginated-response.dto';
import { PaginationQueryDto } from '../common/pagination/pagination-query.dto';
import { AccountsService } from './accounts.service';
import { AccountResponseDto } from './dto/account-response.dto';
import { OpenAccountDto } from './dto/open-account.dto';

@ApiTags('accounts')
@ApiBadRequestResponse({ type: ErrorResponseDto, description: 'Validation failed' })
@ApiNotFoundResponse({ type: ErrorResponseDto, description: 'CUSTOMER_NOT_FOUND' })
@Controller('customers/:customerId/accounts')
export class CustomerAccountsController {
  constructor(private readonly accountsService: AccountsService) {}

  @Post()
  @ApiCreatedResponse({
    type: AccountResponseDto,
    description: 'Opens an ACTIVE account with zero balance',
  })
  async open(
    @Param('customerId', ParseUUIDPipe) customerId: string,
    @Body() dto: OpenAccountDto,
  ): Promise<AccountResponseDto> {
    return AccountResponseDto.from(await this.accountsService.open(customerId, dto.currency));
  }

  @Get()
  @ApiPaginatedResponse(AccountResponseDto)
  async list(
    @Param('customerId', ParseUUIDPipe) customerId: string,
    @Query() query: PaginationQueryDto,
  ): Promise<PaginatedResponseDto<AccountResponseDto>> {
    const page = await this.accountsService.listByCustomer(customerId, query);
    return PaginatedResponseDto.of(page, query, AccountResponseDto.from);
  }
}
