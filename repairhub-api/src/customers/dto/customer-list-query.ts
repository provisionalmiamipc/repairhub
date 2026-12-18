import { IsIn, IsOptional } from 'class-validator';
import { ListQuery } from '../../common/list-query';

export class CustomerListQuery extends ListQuery {
  @IsOptional()
  @IsIn(['all', 'b2b', 'b2c'])
  type: 'all' | 'b2b' | 'b2c' = 'all';

  @IsOptional()
  @IsIn(['name', 'code', 'city'])
  sort: 'name' | 'code' | 'city' = 'name';
}
