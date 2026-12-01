import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { concatMap, from, map, switchMap, tap, timeout, toArray } from 'rxjs';
import { BaseService } from './base.service';
import { PaymentLinkRequest, ServiceOrderPaymentLink, ServiceOrders } from '../models/ServiceOrders';
import { environment } from '../../../environments/environment';
import { CacheManagerService } from '../store/cache-manager.service';
import { isServiceOrderSignature, prepareServiceOrderImage } from './service-order-image';

@Injectable({ providedIn: 'root' })
export class ServiceOrdersService extends BaseService<ServiceOrders> {
  protected apiUrl = `${environment.apiUrl}/api/service-orders`;

  constructor(http: HttpClient, cache: CacheManagerService) {
    super(http, cache);
  }

  resendEmail(id: number) {
    return this.http.post<any>(`${this.apiUrl}/${id}/resend-email`, {}).pipe(timeout(30000));
  }

  generateEstimate(defectivePart: string) {
    return this.http.post<{ defectivePart: string; estimated: string }>(
      `${this.apiUrl}/generate-estimate`,
      { defectivePart },
    ).pipe(timeout(30000));
  }

  downloadPdf(id: number) {
    return this.http.get(`${this.apiUrl}/${id}/pdf`, { responseType: 'blob' }).pipe(timeout(30000));
  }

  getByCustomer(customerId: number) {
    return this.http.get<ServiceOrders[]>(`${this.apiUrl}?customerId=${customerId}`).pipe(timeout(30000));
  }

  getPaymentLinks(id: number) {
    return this.http.get<ServiceOrderPaymentLink[]>(`${this.apiUrl}/${id}/payment-links`).pipe(timeout(30000));
  }

  createPaymentLink(id: number, request: PaymentLinkRequest) {
    return this.http.post<ServiceOrderPaymentLink>(`${this.apiUrl}/${id}/payment-links`, request).pipe(timeout(30000));
  }

  retryPaymentLink(serviceOrderId: number, linkId: number) {
    return this.http.post<ServiceOrderPaymentLink>(
      `${this.apiUrl}/${serviceOrderId}/payment-links/${linkId}/retry`,
      {},
    ).pipe(timeout(30000));
  }

  deletePaymentLink(serviceOrderId: number, linkId: number) {
    return this.http.delete<ServiceOrderPaymentLink>(
      `${this.apiUrl}/${serviceOrderId}/payment-links/${linkId}`,
    ).pipe(timeout(30000));
  }

  createWithImages(data: Partial<ServiceOrders>, images: File[]) {
    return this.prepareFormData(data, images).pipe(
      switchMap(body => this.http.post<ServiceOrders>(this.apiUrl, body)),
      tap((newItem) => {
        const current = this.dataSubject.getValue();
        this.dataSubject.next([...current, newItem]);
        this.selectedSubject.next(newItem);
        this.cache.invalidatePattern(`^${this.apiUrl.replace(/\//g, '\\/')}:`);
      }),
    );
  }

  updateWithImages(id: number, data: Partial<ServiceOrders>, images: File[], deleteImageIds: number[]) {
    return this.prepareFormData(data, images, deleteImageIds)
      .pipe(
        switchMap(body => this.http.patch<ServiceOrders>(`${this.apiUrl}/${id}`, body)),
        tap((updated) => {
          const current = this.dataSubject.getValue();
          const index = current.findIndex((item) => item.id === id);
          if (index !== -1) {
            current[index] = updated;
            this.dataSubject.next([...current]);
          }
          this.selectedSubject.next(updated);
          this.cache.invalidatePattern(`^${this.apiUrl.replace(/\//g, '\\/')}:`);
        }),
      );
  }

  private prepareFormData(data: Partial<ServiceOrders>, images: File[], deleteImageIds: number[] = []) {
    const orderData = JSON.stringify(data);
    const ids = [...deleteImageIds];
    return from([...images]).pipe(
      concatMap(prepareServiceOrderImage),
      toArray(),
      map(files => {
        const formData = new FormData();
        formData.append('data', orderData);
        ids.forEach(id => formData.append('deleteImageIds', String(id)));
        files.forEach(file => {
          formData.append('images', file);
          formData.append('imageKinds', isServiceOrderSignature(file) ? 'signature' : 'image');
        });
        return formData;
      }),
    );
  }
}
