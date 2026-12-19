import { computed, DestroyRef, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormGroup } from '@angular/forms';
import { catchError, distinctUntilChanged, map, of, startWith, switchMap, timer } from 'rxjs';
import { ContactConflicts, CustomersService } from '../../shared/services/customers.service';

export class ContactCheck {
  private readonly service = inject(CustomersService);
  private readonly destroy = inject(DestroyRef);
  readonly conflicts = signal<ContactConflicts>({});
  readonly checking = signal(false);
  readonly unavailable = signal(false);
  readonly blocked = computed(() => this.checking() || !!this.conflicts().email || !!this.conflicts().phone);

  watch(form: FormGroup, customerId: () => number | undefined, fixedCenter: () => number | null) {
    form.valueChanges
      .pipe(
        startWith(null),
        map(() => {
          const { centerId, email, phone } = form.getRawValue();
          return {
            centerId: Number(fixedCenter() ?? centerId),
            excludeId: customerId() || undefined,
            email: form.get('email')?.valid && email ? String(email).trim() : undefined,
            phone: form.get('phone')?.valid && phone ? String(phone).replace(/\D/g, '') : undefined,
          };
        }),
        distinctUntilChanged(
          (a, b) =>
            a.email === b.email &&
            a.phone === b.phone &&
            a.centerId === b.centerId &&
            a.excludeId === b.excludeId,
        ),
        switchMap((contact) => {
          this.conflicts.set({});
          this.unavailable.set(false);
          if (!contact.centerId || (!contact.email && !contact.phone)) return of({});
          this.checking.set(true);
          return timer(350).pipe(
            switchMap(() => this.service.checkContact(contact)),
            catchError(() => {
              // Saving still performs the authoritative check inside the transaction.
              this.unavailable.set(true);
              return of({});
            }),
          );
        }),
        takeUntilDestroyed(this.destroy),
      )
      .subscribe((result) => {
        this.conflicts.set(result);
        this.checking.set(false);
      });
  }
}
