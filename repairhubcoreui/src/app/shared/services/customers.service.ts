import { Page } from '../components/paged-list';
import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { BaseService } from './base.service';
import { Customers } from '../models/Customers';
import { environment } from '../../../environments/environment';
import { CacheManagerService } from '../store/cache-manager.service';

export type ContactConflicts = Partial<Record<'email' | 'phone',
  Pick<Customers, 'firstName' | 'lastName' | 'customerCode'>>>;

@Injectable({ providedIn: 'root' })
export class CustomersService extends BaseService<Customers> {
  protected apiUrl = `${environment.apiUrl}/api/customers`;

  checkContact(contact: {centerId: number; excludeId?: number; email?: string; phone?: string}) {
    return this.http.post<ContactConflicts>(`${this.apiUrl}/check-contact`, contact);
  }

  getPage(params: Record<string, string | number>) {
    return this.http.get<Page<Customers>>(`${this.apiUrl}/page`, { params });
  }

  constructor(http: HttpClient, cache: CacheManagerService) {
    super(http, cache);
  }
}
