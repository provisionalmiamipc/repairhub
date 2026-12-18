import {
  IsInt,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
} from 'class-validator';

export class ListQuery {
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(10000000)
  page: number = 1;

  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(100)
  limit?: number;

  @IsOptional()
  @IsString()
  @MaxLength(200)
  search?: string;
}

// Keep %, _ and backslashes literal, like the previous includes() search.
export function searchPattern(search: string) {
  return '%' + search.trim().replace(/[\\%_]/g, '\\$&') + '%';
}
