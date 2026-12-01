import { Body, Controller, Get, Param, ParseUUIDPipe, Patch, Post, Query } from '@nestjs/common';
import {
  ApiBadRequestResponse,
  ApiConflictResponse,
  ApiCreatedResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiTags,
} from '@nestjs/swagger';
import { ErrorResponseDto } from '../common/dto/error-response.dto';
import {
  ApiPaginatedResponse,
  PaginatedResponseDto,
} from '../common/pagination/paginated-response.dto';
import { PaginationQueryDto } from '../common/pagination/pagination-query.dto';
import { CustomersService } from './customers.service';
import { CreateCustomerDto } from './dto/create-customer.dto';
import { CustomerResponseDto } from './dto/customer-response.dto';
import { UpdateCustomerDto } from './dto/update-customer.dto';

@ApiTags('customers')
@ApiBadRequestResponse({ type: ErrorResponseDto, description: 'Validation failed' })
@Controller('customers')
export class CustomersController {
  constructor(private readonly customersService: CustomersService) {}

  @Post()
  @ApiCreatedResponse({ type: CustomerResponseDto })
  @ApiConflictResponse({ type: ErrorResponseDto, description: 'CUSTOMER_ALREADY_EXISTS' })
  async create(@Body() dto: CreateCustomerDto): Promise<CustomerResponseDto> {
    return CustomerResponseDto.from(await this.customersService.create(dto));
  }

  @Get()
  @ApiPaginatedResponse(CustomerResponseDto)
  async list(
    @Query() query: PaginationQueryDto,
  ): Promise<PaginatedResponseDto<CustomerResponseDto>> {
    const page = await this.customersService.list(query);
    return PaginatedResponseDto.of(page, query, CustomerResponseDto.from);
  }

  @Get(':id')
  @ApiOkResponse({ type: CustomerResponseDto })
  @ApiNotFoundResponse({ type: ErrorResponseDto, description: 'CUSTOMER_NOT_FOUND' })
  async getById(@Param('id', ParseUUIDPipe) id: string): Promise<CustomerResponseDto> {
    return CustomerResponseDto.from(await this.customersService.getById(id));
  }

  @Patch(':id')
  @ApiOkResponse({ type: CustomerResponseDto })
  @ApiNotFoundResponse({ type: ErrorResponseDto, description: 'CUSTOMER_NOT_FOUND' })
  @ApiConflictResponse({ type: ErrorResponseDto, description: 'CUSTOMER_ALREADY_EXISTS' })
  async update(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateCustomerDto,
  ): Promise<CustomerResponseDto> {
    return CustomerResponseDto.from(await this.customersService.update(id, dto));
  }
}
