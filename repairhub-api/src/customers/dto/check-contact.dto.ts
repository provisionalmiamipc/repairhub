import { PickType } from '@nestjs/mapped-types';
import { IsInt, IsOptional, Max, Min } from 'class-validator';
import { CreateCustomerDto } from './create-customer.dto';

export class CheckContactDto extends PickType(CreateCustomerDto, [
  'centerId',
  'email',
  'phone',
] as const) {
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(2147483647)
  excludeId?: number;
}
