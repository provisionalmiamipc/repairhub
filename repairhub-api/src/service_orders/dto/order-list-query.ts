import {
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
} from 'class-validator';
import { ListQuery } from '../../common/list-query';

export class OrderListQuery extends ListQuery {
  @IsOptional()
  @IsIn(['all', 'active', 'completed', 'canceled'])
  status: 'all' | 'active' | 'completed' | 'canceled' = 'active';

  @IsOptional()
  @IsIn(['date', 'orderCode', 'customer', 'totalCost'])
  sort: 'date' | 'orderCode' | 'customer' | 'totalCost' = 'date';

  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(2147483647)
  deviceId?: number;

  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(2147483647)
  storeId?: number;

  @IsOptional()
  @IsString()
  @MaxLength(100)
  subStatus?: string;
}

export class ModelQuery {
  @IsInt()
  @Min(1)
  @Max(2147483647)
  deviceId: number;

  @IsInt()
  @Min(1)
  @Max(2147483647)
  deviceBrandId: number;

  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(2147483647)
  excludeId?: number;

  @IsOptional()
  @IsString()
  @MaxLength(255)
  search?: string;
}
