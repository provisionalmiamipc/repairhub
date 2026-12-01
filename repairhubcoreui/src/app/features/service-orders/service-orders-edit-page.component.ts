import { Component } from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import { ServiceOrdersService } from '../../shared/services/service-orders.service';
import { ServiceOrders } from '../../shared/models/ServiceOrders';
import { ServiceOrdersFormComponent } from './service-orders-form.component';
import { CommonModule } from '@angular/common';
import { ToastService } from '../../shared/services/toast.service';
import { finalize } from 'rxjs';

@Component({
  selector: 'app-service-orders-edit-page',
  standalone: true,
  imports: [CommonModule, ServiceOrdersFormComponent],
  template: `
    
    <app-service-orders-form
      [serviceOrder]="serviceOrder"
      (save)="onSave($event)"
    ></app-service-orders-form>
  `,
})
export class ServiceOrdersEditPageComponent {
  serviceOrder: ServiceOrders | null = null;
  isNew = false;
  private isSaving = false;

  constructor(
    private service: ServiceOrdersService,
    private router: Router,
    private route: ActivatedRoute,
    private toast: ToastService,
  ) {
    const id = this.route.snapshot.paramMap.get('id');
    if (id === 'new' || id === null) {
      this.isNew = true;
    } else {
      this.service.getById(+id).subscribe(o => (this.serviceOrder = o));
    }
  }

  onSave(payload: any) {
    if (this.isSaving || (!this.isNew && !this.serviceOrder)) return;

    const data = payload?.data ?? payload;
    const images = payload?.images ?? [];
    const deleteImageIds = payload?.deleteImageIds ?? [];
    const request = this.isNew
      ? this.service.createWithImages(data, images)
      : this.service.updateWithImages(this.serviceOrder!.id, data, images, deleteImageIds);

    this.isSaving = true;
    request.pipe(finalize(() => this.isSaving = false)).subscribe({
      next: () => this.router.navigate([this.isNew ? '../' : '../../'], { relativeTo: this.route }),
      error: err => this.toast.error(err?.error?.message || err?.message || 'Error saving order'),
    });
  }
}
