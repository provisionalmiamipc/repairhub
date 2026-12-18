import { PagedList, PageControlsComponent } from '../../shared/components/paged-list';
import {
  Component,
  OnInit,
  OnDestroy,
  signal,
  computed,
  inject
} from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { Subject } from 'rxjs';
import { takeUntil } from 'rxjs/operators';
import { Customers } from '../../shared/models/Customers';
import { CustomersService } from '../../shared/services/customers.service';
import { trigger, transition, style, animate } from '@angular/animations';

@Component({
  selector: 'app-customers-list-modern',
  standalone: true,
  imports: [CommonModule, PageControlsComponent, FormsModule],
  templateUrl: './customers-list-modern.component.html',
  styleUrl: './customers-list-modern.component.scss',
  animations: [
    trigger('fadeInUp', [
      transition(':enter', [
        style({ opacity: 0, transform: 'translateY(10px)' }),
        animate('300ms ease-out', style({ opacity: 1, transform: 'translateY(0)' }))
      ])
    ]),
    trigger('slideDown', [
      transition(':enter', [
        style({ opacity: 0, transform: 'translateY(-10px)' }),
        animate('300ms ease-out', style({ opacity: 1, transform: 'translateY(0)' }))
      ])
    ]),
    trigger('cardEnter', [
      transition(':enter', [
        style({ opacity: 0, transform: 'scale(0.95)' }),
        animate('300ms ease-out', style({ opacity: 1, transform: 'scale(1)' }))
      ])
    ])
  ]
})
export class CustomersListModernComponent implements OnInit, OnDestroy {
  private router = inject(Router);
  private customersService = inject(CustomersService);

  // Signals State Management
  readonly list = new PagedList<Customers>(25, (page, limit) =>
    this.customersService.getPage({page, limit, search: this.searchQuery(), type: this.filterType(), sort: this.sortBy()}));
  readonly isLoading = this.list.loading;
  readonly deleteError = signal<string | null>(null);
  readonly error = computed(() => this.list.error() ? 'Error loading customers. Try again.' : this.deleteError());
  searchQuery = signal('');
  filterType = signal('all');
  sortBy = signal('name');
  // viewMode: 'professional' = list/table view, 'cards' = card view
  viewMode = signal<'professional' | 'cards'>('professional');

  private destroy$ = new Subject<void>();
  readonly isEmptyState = computed(() => !this.list.data().length && !this.isLoading());

  ngOnInit() { this.list.load(); }

  ngOnDestroy() {
    this.destroy$.next();
    this.destroy$.complete();
  }

  onSearchChange(query: string) {
    this.searchQuery.set(query);
    this.list.load(1, 350);
  }

  setView(mode: 'professional' | 'cards') {
    this.viewMode.set(mode);
  }

  onFilterChange(filter: string) {
    this.filterType.set(filter);
    this.list.load();
  }

  onSortChange(sort: string) {
    this.sortBy.set(sort);
    this.list.load();
  }

  onNew() {
    this.router.navigate(['/customers/new']);
  }

  onEdit(customer: Customers) {
    this.router.navigate([`/customers/${customer.id}/edit`]);
  }

  onView(customer: Customers) {
    this.router.navigate([`/customers/${customer.id}`]);
  }

  onDelete(customer: Customers) {
    const fullName = `${customer.firstName} ${customer.lastName}`;
    if (confirm(`Are you sure you want to delete customer "${fullName}"?`)) {
      this.customersService
        .delete(customer.id)
        .pipe(takeUntil(this.destroy$))
        .subscribe({
          next: () => {
            this.list.load(this.list.page());
          },
          error: (err) => {
            console.error('Error deleting customer:', err);
            this.deleteError.set('Error deleting customer. Try again.');
          }
        });
    }
  }

  retryLoad() {
    this.deleteError.set(null);
    this.list.load(this.list.page());
  }
}
