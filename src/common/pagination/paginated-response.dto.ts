import { applyDecorators, Type } from '@nestjs/common';
import { ApiExtraModels, ApiHideProperty, ApiOkResponse, getSchemaPath } from '@nestjs/swagger';
import { PageResult, PaginationQueryDto } from './pagination-query.dto';

export class PaginatedResponseDto<T> {
  /** Documented per model by ApiPaginatedResponse; the generic type is invisible to Swagger. */
  @ApiHideProperty()
  items!: T[];
  page!: number;
  size!: number;
  totalItems!: number;
  totalPages!: number;

  static of<E, T>(
    result: PageResult<E>,
    query: PaginationQueryDto,
    toDto: (entity: E) => T,
  ): PaginatedResponseDto<T> {
    return {
      items: result.items.map(toDto),
      page: query.page,
      size: query.size,
      totalItems: result.totalItems,
      totalPages: Math.ceil(result.totalItems / query.size),
    };
  }
}

/** Swagger cannot infer generics, so describe `items` explicitly for each model. */
export function ApiPaginatedResponse(model: Type<unknown>): MethodDecorator {
  return applyDecorators(
    ApiExtraModels(PaginatedResponseDto, model),
    ApiOkResponse({
      schema: {
        allOf: [
          { $ref: getSchemaPath(PaginatedResponseDto) },
          { properties: { items: { type: 'array', items: { $ref: getSchemaPath(model) } } } },
        ],
      },
    }),
  );
}
