import { Customers } from '../../shared/models/Customers';
import { PagedList, PageControlsComponent } from '../../shared/components/paged-list';
import { Component, EventEmitter, Input, Output } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { CustomersService } from '../../shared/services/customers.service';

@Component({
  selector: 'app-customer-search',
  standalone: true,
  imports: [CommonModule, FormsModule, PageControlsComponent],
  templateUrl: './customer-search.component.html',
})
export class CustomerSearchComponent {
  @Input() isModal: boolean = false;
  @Output() select = new EventEmitter<Customers>();
  @Output() cancel = new EventEmitter<void>();

  search = '';
  readonly list = new PagedList<Customers>(10, (page, limit) =>
    this.customersService.getPage({page, limit, search: this.search}));

  constructor(private customersService: CustomersService) {}

  ngOnInit(): void { this.list.load(); }

  onSearchChange() { this.list.load(1, 350); }

  onSelect(c: Customers) { this.select.emit(c); }

  onCancel() {
    this.cancel.emit();
  }
}
