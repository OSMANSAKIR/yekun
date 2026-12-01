import { Body, Controller, Get, Param, ParseUUIDPipe, Patch } from '@nestjs/common';
import {
  ApiBadRequestResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiTags,
} from '@nestjs/swagger';
import { ErrorResponseDto } from '../common/dto/error-response.dto';
import { AccountsService } from './accounts.service';
import { AccountResponseDto } from './dto/account-response.dto';
import { UpdateAccountStatusDto } from './dto/update-account-status.dto';

@ApiTags('accounts')
@ApiBadRequestResponse({ type: ErrorResponseDto, description: 'Validation failed' })
@ApiNotFoundResponse({ type: ErrorResponseDto, description: 'ACCOUNT_NOT_FOUND' })
@Controller('accounts')
export class AccountsController {
  constructor(private readonly accountsService: AccountsService) {}

  @Get(':id')
  @ApiOkResponse({
    type: AccountResponseDto,
    description: 'Account details including current balance',
  })
  async getById(@Param('id', ParseUUIDPipe) id: string): Promise<AccountResponseDto> {
    return AccountResponseDto.from(await this.accountsService.getById(id));
  }

  @Patch(':id/status')
  @ApiOkResponse({ type: AccountResponseDto })
  async changeStatus(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateAccountStatusDto,
  ): Promise<AccountResponseDto> {
    return AccountResponseDto.from(await this.accountsService.changeStatus(id, dto.status));
  }
}
