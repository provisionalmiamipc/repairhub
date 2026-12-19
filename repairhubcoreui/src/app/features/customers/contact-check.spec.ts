import { TestBed, fakeAsync, tick } from '@angular/core/testing';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { ActivatedRoute } from '@angular/router';
import { of, Subject, throwError } from 'rxjs';
import { CustomersFormModernComponent } from './customers-form-modern.component';
import { CustomersFormComponent } from './customers-form.component';
import { CustomersService } from '../../shared/services/customers.service';
import { CentersService } from '../../shared/services/centers.service';
import { StoresService } from '../../shared/services/stores.service';
import { AuthService } from '../../shared/services/auth.service';
import { PermissionsService } from '../../shared/services/permissions.service';

describe('Customer contact validation', () => {
  const match = { firstName: 'Ana', lastName: 'Test', customerCode: 'CU00123' };
  const checkContact = jasmine.createSpy();
  const create = jasmine.createSpy();
  beforeEach(() => {
    checkContact.calls.reset();
    checkContact.and.returnValue(of({ email: match }));
    TestBed.configureTestingModule({
      providers: [
        provideNoopAnimations(),
        { provide: CustomersService, useValue: { checkContact, create } },
        { provide: AuthService, useValue: { getUserType: () => 'user', getCurrentEmployee: () => null } },
        { provide: CentersService, useValue: { getAll: () => of([]) } },
        { provide: StoresService, useValue: { getAll: () => of([]) } },
        { provide: PermissionsService, useValue: {} },
        { provide: ActivatedRoute, useValue: { snapshot: { paramMap: { get: () => null } } } },
      ],
    });
  });

  it('blocks conflicting contacts in the wizard and shows the matching code', fakeAsync(() => {
    const fixture = TestBed.createComponent(CustomersFormModernComponent);
    fixture.detectChanges();
    const form = fixture.componentInstance;
    form.currentStep.set(2);
    form.customerForm.patchValue({ centerId: '1', email: 'ana@example.com', phone: '(555) 111-2222' });
    tick(349);
    expect(checkContact).not.toHaveBeenCalled();
    expect(form.canProceedToNextStep()).toBeFalse();
    tick(1);
    fixture.detectChanges();
    expect(checkContact).toHaveBeenCalledWith(jasmine.objectContaining({ centerId: 1, phone: '5551112222' }));
    expect(fixture.nativeElement.textContent).toContain('Ana Test (CU00123)');
    form.onSubmit();
    expect(create).not.toHaveBeenCalled();
    checkContact.and.returnValue(of({}));
    form.customerForm.patchValue({ email: 'other@example.com' });
    tick(350);
    expect(form.canProceedToNextStep()).toBeTrue();
  }));

  it('excludes the edited ID and cancels a stale check when the center changes', fakeAsync(() => {
    const old = new Subject();
    checkContact.and.returnValues(old, of({}));
    const fixture = TestBed.createComponent(CustomersFormComponent);
    fixture.componentRef.setInput('customer', { ...match, id: 9, email: 'ana@example.com', centerId: 1 });
    fixture.detectChanges();
    tick(350);
    expect(checkContact).toHaveBeenCalledWith(jasmine.objectContaining({ excludeId: 9, centerId: 1 }));
    fixture.componentInstance.customerForm.patchValue({ centerId: 2 });
    tick(350);
    old.next({ email: match });
    expect(fixture.componentInstance.contact.blocked()).toBeFalse();
    expect(checkContact.calls.mostRecent().args[0].centerId).toBe(2);
  }));

  it('handles unavailable previews and allows correction after a server conflict', fakeAsync(() => {
    checkContact.and.returnValue(throwError(() => Error()));
    const fixture = TestBed.createComponent(CustomersFormComponent);
    fixture.detectChanges();
    const form = fixture.componentInstance;
    form.customerForm.patchValue({ centerId: 1, phone: '5551112222' });
    tick(350);
    expect(form.contact.unavailable()).toBeTrue();
    expect(form.contact.blocked()).toBeFalse();
    form.isSubmitting = true;
    form.saveFailed({ status: 409, error: { conflicts: { phone: match } } });
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('Ana Test (CU00123)');
    expect(form.isSubmitting).toBeFalse();
    expect(form.contact.blocked()).toBeTrue();
    form.customerForm.patchValue({ phone: '' });
    expect(form.contact.blocked()).toBeFalse();
  }));
});
