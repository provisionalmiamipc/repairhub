import { Component, computed, DestroyRef, inject, input, output, signal } from '@angular/core';
import { Observable, Subscription, switchMap, timer } from 'rxjs';

export interface Page<T> {
  data: T[];
  total: number;
  page: number;
  limit: number;
}

export class PagedList<T, P extends Page<T> = Page<T>> {
  readonly data = signal<T[]>([]);
  readonly total = signal(0);
  readonly page = signal(1);
  readonly loading = signal(false);
  readonly error = signal(false);
  private request?: Subscription;

  constructor(readonly limit: number, private fetch: (page: number, limit: number) => Observable<P>,
              private onResult?: (result: P) => void) {
    inject(DestroyRef).onDestroy(() => this.request?.unsubscribe());
  }

  load(page = 1, delay = 0) {
    this.request?.unsubscribe();
    this.error.set(false);
    this.loading.set(true);
    this.request = timer(delay).pipe(switchMap(() => this.fetch(page, this.limit))).subscribe({
      next: result => {
        const last = Math.max(1, Math.ceil(result.total / this.limit));
        if (page > last) return this.load(last);
        this.onResult?.(result);
        this.data.set(result.data);
        this.total.set(result.total);
        this.page.set(page);
        this.loading.set(false);
      },
      error: () => {
        this.error.set(true);
        this.loading.set(false);
      }
    });
  }
}

@Component({
  selector: 'app-page-controls',
  standalone: true,
  template: `
    @if (total()) {
      <nav class="d-flex align-items-center justify-content-between flex-wrap gap-2 py-3" aria-label="Pagination">
        <span class="small text-body-secondary" aria-live="polite">
          Showing {{ (page()-1)*limit()+1 }}–{{ end() }} of {{ total() }} {{ label() }}
        </span>
        @if (last() > 1) {
          <div class="btn-group btn-group-sm">
            <button type="button" class="btn btn-outline-secondary" aria-label="First page"
              [disabled]="page() === 1" (click)="changePage.emit(1)">«</button>
            <button type="button" class="btn btn-outline-secondary" aria-label="Previous page"
              [disabled]="page() === 1" (click)="changePage.emit(page()-1)">‹</button>
            @for (number of numbers(); track $index) {
              <button type="button" class="btn btn-outline-primary" [class.active]="number === page()"
                [attr.aria-current]="number === page() ? 'page' : null"
                (click)="changePage.emit(number)">{{ number }}</button>
            }
            <button type="button" class="btn btn-outline-secondary" aria-label="Next page"
              [disabled]="page() === last()" (click)="changePage.emit(page()+1)">›</button>
            <button type="button" class="btn btn-outline-secondary" aria-label="Last page"
              [disabled]="page() === last()" (click)="changePage.emit(last())">»</button>
          </div>
        }
      </nav>
    }`
})
export class PageControlsComponent {
  readonly page = input.required<number>();
  readonly limit = input.required<number>();
  readonly total = input.required<number>();
  readonly label = input.required<string>();
  readonly changePage = output<number>();
  readonly end = computed(() => Math.min(this.total(), this.page() * this.limit()));
  readonly last = computed(() => Math.ceil(this.total()/this.limit()));
  readonly numbers = computed(() => {
    const start = Math.max(1, Math.min(this.page()-2, this.last()-4));
    return Array.from({length: Math.min(5, this.last())}, (_, i) => start+i);
  });
}
