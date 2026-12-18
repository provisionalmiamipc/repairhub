import { Controller, Get, Header, Query, UseGuards } from '@nestjs/common';
import { Public } from '../auth/decorators/public.decorator';
import { CustomersQueryDto } from './dto/customers-query.dto';
import { IntegrationsService } from './integrations.service';
import { N8nApiKeyGuard } from './n8n-api-key.guard';

@Controller('integrations')
export class IntegrationsController {
  constructor(private readonly integrations: IntegrationsService) {}

  @Get('customers')
  @Public() // Omite únicamente JwtAnyGuard.
  @UseGuards(N8nApiKeyGuard)
  @Header('Cache-Control', 'no-store')
  customers(@Query() query: CustomersQueryDto) {
    return this.integrations.customers(query);
  }
}
