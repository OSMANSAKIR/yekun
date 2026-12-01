import { Type } from 'class-transformer';
import { IsInt, Max, Min } from 'class-validator';

export const MAX_PAGE_SIZE = 100;

export class PaginationQueryDto {
  /** 1-based page number */
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page: number = 1;

  /** Items per page, capped to keep every query bounded */
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(MAX_PAGE_SIZE)
  size: number = 20;

  get skip(): number {
    return (this.page - 1) * this.size;
  }
}

export interface PageResult<T> {
  items: T[];
  totalItems: number;
}
