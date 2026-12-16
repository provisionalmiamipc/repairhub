import { CurrencyPipe } from '@angular/common';
import { Component, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { finalize } from 'rxjs';

import { Invoice } from '../../shared/models/Invoice';
import { InvoicesService } from '../../shared/services/invoices.service';

@Component({
  standalone: true,
  imports: [CurrencyPipe, RouterLink],
  styleUrl: './finance-overview.component.css',
  templateUrl: './finance-overview.component.html',
})
export class FinanceOverviewComponent {
  private readonly invoicesService = inject(InvoicesService);
  private readonly invoices = signal<Invoice[]>([]);
  readonly loading = signal(false);
  readonly loadFailed = signal(false);

  readonly sections: ReadonlyArray<{ name: string; icon: string; route?: string; showReceivables?: boolean }> = [
    { name: 'Facturación', icon: 'bi-receipt', route: '/invoices' },
    { name: 'Ingresos por canal', icon: 'bi-wallet2' },
    { name: 'Gasto', icon: 'bi-cash-stack' },
    { name: 'Cuentas por cobrar', icon: 'bi-clock-history', showReceivables: true },
    { name: 'Cuentas por pagar', icon: 'bi-credit-card' },
    { name: 'Nómina', icon: 'bi-people' },
    { name: 'Inventario', icon: 'bi-box-seam', route: '/items' },
    { name: 'Ganancias y pérdidas', icon: 'bi-bar-chart-line' },
    { name: 'Conciliación bancaria', icon: 'bi-bank' },
    { name: 'Cierre mensual', icon: 'bi-calendar-check' },
  ];

  readonly issued = computed(() => this.invoices().filter(invoice => invoice.status === 'issued'));
  readonly paid = computed(() => this.invoices().filter(invoice => invoice.status === 'paid'));
  readonly issuedTotal = computed(() => this.sumTotals(this.issued()));
  readonly paidTotal = computed(() => this.sumTotals(this.paid()));

  readonly receivablesOpen = signal(false);

  openReceivables(): void {
    if (!this.receivablesOpen()) {
      this.receivablesOpen.set(true);
      this.load();
    }
  }

  load(): void {
    this.loading.set(true);
    this.loadFailed.set(false);
    this.invoicesService.getAll().pipe(
      finalize(() => this.loading.set(false)),
    ).subscribe({
      next: invoices => this.invoices.set(invoices),
      error: () => this.loadFailed.set(true),
    });
  }

  private sumTotals(invoices: Invoice[]): number {
    return invoices.reduce((cents, invoice) => cents + Math.round(Number(invoice.total) * 100), 0) / 100;
  }
}
