import { TestBed, fakeAsync, tick } from '@angular/core/testing';
import { of, Subject, throwError } from 'rxjs';
import { Page, PageControlsComponent, PagedList } from './paged-list';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { CustomersListModernComponent } from '../../features/customers/customers-list-modern.component';
import { CustomerSearchComponent } from '../../features/customers/customer-search.component';
import { ServiceOrdersListModernComponent } from '../../features/service-orders/service-orders-list-modern.component';
import { CustomersService } from '../services/customers.service';
import { ServiceOrdersService } from '../services/service-orders.service';
import { AuthService } from '../services/auth.service';
import { ToastService } from '../services/toast.service';

describe('PagedList', () => {
  it('cancels pending searches and ignores stale responses', fakeAsync(() => {
    const slow = new Subject<Page<number>>();
    const fetch = jasmine.createSpy().and.returnValues(slow, of({data:[8], total:1}));
    const list = TestBed.runInInjectionContext(() => new PagedList<number>(25, fetch));
    list.load();
    tick();
    list.load(1,350);
    tick(200);
    list.load(1,350);
    tick(349);
    expect(fetch).toHaveBeenCalledTimes(1);
    tick(1);
    slow.next({data:[3],page:1,total:1,limit:25});
    expect(list.data()).toEqual([8]);
    expect(list.loading()).toBeFalse();
  }));

  it('recovers from errors and moves back when the last page disappears', fakeAsync(() => {
    const fetch = jasmine.createSpy().and.returnValues(throwError(() => Error()),of({data:[],total:20}),of({data:[1],total:20}));
    const list = TestBed.runInInjectionContext(() => new PagedList<number>(20, fetch));
    list.load(2);
    tick();
    expect(list.error()).toBeTrue();
    list.load(2);
    tick();
    expect(fetch).toHaveBeenCalledWith(1,20);
    expect(list.page()).toBe(1);
    expect(list.error()).toBeFalse();
  }));

  it('shows the correct range and navigates to the last page', () => {
    const fixture = TestBed.createComponent(PageControlsComponent);
    const ref = fixture.componentRef;
    ref.setInput('page',1);
    ref.setInput('total',550);
    ref.setInput('limit',20);
    ref.setInput('label','orders');
    fixture.detectChanges();
    const nav = fixture.nativeElement.querySelector('nav');
    const change = jasmine.createSpy();
    fixture.componentInstance.changePage.subscribe(change);
    expect(nav.textContent).toContain('1–20 of 550 orders');
    expect(nav.querySelector('[aria-label="Previous page"]').disabled).toBeTrue();
    nav.querySelector('[aria-label="Last page"]').click();
    expect(change).toHaveBeenCalledWith(28);
    ref.setInput('page',28);
    fixture.detectChanges();
    expect(nav.textContent).toContain('541–550 of 550 orders');
    expect(nav.querySelector('[aria-label="Next page"]').disabled).toBeTrue();
  });
});


describe('Paged screens', () => {
  const getPage = jasmine.createSpy();
  beforeEach(() => {
    getPage.calls.reset();
    getPage.and.returnValue(of({data:[{id:1,firstName:'Ana',lastName:'Sol',orderCode:'SO1'}],total:55,
      filters:{devices:[{id:4,name:'Tablet'}],stores:[],statuses:['Repaired']}}));
    TestBed.configureTestingModule({providers:[
      provideNoopAnimations(),
      {provide:CustomersService,useValue:{getPage}},
      {provide:ServiceOrdersService,useValue:{getPage}},
      {provide:AuthService,useValue:{isExpert:()=>false}},
      {provide:ToastService,useValue:{}},
    ]});
  });

  it('searches all customers after changing pages', fakeAsync(() => {
    const fixture = TestBed.createComponent(CustomersListModernComponent);
    fixture.detectChanges();
    tick();
    fixture.detectChanges();
    fixture.nativeElement.querySelector('[aria-label="Next page"]').click();
    tick();
    expect(getPage).toHaveBeenCalledWith(jasmine.objectContaining({limit:25,page:2}));
    fixture.componentInstance.onSearchChange('Sol');
    tick(350);
    expect(getPage).toHaveBeenCalledWith(jasmine.objectContaining({page:1,search:'Sol'}));
  }));

  it('sends the selected order filters and keeps all filter options',fakeAsync(()=>{
    const fixture = TestBed.createComponent(ServiceOrdersListModernComponent);
    fixture.detectChanges();
    tick();
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('Tablet');
    fixture.componentInstance.onDeviceFilterChange('4');
    fixture.componentInstance.onFilterChange('completed');
    tick();
    expect(getPage).toHaveBeenCalledWith(jasmine.objectContaining({deviceId:4,status:'completed',page:1,limit:20}));
    fixture.componentInstance.clearFilters();
    tick();
    expect(getPage.calls.mostRecent().args[0].deviceId).toBeUndefined();
  }));

  it('selects the matching customer in the lookup dialog',fakeAsync(()=>{
    const fixture = TestBed.createComponent(CustomerSearchComponent);
    fixture.componentInstance.isModal = true;
    const select = jasmine.createSpy();
    fixture.componentInstance.select.subscribe(select);
    fixture.detectChanges();
    tick();
    fixture.detectChanges();
    expect(getPage).toHaveBeenCalledWith({page:1,limit:10,search:''});
    fixture.nativeElement.querySelector('tbody button').click();
    expect(select).toHaveBeenCalledWith(jasmine.objectContaining({id:1}));
  }));
});
