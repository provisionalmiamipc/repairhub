import { PagedList, PageControlsComponent } from '../../shared/components/paged-list';
import { Component, signal, computed, OnInit, inject, OnDestroy } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ReactiveFormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { trigger, transition, style, animate } from '@angular/animations';
import { ServiceOrders } from '../../shared/models/ServiceOrders';
import { ServiceOrdersService, OrderPage } from '../../shared/services/service-orders.service';
import { AuthService } from '../../shared/services/auth.service';
import { ToastService } from '../../shared/services/toast.service';
import { Subject } from 'rxjs';
import { takeUntil } from 'rxjs/operators';

interface ListState {
  isLoading: boolean;
  error: string | null;
}

@Component({
  selector: 'app-service-orders-list-modern',
  standalone: true,
  imports: [CommonModule, PageControlsComponent, ReactiveFormsModule],
  templateUrl: './service-orders-list-modern.component.html',
  styleUrls: ['./service-orders-list-modern.component.scss'],
  animations: [
    trigger('fadeInUp', [
      transition(':enter', [
        style({ opacity: 0, transform: 'translateY(20px)' }),
        animate('400ms cubic-bezier(0.4, 0, 0.2, 1)', style({ opacity: 1, transform: 'translateY(0)' }))
      ])
    ]),
    trigger('slideDown', [
      transition(':enter', [
        style({ opacity: 0, transform: 'translateY(-10px)' }),
        animate('300ms cubic-bezier(0.4, 0, 0.2, 1)', style({ opacity: 1, transform: 'translateY(0)' }))
      ])
    ])
  ]
})
export class ServiceOrdersListModernComponent implements OnInit, OnDestroy {
  private serviceOrdersService = inject(ServiceOrdersService);
  public authService = inject(AuthService);
  private toastService = inject(ToastService);
  private router = inject(Router);
  private destroy$ = new Subject<void>();
  readonly listState = signal<ListState>({ isLoading: false, error: null });
  readonly deviceFilterOptions = signal<OrderPage['filters']['devices']>([]);
  readonly storeFilterOptions = signal<OrderPage['filters']['stores']>([]);
  readonly subStatusFilterOptions = signal<string[]>([]);
  readonly list = new PagedList<ServiceOrders, OrderPage>(20, (page, limit) =>
    this.serviceOrdersService.getPage({
      page, limit, search: this.searchQuery(), status: this.filterStatus(), sort: this.sortBy(),
      subStatus: this.filterSubStatus(),
      ...(this.filterDevice() && { deviceId: this.filterDevice() }),
      ...(this.filterStore() && { storeId: this.filterStore() }),
    }), ({ filters }) => {
      this.deviceFilterOptions.set(filters.devices.sort((a,b) => a.name.localeCompare(b.name)));
      this.storeFilterOptions.set(filters.stores.sort((a,b) => a.name.localeCompare(b.name)));
      this.subStatusFilterOptions.set(filters.statuses);
    });
  readonly searchQuery = signal('');
  readonly filterStatus = signal<'all' | 'active' | 'completed' | 'canceled'>('active');
  readonly filterDevice = signal<number | 0>(0);
  readonly filterStore = signal<number | 0>(0);
  readonly filterSubStatus = signal<string>('all');
  readonly filtersExpanded = signal(false);
  readonly sortBy = signal<'orderCode' | 'customer' | 'date' | 'totalCost'>('date');

  // View mode: 'professional' is the default (2026 professional list view)
  readonly viewMode = signal<'professional' | 'modern'>('professional');
  readonly isProfessional = computed(() => this.viewMode() === 'professional');

  isLoading = computed(() => this.list.loading() || this.listState().isLoading);
  error = computed(() => this.list.error() ? "Error loading service orders" : this.listState().error);
  readonly activeFiltersCount = computed(() => {
    let count = 0;
    if (this.filterStatus() !== 'active') count += 1;
    if (this.filterDevice() !== 0) count += 1;
    if (this.filterStore() !== 0) count += 1;
    if (this.filterSubStatus() !== 'all') count += 1;
    return count;
  });

  readonly isEmptyState = computed(() => !this.list.data().length && !this.isLoading());

  ngOnInit() { this.list.load(); }

  ngOnDestroy() {
    this.destroy$.next();
    this.destroy$.complete();
  }

  onSearchChange(query: string): void {
    this.searchQuery.set(query);
    this.list.load(1, 350);
  }

  refreshList(): void {
    this.listState.set({ isLoading: false, error: null });
    this.list.load(this.list.page());
  }

  toggleFilters(): void {
    this.filtersExpanded.update(value => !value);
  }

  clearFilters(): void {
    this.filterStatus.set('active');
    this.filterDevice.set(0);
    this.filterStore.set(0);
    this.filterSubStatus.set('all');
    this.list.load();
  }

  onFilterChange(status: 'all' | 'active' | 'completed' | 'canceled'): void {
    this.filterStatus.set(status);
    this.list.load();
  }

  onDeviceFilterChange(deviceId: string): void {
    this.filterDevice.set(Number(deviceId));
    this.list.load();
  }

  onStoreFilterChange(storeId: string): void {
    this.filterStore.set(Number(storeId));
    this.list.load();
  }

  onSubStatusFilterChange(subStatus: string): void {
    this.filterSubStatus.set(subStatus);
    this.list.load();
  }

  onSortChange(field: 'orderCode' | 'customer' | 'date' | 'totalCost'): void {
    this.sortBy.set(field);
    this.list.load();
  }

  goToNew(): void {
    this.router.navigate(['/service-orders/new']);
  }

  toggleViewMode(): void {
    this.viewMode.set(this.viewMode() === 'professional' ? 'modern' : 'professional');
  }

  goToEdit(order: ServiceOrders): void {
    this.router.navigate(['/service-orders', order.id, 'edit']);
  }

  goToDetail(order: ServiceOrders): void {
    this.router.navigate(['/service-orders', order.id]);
  }

  openPdf(order: ServiceOrders): void {
    if (!order?.id) return;
    this.serviceOrdersService.downloadPdf(order.id).pipe(takeUntil(this.destroy$)).subscribe({
      next: blob => {
        const url = URL.createObjectURL(blob);
        window.open(url, '_blank');
        setTimeout(() => URL.revokeObjectURL(url), 30000);
      },
      error: err => this.toastService.error(err?.error?.message || 'Error opening service order PDF'),
    });
  }

  deleteServiceOrder(order: ServiceOrders): void {
    (async () => {
      const ok = await this.showConfirm(`Delete order ${order.orderCode}`,
        `Are you sure you want to delete order ${order.orderCode}?`);
      if (!ok) return;
      this.serviceOrdersService.delete(order.id).pipe(takeUntil(this.destroy$)).subscribe({
        next: () => {
          this.refreshList();
        },
        error: (err) => {
          this.listState.update(s => ({
            ...s,
            error: err?.error?.message || 'Error deleting order'
          }));
        }
      });
    })();
  }

  resendOrderEmail(order: ServiceOrders): void {
    if (!order || !order.id) return;
    (async () => {
      const ok = await this.showConfirm(`Resend email ${order.orderCode}`,
        `Resend creation email for order ${order.orderCode}?`);
      if (!ok) return;

      this.listState.update(s => ({ ...s, isLoading: true, error: null }));
      this.serviceOrdersService.resendEmail(order.id).pipe(takeUntil(this.destroy$)).subscribe({
        next: (res) => {
          this.listState.update(s => ({ ...s, isLoading: false }));
          this.listState.update(s => ({ ...s, error: null }));
        },
        error: (err) => {
          this.listState.update(s => ({ ...s, isLoading: false, error: err?.error?.message || 'Error resending email' }));
        }
      });
    })();
  }

  // --- Modal confirm implementation using signals ---
  readonly modalVisible = signal(false);
  readonly modalTitle = signal('');
  readonly modalMessage = signal('');
  private modalResolver: ((value: boolean) => void) | null = null;

  showConfirm(title: string, message: string): Promise<boolean> {
    this.modalTitle.set(title);
    this.modalMessage.set(message);
    this.modalVisible.set(true);
    return new Promise<boolean>(resolve => {
      this.modalResolver = resolve;
    });
  }

  onConfirmModal(): void {
    if (this.modalResolver) this.modalResolver(true);
    this.modalResolver = null;
    this.modalVisible.set(false);
  }

  onCancelModal(): void {
    if (this.modalResolver) this.modalResolver(false);
    this.modalResolver = null;
    this.modalVisible.set(false);
  }

  getStatusBadge(order: ServiceOrders): string {
    if (order.canceled) return 'Canceled';
    if (order.cloused) return 'Completed';
    return 'Active';
  }

  getStatusClass(order: ServiceOrders): string {
    if (order.canceled) return 'status-canceled';
    if (order.cloused) return 'status-completed';
    return 'status-active';
  }

  // Bootstrap badge classes for visual status (kept separate to preserve existing custom classes)
  getStatusBadgeClass(order: ServiceOrders): string {
    if (order.canceled) return 'bg-danger text-white';
    if (order.cloused) return 'bg-success text-white';
    return 'bg-primary text-white';
  }

  getLatestRepairStatus(order: ServiceOrders): string {
    return order.lastRepairStatus?.status || 'No status';
  }

  getRepairStatusIcon(status?: string): string {
    switch (this.normalizeStatus(status)) {
      case 'pending':
        return 'bi bi-clock';
      case 'repaired':
        return 'bi bi-check2-circle';
      case 'in progress':
        return 'bi bi-hourglass-split';
      case 'awaiting parts':
        return 'bi bi-box-seam';
      case 'part received':
        return 'bi bi-box2-heart';
      case 'waiting on customer':
        return 'bi bi-person';
      case 'shipped':
        return 'bi bi-truck';
      case 'delivered':
        return 'bi bi-box-arrow-in-right';
      case 'picked up':
      case 'pickup':
      case 'pick up':
        return 'bi bi-bag-check';
      case 'tech damage':
        return 'bi bi-tools';
      case 'paid':
        return 'bi bi-currency-dollar';
      case 'cancel repair':
        return 'bi bi-x-circle';
      case 'canceled by customer':
        return 'bi bi-person-x';
      case 'non repairable':
        return 'bi bi-exclamation-triangle';
      default:
        return 'bi bi-info-circle';
    }
  }

  private normalizeStatus(status?: string): string {
    return String(status ?? '')
      .trim()
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[-_]+/g, ' ')
      .replace(/\s+/g, ' ');
  }

  shouldShowBin(order: ServiceOrders): boolean {
    if (!String(order.bin ?? '').trim() || order.cloused || order.canceled) return false;

    const latestStatus = this.normalizeStatus(this.getLatestRepairStatus(order));
    return !['pickup', 'pick up', 'picked up', 'recogida', 'recogido', 'delivered', 'entregada', 'entregado'].includes(latestStatus);
  }

  hasWarranty(order: ServiceOrders): boolean {
    return Array.isArray(order.warranties) && order.warranties.length > 0;
  }

  getLatestWarranty(order: ServiceOrders) {
    const warranties = Array.isArray(order.warranties) ? order.warranties : [];
    if (!warranties.length) return null;
    return [...warranties].sort((a, b) =>
      new Date(b.createdAt || b.warrantyStartDate).getTime() -
      new Date(a.createdAt || a.warrantyStartDate).getTime()
    )[0];
  }

  getWarrantyIconClass(order: ServiceOrders): string {
    const warranty = this.getLatestWarranty(order);
    if (!warranty) return 'text-secondary';
    if (warranty.status === 'void') return 'text-danger';
    if (warranty.status === 'expired' || new Date(warranty.warrantyEndDate).getTime() < Date.now()) {
      return 'text-warning';
    }
    return 'text-success';
  }

  getWarrantyTooltip(order: ServiceOrders): string {
    const warranty = this.getLatestWarranty(order);
    if (!warranty) return 'No warranty created';
    const endDate = this.formatDate(warranty.warrantyEndDate);
    if (warranty.status === 'void') {
      return `Warranty voided${warranty.warrantyVoidReason ? ': ' + warranty.warrantyVoidReason : ''}`;
    }
    if (warranty.status === 'expired' || new Date(warranty.warrantyEndDate).getTime() < Date.now()) {
      return `Warranty expired on ${endDate}`;
    }
    return `Warranty active until ${endDate}`;
  }

  private formatDate(value: string | Date | undefined): string {
    if (!value) return '';
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return '';
    return new Intl.DateTimeFormat('en-US', {
      month: '2-digit',
      day: '2-digit',
      year: 'numeric',
    }).format(date);
  }

  formatCurrency(value: number): string {
    return new Intl.NumberFormat('en-US', {
      style: 'currency',
      currency: 'USD',
      minimumFractionDigits: 2,
      maximumFractionDigits: 2
    }).format(value);
  }

}
