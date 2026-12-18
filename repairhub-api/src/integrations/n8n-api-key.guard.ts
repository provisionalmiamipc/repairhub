import {
  CanActivate,
  ExecutionContext,
  HttpException,
  HttpStatus,
  Injectable,
  ServiceUnavailableException,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { createHash, timingSafeEqual } from 'node:crypto';
import type { Request, Response } from 'express';

function digest(value: string) {
  return createHash('sha256').update(value).digest();
}

@Injectable()
export class N8nApiKeyGuard implements CanActivate {
  private resetAt = 0;
  private attempts = { valid: 0, invalid: 0 };

  constructor(private readonly config: ConfigService) {}

  canActivate(context: ExecutionContext): boolean {
    const http = context.switchToHttp();
    const expected = this.config.get<string>('N8N_INTEGRATION_API_KEY');
    if (!expected?.trim()) throw new ServiceUnavailableException();

    const key = http.getRequest<Request>().headers['x-api-key'];
    const valid =
      typeof key === 'string' && timingSafeEqual(digest(key), digest(expected));

    // Una sola credencial por instancia. Los fallos no agotan el cupo de n8n.
    const now = Date.now();
    if (now >= this.resetAt) {
      this.resetAt = now + 60000;
      this.attempts = { valid: 0, invalid: 0 };
    }
    if (++this.attempts[valid ? 'valid' : 'invalid'] > 60) {
      http
        .getResponse<Response>()
        .setHeader('Retry-After', Math.ceil((this.resetAt - now) / 1000));
      throw new HttpException(
        'Demasiadas solicitudes',
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }
    if (!valid) throw new UnauthorizedException();
    return true;
  }
}
