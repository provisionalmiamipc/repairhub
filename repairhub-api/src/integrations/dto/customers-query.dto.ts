import { Transform, TransformFnParams } from 'class-transformer';
import {
  IsInt,
  IsISO8601,
  IsOptional,
  Matches,
  Max,
  Min,
} from 'class-validator';

// Leer el valor original antes de la conversión implícita del ValidationPipe.
function decimal({ obj, key }: TransformFnParams) {
  const raw = obj[key];
  return typeof raw === 'string' && /^\d+$/.test(raw) ? Number(raw) : NaN;
}

export class CustomersQueryDto {
  @IsOptional()
  @Transform(decimal)
  @IsInt()
  @Min(0)
  @Max(2147483647)
  afterId?: number;

  @IsOptional()
  @Transform(decimal)
  @IsInt()
  @Min(1)
  @Max(200)
  limit?: number;

  @IsOptional()
  @IsISO8601({ strict: true, strictSeparator: true })
  @Matches(
    /^\d{4}-\d{2}-\d{2}T(?:[01]\d|2[0-3]):\d{2}:\d{2}(?:\.\d{1,3})?(?:Z|[+-]\d{2}:[0-5]\d)$/,
  )
  updatedSince?: string;
}
