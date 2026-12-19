import { Controller, Get, Post, Body, Patch, Param, Delete, Query, HttpCode } from '@nestjs/common';
import { CheckContactDto } from './dto/check-contact.dto';
import { CustomerListQuery } from './dto/customer-list-query';
import { CustomersService } from './customers.service';
import { CreateCustomerDto } from './dto/create-customer.dto';
import { UpdateCustomerDto } from './dto/update-customer.dto';

@Controller('customers')
export class CustomersController {
  constructor(private readonly customersService: CustomersService) {}

  @Post()
  create(@Body() createCustomerDto: CreateCustomerDto) {
    return this.customersService.create(createCustomerDto);
  }

  @Post('check-contact')
  @HttpCode(200)
  checkContact(@Body() dto: CheckContactDto) {
    return this.customersService.checkContact(dto);
  }

  @Get()
  findAll() {
    return this.customersService.findAll();
  }

  @Get('page')
  page(@Query() query: CustomerListQuery) {
    return this.customersService.page(query);
  }

  @Get(':id')
  findOne(@Param('id') id: number) {
    return this.customersService.findOne(id);
  }

  @Patch(':id')
  update(@Param('id') id: number, @Body() updateCustomerDto: UpdateCustomerDto) {
    return this.customersService.update(id, updateCustomerDto);
  }

  @Delete(':id')
  remove(@Param('id') id: number) {
    return this.customersService.remove(id);
  }
}
