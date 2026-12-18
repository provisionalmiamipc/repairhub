import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Customer } from '../customers/entities/customer.entity';
import { IntegrationsController } from './integrations.controller';
import { IntegrationsService } from './integrations.service';
import { N8nApiKeyGuard } from './n8n-api-key.guard';

@Module({
  imports: [TypeOrmModule.forFeature([Customer])],
  controllers: [IntegrationsController],
  providers: [IntegrationsService, N8nApiKeyGuard],
})
export class IntegrationsModule {}
