import { Component, signal, computed, OnInit, OnDestroy, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ReactiveFormsModule, FormsModule, FormBuilder, FormGroup, Validators } from '@angular/forms';
import { Router, ActivatedRoute } from '@angular/router';
import { trigger, transition, style, animate } from '@angular/animations';
import {
  PaymentLinkConcept,
  PaymentLinkRequest,
  ServiceOrderImage,
  ServiceOrderPaymentLink,
  ServiceOrders,
} from '../../shared/models/ServiceOrders';
import { SONotes } from '../../shared/models/SONotes';
import { SODiagnostic } from '../../shared/models/SODiagnostic';
import { SOItems } from '../../shared/models/SOItems';
import { RepairStatus } from '../../shared/models/RepairStatus';
import { ReceivedPart } from '../../shared/models/ReceivedPart';
import { Warranty } from '../../shared/models/Warranty';
import { ServiceOrdersService } from '../../shared/services/service-orders.service';
import { CentersService } from '../../shared/services/centers.service';
import { StoresService } from '../../shared/services/stores.service';
import { CustomersService } from '../../shared/services/customers.service';
import { Customers } from '../../shared/models/Customers';
import { DevicesService } from '../../shared/services/devices.service';
import { DeviceBrandsService } from '../../shared/services/device-brands.service';
import { PaymentTypesService } from '../../shared/services/payment-types.service';
import { EmployeesService } from '../../shared/services/employees.service';
import { AuthService } from '../../shared/services/auth.service';
import { SONotesService } from '../../shared/services/so-notes.service';
import { SODiagnosticService } from '../../shared/services/so-diagnostic.service';
import { SOItemsService } from '../../shared/services/so-items.service';
import { RepairStatusService } from '../../shared/services/repair-status.service';
import { ToastService } from '../../shared/services/toast.service';
import { DevicesFormComponent } from '../devices/devices-form.component';
import { DeviceBrandsFormComponent } from '../device-brands/device-brands-form.component';
import { PaymentTypesFormComponent } from '../payment-types/payment-types-form.component';
import { CustomerSearchComponent } from '../customers/customer-search.component';
import { CustomersFormComponent } from '../customers/customers-form.component';
import { SONotesFormComponent } from '../so-notes/so-notes-form.component';
import { SODiagnosticFormComponent } from '../so-diagnostic/so-diagnostic-form.component';
import { SOItemsFormComponent } from '../so-items/so-items-form.component';
import { RepairStatusFormComponent } from '../repair-status/repair-status-form.component';
import { Subject, forkJoin } from 'rxjs';
import { debounceTime, takeUntil, finalize } from 'rxjs/operators';
import { ReceivedPartsService } from '../received-parts/received-parts.service';
import { Centers } from '../../shared/models/Centers';
import { Stores } from '../../shared/models/Stores';
import { RepairCopilotWidgetComponent } from './components/repair-copilot-widget/repair-copilot-widget.component';
import { MediaService } from '../../shared/services/media.service';
import { NavigationHistoryService } from '../../shared/services/navigation-history.service';
import { WarrantiesService } from '../../shared/services/warranties.service';

interface FormState {
  isLoading: boolean;
  isSaving: boolean;
  error: string | null;
  success: boolean;
  isEditMode: boolean;
}

@Component({
  selector: 'app-service-orders-form-modern',
  standalone: true,
  imports: [
    CommonModule,
    ReactiveFormsModule,
    FormsModule,
    DevicesFormComponent,
    DeviceBrandsFormComponent,
    PaymentTypesFormComponent,
    CustomerSearchComponent,
    CustomersFormComponent,
    SONotesFormComponent,
    SODiagnosticFormComponent,
    SOItemsFormComponent,
    RepairStatusFormComponent,
    RepairCopilotWidgetComponent,
    // ReceivedPartsFormComponent removed: using inline modal for received parts
  ],
  templateUrl: './service-orders-form-modern.component.html',
  //styleUrls: ['./service-orders-form-modern.component.scss'],
  animations: [
    trigger('fadeInUp', [
      transition(':enter', [
        style({ opacity: 0, transform: 'translateY(20px)' }),
        animate('400ms cubic-bezier(0.4, 0, 0.2, 1)', style({ opacity: 1, transform: 'translateY(0)' }))
      ])
    ]),
    trigger('slideInFrom', [
      transition(':enter', [
        style({ opacity: 0, transform: 'translateX(-30px)' }),
        animate('300ms cubic-bezier(0.4, 0, 0.2, 1)', style({ opacity: 1, transform: 'translateX(0)' }))
      ])
    ])
  ]
})
export class ServiceOrdersFormModernComponent implements OnInit, OnDestroy {
  private fb = inject(FormBuilder);
  private serviceOrdersService = inject(ServiceOrdersService);
  private centersService = inject(CentersService);
  private storesService = inject(StoresService);
  private customersService = inject(CustomersService);
  private devicesService = inject(DevicesService);
  private deviceBrandsService = inject(DeviceBrandsService);
  private paymentTypesService = inject(PaymentTypesService);
  private employeesService = inject(EmployeesService);
  private soNotesService = inject(SONotesService);
  private soDiagnosticService = inject(SODiagnosticService);
  private soItemsService = inject(SOItemsService);
  private repairStatusService = inject(RepairStatusService);
  private toastService = inject(ToastService);
  public authService = inject(AuthService);
  private router = inject(Router);
  private route = inject(ActivatedRoute);
  private receivedPartsService = inject(ReceivedPartsService);
  private mediaService = inject(MediaService);
  private navigationHistory = inject(NavigationHistoryService);
  private warrantiesService = inject(WarrantiesService);
  private destroy$ = new Subject<void>();

  // Lógica de visibilidad y valores por tipo de usuario
  userType = signal<'user' | 'employee' | null>(null);
  isCenterAdmin = signal<boolean>(false);
  showCenterAndStoreFields = computed(() => this.userType() === 'user');
  showOnlyStoreField = computed(() => this.userType() === 'employee' && this.isCenterAdmin());
  hideLocationFields = computed(() => this.userType() === 'employee' && !this.isCenterAdmin());

  private initializeUserType() {
    const type = this.authService.getUserType();
    this.userType.set(type);
    const employee = this.authService.getCurrentEmployee();
    this.isCenterAdmin.set(!!employee?.isCenterAdmin);
  }

  private applyUserTypeRules() {
    // USER: campos visibles, sin cambios
    if (this.userType() === 'user') {
      this.serviceOrderForm.get('centerId')?.enable();
      this.serviceOrderForm.get('storeId')?.enable();
      this.serviceOrderForm.get('createdById')?.enable();
      return;
    }
    // EMPLOYEE: ocultar ambos campos y setear valores por defecto
    if (this.userType() === 'employee') {
      const employee = this.authService.getCurrentEmployee();
      const createdByControl = this.serviceOrderForm.get('createdById');
      // Solo setear createdById al crear (no en edición) y si está vacío
      if (!this.isEditMode() && employee?.id && !createdByControl?.value) {
        createdByControl?.setValue(employee.id);
      }
      createdByControl?.disable();
      if (employee?.isCenterAdmin) {
        // Solo mostrar storeId, centerId fijo
        this.serviceOrderForm.get('centerId')?.setValue(employee.centerId);
        this.selectedCenterId.set(employee.centerId ?? null);
        this.serviceOrderForm.get('centerId')?.disable();
        this.serviceOrderForm.get('storeId')?.enable();
        // Si el empleado tiene storeId, seleccionarlo por defecto
        if (employee.storeId) {
          this.serviceOrderForm.get('storeId')?.setValue(employee.storeId);
        }
      } else {
        // Ocultar ambos campos, setear ambos por defecto y deshabilitar
        this.serviceOrderForm.get('centerId')?.setValue(employee?.centerId ?? '');
        this.selectedCenterId.set(employee?.centerId ?? null);
        this.serviceOrderForm.get('centerId')?.disable();
        this.serviceOrderForm.get('storeId')?.setValue(employee?.storeId ?? '');
        this.serviceOrderForm.get('storeId')?.disable();
      }
    }
  }

  readonly formState = signal<FormState>({
    isLoading: false,
    isSaving: false,
    error: null,
    success: false,
    isEditMode: false
  });

  readonly currentServiceOrderId = signal<number | null>(null);
  readonly centers = signal<Centers[]>([]);
  readonly stores = signal<Stores[]>([]);
  readonly customers = signal<any[]>([]);
  readonly devices = signal<any[]>([]);
  readonly deviceBrands = signal<any[]>([]);
  readonly paymentTypes = signal<any[]>([]);
  readonly employees = signal<any[]>([]);
  readonly selectedCenterId = signal<number | null>(null);
  readonly serviceOrder = signal<ServiceOrders | null>(null);
  readonly modelSourceOrders = signal<ServiceOrders[]>([]);
  readonly isModelSuggestionsOpen = signal(false);
  readonly modelSuggestionContext = signal({
    deviceId: null as number | null,
    deviceBrandId: null as number | null,
    model: ''
  });
  readonly modelSuggestions = computed(() => {
    const { deviceId, deviceBrandId, model } = this.modelSuggestionContext();
    if (!deviceId || !deviceBrandId) return [];

    const currentOrderId = this.currentServiceOrderId();
    const query = this.normalizeModel(model);
    const suggestions = new Map<string, { label: string; updatedAt: number }>();

    this.modelSourceOrders()
      .filter(order =>
        order.id !== currentOrderId &&
        Number(order.deviceId) === deviceId &&
        Number(order.deviceBrandId) === deviceBrandId &&
        typeof order.model === 'string' &&
        order.model.trim().length > 0
      )
      .forEach(order => {
        const label = order.model.trim();
        const normalizedLabel = this.normalizeModel(label);
        if (query && (!normalizedLabel.includes(query) || normalizedLabel === query)) return;

        const updatedAt = order.updatedAt ? new Date(order.updatedAt).getTime() : 0;
        const existing = suggestions.get(normalizedLabel);
        if (!existing || updatedAt > existing.updatedAt) {
          suggestions.set(normalizedLabel, { label, updatedAt });
        }
      });

    return Array.from(suggestions.values())
      .sort((a, b) => b.updatedAt - a.updatedAt || a.label.localeCompare(b.label))
      .slice(0, 8)
      .map(suggestion => suggestion.label);
  });
  readonly showModelSuggestions = computed(() =>
    this.isModelSuggestionsOpen() &&
    this.modelSuggestions().length > 0 &&
    !this.isFormReadOnly() &&
    !this.isOrderLockedForEditing()
  );
  readonly imageFallbackUrl = 'assets/images/no-image-icon-23483.png';
  readonly maxImages = 12;
  readonly acceptedImageInputTypes =
    'image/jpeg,image/png,image/webp,image/heic,image/heif,.jpg,.jpeg,.png,.webp,.heic,.heif';
  readonly canUseCameraCapture =
    typeof navigator !== 'undefined' &&
    /Android|iPhone|iPad|iPod/i.test(navigator.userAgent);
  selectedImageFiles: File[] = [];
  selectedImagePreviews: string[] = [];
  deletedImageIds: number[] = [];
  selectedImage: ServiceOrderImage | null = null;
  selectedImageDisplayUrl = this.imageFallbackUrl;
  isLoadingDisplayImage = false;
  isDrawingSignature = false;
  hasSignatureStroke = false;

  // Related lists (edit mode)
  soNotes: SONotes[] = [];
  soDiagnostics: SODiagnostic[] = [];
  soItems: SOItems[] = [];
  repairStatuses: RepairStatus[] = [];
  warranties: Warranty[] = [];
  isWarrantyLoading = false;
  isWarrantySaving = false;
  isWarrantyOrderSaving = false;
  isGeneratingEstimate = false;
  isWarrantyDecisionSaving = false;

  // Modals
  showNoteModal = false;
  showDiagnosticModal = false;
  showItemModal = false;
  showStatusModal = false;
  showDiagnosticSaving = false;
  showStatusSaving = false;
  showDeviceModal = false;
  showDeviceBrandModal = false;
  showPaymentTypeModal = false;
  showCustomerSearch = false;
  showCustomerModal = false;
  showReceivedPartModal = false;
  showWarrantyDecisionModal = false;
  showPaymentLinkModal = false;
  isPaymentLinkSaving = false;
  paymentLinks: ServiceOrderPaymentLink[] = [];
  pendingPaymentLinkRequests: PaymentLinkRequest[] = [];
  paymentLinkDraft: PaymentLinkRequest = {
    concept: 'total',
    title: '',
    amount: 0,
  };
  paymentLinkAmountDollars = 0;

  // Editing models
  editingNote: Partial<SONotes> | null = null;
  editingDiagnostic: Partial<SODiagnostic> | null = null;
  editingItem: Partial<SOItems> | null = null;
  editingStatus: Partial<RepairStatus> | null = null;
  editingDevice: Partial<any> | null = null;
  editingDeviceBrand: Partial<any> | null = null;
  editingPaymentType: Partial<any> | null = null;
  editingCustomer: Customers | null = null;
  editingReceivedPart: Partial<ReceivedPart> | null = null;
  pendingWarrantyDecision: 'approved' | 'rejected' | null = null;
  warrantyDecisionReasonDraft = '';

  // Collected received parts before saving the order
  receivedParts: ReceivedPart[] = [];
  readonly predefinedReceivedPartAccessories: string[] = [
    'Memory',
    'Battery',
    'Body Cap',
    'Rear Lens Cap',
    'Front Lens Cap',
    'EyeCup',
    'Strap',
    'Bag',
    'Filter',
    'Tripod Mount',
    'Lens Hood',
    'Special Cover',
  ];
  selectedReceivedPartSwitches: Record<string, boolean> = {};

  serviceOrderForm!: FormGroup;
  private costChangeSubject = new Subject<void>();

  isLoading = computed(() => this.formState().isLoading);
  isSaving = computed(() => this.formState().isSaving);
  error = computed(() => this.formState().error);
  success = computed(() => this.formState().success);
  isEditMode = computed(() => this.formState().isEditMode);
  
  // Show steps only in create mode (not in edit mode)
  showSteps = computed(() => !this.isEditMode());

  // Detect Expert employees that are NOT center admins
  isExpertNonCenterAdmin = computed(() => {
    return this.userType() === 'employee' && !this.isCenterAdmin() && this.authService.isExpert();
  });

  // Computed filtered stores based on selected center
  filteredStores = computed(() => {
    const centerId = this.selectedCenterId();
    return centerId ? this.stores().filter(s => s.centerId === Number(centerId)) : [];
  });

  steps = [
    { id: 0, title: 'Center & Store', description: 'Service location' },
    { id: 1, title: 'Customer & Device', description: 'Customer and device information' },
    { id: 2, title: 'Technical Details', description: 'Device specifications' },
    { id: 3, title: 'Pricing', description: 'Prices and payments' }
  ];

  currentStep = signal(0);

  ngOnInit(): void {
    this.predefinedReceivedPartAccessories.forEach((accessory) => {
      this.selectedReceivedPartSwitches[accessory] = false;
    });
    this.initForm();
    this.initializeUserType();
    this.applyUserTypeRules();
    this.loadAllData();
    this.checkEditMode();
    this.setupCostCalculation();
    this.setupCenterChange();
    this.setupModelSuggestions();
    // If user is Expert and not center admin, skip the Center/Store step in create mode
    if (!this.isEditMode() && this.isExpertNonCenterAdmin()) {
      // Start at step 1 (Customer & Device)
      this.currentStep.set(1);
    }
  }

  ngOnDestroy(): void {
    this.selectedImagePreviews.forEach(url => URL.revokeObjectURL(url));
    this.destroy$.next();
    this.destroy$.complete();
  }

  private initForm(): void {
    this.serviceOrderForm = this.fb.group({
      centerId: [{ value: '', disabled: false }, Validators.required],
      storeId: [{ value: '', disabled: false }, Validators.required],
      customerId: [null, Validators.required],
      deviceId: [null, Validators.required],
      deviceBrandId: [null, Validators.required],
      model: ['', Validators.required],
      serial: [''],
      bin: [null],
      defectivePart: [''],
      paymentTypeId: [null, Validators.required],
      assignedTechId: [null, Validators.required],
      createdById: ['', Validators.required],
      price: [0, [Validators.required, Validators.min(0)]],
      repairCost: [0, [Validators.required, Validators.min(0)]],
      costdiscount: [0, [Validators.min(0)]],
      advancePayment: [0, [Validators.min(0)]],
      tax: [7, [Validators.min(0)]],
      totalCost: [0],
      lock: [false],
      noteReception: [''],
      warrantyDuration: [6, [Validators.required, Validators.min(0)]],
      warrantyDurationUnit: ['months', Validators.required],
      estimated: [''],
      isWarrantyOrder: [false],
      originalServiceOrderId: [null],
      warrantyId: [null],
      warrantyDecision: [null],
      warrantyDecisionReason: [''],
      cloused: [false],
      canceled: [false],
      createdAt: ['']
    });
  }

  private loadAllData(): void {
    this.centersService.getAll()
      .pipe(takeUntil(this.destroy$))
      .subscribe(data => this.centers.set(data || []));

    this.storesService.getAll()
      .pipe(takeUntil(this.destroy$))
      .subscribe(data => this.stores.set(data || []));

    this.customersService.getAll()
      .pipe(takeUntil(this.destroy$))
      .subscribe(data => this.customers.set(data || []));

    this.devicesService.getAll()
      .pipe(takeUntil(this.destroy$))
      .subscribe(data => this.devices.set(data || []));

    this.deviceBrandsService.getAll()
      .pipe(takeUntil(this.destroy$))
      .subscribe(data => this.deviceBrands.set(data || []));

    this.paymentTypesService.getAll()
      .pipe(takeUntil(this.destroy$))
      .subscribe(data => this.paymentTypes.set(data || []));

    this.employeesService.getAll()
      .pipe(takeUntil(this.destroy$))
      .subscribe(data => this.employees.set(data || []));

    this.serviceOrdersService.getAll()
      .pipe(takeUntil(this.destroy$))
      .subscribe({
        next: data => this.modelSourceOrders.set(data || []),
        error: () => this.modelSourceOrders.set([])
      });
  }

  private setupModelSuggestions(): void {
    ['deviceId', 'deviceBrandId', 'model'].forEach(controlName => {
      this.serviceOrderForm.get(controlName)?.valueChanges
        .pipe(debounceTime(controlName === 'model' ? 80 : 0), takeUntil(this.destroy$))
        .subscribe(() => this.syncModelSuggestionContext());
    });

    this.syncModelSuggestionContext();
  }

  private syncModelSuggestionContext(): void {
    this.modelSuggestionContext.set({
      deviceId: this.toNullableNumber(this.serviceOrderForm.get('deviceId')?.value),
      deviceBrandId: this.toNullableNumber(this.serviceOrderForm.get('deviceBrandId')?.value),
      model: String(this.serviceOrderForm.get('model')?.value || '')
    });
  }

  private toNullableNumber(value: unknown): number | null {
    const parsed = Number(value);
    return Number.isFinite(parsed) && parsed > 0 ? parsed : null;
  }

  private normalizeModel(value: string): string {
    return value.trim().toLocaleLowerCase();
  }

  openModelSuggestions(): void {
    this.syncModelSuggestionContext();
    this.isModelSuggestionsOpen.set(true);
  }

  closeModelSuggestions(): void {
    window.setTimeout(() => this.isModelSuggestionsOpen.set(false), 120);
  }

  selectModelSuggestion(model: string): void {
    const control = this.serviceOrderForm.get('model');
    control?.setValue(model.toLocaleUpperCase());
    control?.markAsDirty();
    control?.markAsTouched();
    this.isModelSuggestionsOpen.set(false);
  }

  generateEstimate(): void {
    const defectivePart = String(this.serviceOrderForm.get('defectivePart')?.value || '').trim();
    if (!defectivePart) {
      this.toastService.error('Please enter the defective part before generating an estimate.');
      return;
    }
    if (this.isOrderLockedForEditing() || this.isFormReadOnly()) return;

    this.isGeneratingEstimate = true;
    this.serviceOrderForm.patchValue({ estimated: '' });
    this.serviceOrderForm.get('estimated')?.markAsDirty();
    this.serviceOrdersService.generateEstimate(defectivePart)
      .pipe(
        takeUntil(this.destroy$),
        finalize(() => this.isGeneratingEstimate = false)
      )
      .subscribe({
        next: (result) => {
          this.serviceOrderForm.patchValue({
            estimated: result.estimated,
          });
          this.serviceOrderForm.get('estimated')?.markAsDirty();
          this.toastService.success('Estimate generated');
        },
        error: (err) => {
          this.toastService.error(err?.error?.message || 'Unable to generate estimate. Please try again.');
        }
      });
  }

  uppercaseControlValue(controlName: string, event: Event): void {
    const field = event.target as HTMLInputElement | HTMLTextAreaElement | null;
    const control = this.serviceOrderForm.get(controlName);
    if (!field || !control) return;

    const upperValue = field.value.toLocaleUpperCase();
    this.setUppercaseFieldValue(field, upperValue);
    control.setValue(upperValue);
  }

  uppercaseReceivedPartField(fieldName: 'accessory' | 'observations', event: Event): void {
    if (!this.editingReceivedPart) return;

    const field = event.target as HTMLInputElement | HTMLTextAreaElement | null;
    if (!field) return;

    const upperValue = field.value.toLocaleUpperCase();
    this.setUppercaseFieldValue(field, upperValue);
    (this.editingReceivedPart as Record<string, any>)[fieldName] = upperValue;
  }

  uppercaseWarrantyReason(event: Event): void {
    const field = event.target as HTMLTextAreaElement | null;
    if (!field) return;

    const upperValue = field.value.toLocaleUpperCase();
    this.setUppercaseFieldValue(field, upperValue);
    this.warrantyDecisionReasonDraft = upperValue;
  }

  private setUppercaseFieldValue(field: HTMLInputElement | HTMLTextAreaElement, value: string): void {
    const selectionStart = field.selectionStart;
    const selectionEnd = field.selectionEnd;
    field.value = value;

    if (selectionStart !== null && selectionEnd !== null) {
      field.setSelectionRange(selectionStart, selectionEnd);
    }
  }

  private checkEditMode(): void {
    const id = this.route.snapshot.paramMap.get('id');
    if (id) {
      this.currentServiceOrderId.set(parseInt(id, 10));
      this.formState.update(s => ({ ...s, isEditMode: true, isLoading: true }));
      this.loadServiceOrder(parseInt(id, 10));
    }
  }

  private loadServiceOrder(id: number): void {
    this.serviceOrdersService.getById(id)
      .pipe(takeUntil(this.destroy$))
      .subscribe({
        next: (order) => {
            this.serviceOrderForm.patchValue({
              ...order,
              createdAt: this.toDatetimeLocalValue(order.createdAt)
            }, { emitEvent: false });
            this.syncModelSuggestionContext();
            this.serviceOrder.set(order);
            this.warranties = Array.isArray(order.warranties) ? order.warranties : [];
            this.selectedImageFiles = [];
            this.selectedImagePreviews.forEach(url => URL.revokeObjectURL(url));
            this.selectedImagePreviews = [];
            this.deletedImageIds = [];
            // Load received parts from server into local array so template shows them in edit mode
            try {
              this.receivedParts = Array.isArray((order as any).receivedParts) ? (order as any).receivedParts.map((rp: any) => ({
                id: rp.id,
                accessory: rp.accessory,
                observations: rp.observations ?? undefined,
                centerId: rp.centerId ?? undefined,
                storeId: rp.storeId ?? undefined,
                serviceOrderId: rp.serviceOrderId ?? undefined,
                createdById: rp.createdById ?? undefined,
                createdAt: rp.createdAt ?? new Date().toISOString()
              })) : [];
              this.syncAccessorySwitchesFromReceivedParts();
            } catch (e) {
              this.receivedParts = [];
              this.syncAccessorySwitchesFromReceivedParts();
            }
          this.lockFormIfFinalized();
          // Initialize selectedCenterId signal after patching form
          const centerId = this.serviceOrderForm.get('centerId')?.value;
          if (centerId) {
            this.selectedCenterId.set(centerId);
          }
          this.loadRelatedCollections();
          this.loadWarranties();
          this.loadPaymentLinks();

          // If editing and user is Expert non-center-admin, make form read-only
          const employee = this.authService.getCurrentEmployee();
          if (this.isEditMode() && employee && employee.employee_type === 'Expert' && !employee.isCenterAdmin) {
            this.serviceOrderForm.disable({ emitEvent: false });
          }

          this.formState.update(s => ({ ...s, isLoading: false }));
        },
        error: (err) => {
          this.formState.update(s => ({
            ...s,
            isLoading: false,
            error: err?.error?.message || 'Error loading order'
          }));
        }
      });
  }

  // Template helper: true when the current form is read-only for Expert non-center-admin
  isFormReadOnly(): boolean {
    const employee = this.authService.getCurrentEmployee();
    return this.isEditMode() && !!employee && employee.employee_type === 'Expert' && !employee.isCenterAdmin;
  }

  private lockFormIfFinalized(): void {
    if (this.isOrderLockedForEditing()) {
      this.serviceOrderForm.disable({ emitEvent: false });
    }
  }

  isOrderFinalized(): boolean {
    return !!this.serviceOrderForm.get('cloused')?.value || !!this.serviceOrderForm.get('canceled')?.value;
  }

  canEditFinalizedOrder(): boolean {
    return this.authService.getUserType() === 'user';
  }

  isOrderLockedForEditing(): boolean {
    return this.isOrderFinalized() && !this.canEditFinalizedOrder();
  }

  get activeWarranty(): Warranty | null {
    return this.warranties.find(warranty => warranty.status === 'active') ?? null;
  }

  get latestWarranty(): Warranty | null {
    return this.warranties[0] ?? null;
  }

  canCreateWarranty(): boolean {
    return !!this.currentServiceOrderId() &&
      !!this.serviceOrderForm.get('cloused')?.value &&
      !this.serviceOrderForm.get('canceled')?.value &&
      Number(this.serviceOrderForm.get('warrantyDuration')?.value ?? 0) > 0 &&
      !this.activeWarranty;
  }

  canCreateWarrantyOrder(): boolean {
    return !!this.activeWarranty && !this.serviceOrderForm.get('isWarrantyOrder')?.value;
  }

  getWarrantyPeriodLabel(): string {
    const duration = this.serviceOrderForm.get('warrantyDuration')?.value ?? 6;
    const unit = this.serviceOrderForm.get('warrantyDurationUnit')?.value ?? 'months';
    return `${duration} ${unit}`;
  }

  loadWarranties(): void {
    const serviceOrderId = this.currentServiceOrderId();
    if (!serviceOrderId) return;
    this.isWarrantyLoading = true;
    this.warrantiesService.getByServiceOrder(serviceOrderId).pipe(
      takeUntil(this.destroy$),
      finalize(() => this.isWarrantyLoading = false)
    ).subscribe({
      next: warranties => this.warranties = warranties ?? [],
      error: () => this.toastService.error('Error loading warranty')
    });
  }

  createWarranty(): void {
    const serviceOrderId = this.currentServiceOrderId();
    if (!serviceOrderId) return;
    this.isWarrantySaving = true;
    const createdById = this.resolveCreatedByIdForRelated(this.serviceOrderForm.get('createdById')?.value) ?? null;
    this.warrantiesService.createFromServiceOrder(serviceOrderId, createdById).pipe(
      takeUntil(this.destroy$),
      finalize(() => this.isWarrantySaving = false)
    ).subscribe({
      next: warranty => {
        this.warranties = [warranty, ...this.warranties];
        this.toastService.success('Warranty created');
      },
      error: (err) => this.toastService.error(err?.error?.message || 'Error creating warranty')
    });
  }

  voidWarranty(warranty: Warranty): void {
    const reason = window.prompt('Void reason');
    if (!reason?.trim()) return;
    this.isWarrantySaving = true;
    const voidedById = this.resolveCreatedByIdForRelated(null) ?? null;
    this.warrantiesService.voidWarranty(warranty.id, {
      warrantyVoidReason: reason.trim(),
      voidedById,
    }).pipe(
      takeUntil(this.destroy$),
      finalize(() => this.isWarrantySaving = false)
    ).subscribe({
      next: updated => {
        this.warranties = this.warranties.map(item => item.id === updated.id ? updated : item);
        this.toastService.success('Warranty voided');
      },
      error: () => this.toastService.error('Error voiding warranty')
    });
  }

  createWarrantyOrder(warranty: Warranty): void {
    const serviceOrderId = this.currentServiceOrderId();
    if (!serviceOrderId) return;
    this.isWarrantyOrderSaving = true;
    const createdById = this.resolveCreatedByIdForRelated(this.serviceOrderForm.get('createdById')?.value) ?? null;
    this.warrantiesService.createWarrantyOrder(warranty.id, {
      assignedTechId: this.serviceOrderForm.get('assignedTechId')?.value ?? null,
      createdById,
    }).pipe(
      takeUntil(this.destroy$),
      finalize(() => this.isWarrantyOrderSaving = false)
    ).subscribe({
      next: order => {
        this.toastService.success('Warranty service order created');
        this.router.navigate(['/service-orders', order.id, 'edit']);
      },
      error: (err) => this.toastService.error(err?.error?.message || 'Error creating warranty order')
    });
  }

  openWarrantyDecisionModal(decision: 'approved' | 'rejected'): void {
    this.pendingWarrantyDecision = decision;
    this.warrantyDecisionReasonDraft = decision === 'approved' ? 'Covered by warranty' : '';
    this.showWarrantyDecisionModal = true;
  }

  closeWarrantyDecisionModal(): void {
    this.showWarrantyDecisionModal = false;
    this.pendingWarrantyDecision = null;
    this.warrantyDecisionReasonDraft = '';
  }

  confirmWarrantyDecision(): void {
    const serviceOrderId = this.currentServiceOrderId();
    const decision = this.pendingWarrantyDecision;
    if (!serviceOrderId || !decision) return;
    const reason = this.warrantyDecisionReasonDraft.trim();
    if (decision === 'rejected' && !reason) {
      this.toastService.error('Reason is required to reject a warranty claim');
      return;
    }

    this.isWarrantyDecisionSaving = true;
    this.serviceOrdersService.update(serviceOrderId, {
      ...this.serviceOrderForm.getRawValue(),
      warrantyDecision: decision,
      warrantyDecisionReason: reason || null,
    }).pipe(
      takeUntil(this.destroy$),
      finalize(() => this.isWarrantyDecisionSaving = false)
    ).subscribe({
      next: order => {
        this.serviceOrder.set(order);
        this.serviceOrderForm.patchValue(order);
        this.closeWarrantyDecisionModal();
        this.toastService.success(decision === 'approved' ? 'Warranty claim approved' : 'Warranty claim rejected');
      },
      error: () => this.toastService.error('Error updating warranty decision')
    });
  }

  completeOrder(): void {
    if (!this.currentServiceOrderId()) return;
    this.formState.update(s => ({ ...s, isSaving: true, error: null }));
    const payload = { ...this.serviceOrderForm.getRawValue(), cloused: true, canceled: false };
    this.serviceOrdersService.update(this.currentServiceOrderId()!, payload)
      .pipe(takeUntil(this.destroy$))
      .subscribe({
        next: () => {
          this.toastService.success('Service order completed');
          this.router.navigate(['/service-orders']);
        },
        error: (err) => {
          this.formState.update(s => ({ ...s, isSaving: false, error: err?.error?.message || 'Error completing order' }));
        }
      });
  }

  cancelOrder(): void {
    if (!this.currentServiceOrderId()) return;
    this.formState.update(s => ({ ...s, isSaving: true, error: null }));
    const payload = { ...this.serviceOrderForm.getRawValue(), canceled: true, cloused: false };
    this.serviceOrdersService.update(this.currentServiceOrderId()!, payload)
      .pipe(takeUntil(this.destroy$))
      .subscribe({
        next: () => {
          this.toastService.success('Service order cancelled');
          this.router.navigate(['/service-orders']);
        },
        error: (err) => {
          this.formState.update(s => ({ ...s, isSaving: false, error: err?.error?.message || 'Error canceling order' }));
        }
      });
  }

  private setupCostCalculation(): void {
    this.costChangeSubject
      .pipe(
        debounceTime(300),
        takeUntil(this.destroy$)
      )
      .subscribe(() => {
        const repairCost = this.toNumber(this.serviceOrderForm.get('repairCost')?.value);

        // Sum of item costs = sum(item.cost * quantity)
        const itemsSum = (this.soItems || []).reduce((acc, it) => {
          const itemCost = this.toNumber((it as any).cost);
          const qty = Number((it as any).quantity) || 0;
          return acc + (itemCost * qty);
        }, 0);

        const total = repairCost + itemsSum;
        const safeTotal = Number.isFinite(total) ? Number(total.toFixed(2)) : 0;
        this.serviceOrderForm.get('totalCost')?.setValue(safeTotal, { emitEvent: false });
      });

    // Listen to cost field changes
    ['price', 'repairCost', 'costdiscount', 'tax'].forEach(field => {
      this.serviceOrderForm.get(field)?.valueChanges
        .pipe(takeUntil(this.destroy$))
        .subscribe(() => this.costChangeSubject.next());
    });
  }

  private toNumber(value: unknown): number {
    const parsed = typeof value === 'number' ? value : parseFloat(String(value));
    return Number.isFinite(parsed) ? parsed : 0;
  }

  private toDatetimeLocalValue(value: unknown): string {
    if (!value) return '';

    const date = new Date(value as string | number | Date);
    if (Number.isNaN(date.getTime())) return '';

    const offsetMs = date.getTimezoneOffset() * 60000;
    return new Date(date.getTime() - offsetMs).toISOString().slice(0, 16);
  }

  private toIsoDateValue(value: unknown): string | undefined {
    if (!value) return undefined;

    const date = new Date(value as string | number | Date);
    return Number.isNaN(date.getTime()) ? undefined : date.toISOString();
  }

  private setupCenterChange(): void {
    this.serviceOrderForm.get('centerId')?.valueChanges
      .pipe(takeUntil(this.destroy$))
      .subscribe((centerId) => {
        this.selectedCenterId.set(centerId);
        // Reset store to default "Seleccionar tienda..." when center changes
        this.serviceOrderForm.get('storeId')?.setValue('', { emitEvent: false });
      });
    
    // Set initial value if form already has a center
    const initialCenterId = this.serviceOrderForm.get('centerId')?.value;
    if (initialCenterId) {
      this.selectedCenterId.set(initialCenterId);
    }
  }

  canProceedToNextStep(): boolean {
    const step = this.currentStep();
    switch (step) {
      case 0:
        if (this.showCenterAndStoreFields()) {
          return (this.serviceOrderForm.get('centerId')?.valid ?? false) &&
                 (this.serviceOrderForm.get('storeId')?.valid ?? false);
        }
        if (this.showOnlyStoreField()) {
          return (this.serviceOrderForm.get('storeId')?.valid ?? false);
        }
        if (this.hideLocationFields()) {
          return true;
        }
        return false;
      case 1:
        return (this.serviceOrderForm.get('customerId')?.valid ?? false) &&
               (this.serviceOrderForm.get('deviceId')?.valid ?? false) &&
               (this.serviceOrderForm.get('deviceBrandId')?.valid ?? false);
      case 2:
        return (this.serviceOrderForm.get('model')?.valid ?? false);
      case 3:
        return this.serviceOrderForm.valid ?? false;
      default:
        return false;
    }
  }

  nextStep(): void {
    if (this.canProceedToNextStep() && this.currentStep() < this.steps.length - 1) {
      this.currentStep.update(s => s + 1);
    }
  }

  prevStep(): void {
    if (this.currentStep() > 0) {
      const candidate = this.currentStep() - 1;
      // Prevent going back to hidden Location step for Expert non-center-admin
      if (candidate === 0 && this.isExpertNonCenterAdmin()) {
        return;
      }
      this.currentStep.set(candidate);
    }
  }

  getStepProgress(): number {
    // Adjust progress when the first step is skipped for Expert non-center-admin
    if (this.isExpertNonCenterAdmin()) {
      const total = Math.max(1, this.steps.length - 1);
      const index = Math.max(0, this.currentStep() - 1);
      return ((index + 1) / total) * 100;
    }

    return ((this.currentStep() + 1) / this.steps.length) * 100;
  }

  onSubmit(): void {
    if (this.isSaving()) return;

    if (this.serviceOrderForm.invalid) {
      this.markFormGroupTouched(this.serviceOrderForm);
      const invalidFields = this.getInvalidFieldLabels();
      this.formState.update(s => ({
        ...s,
        error: invalidFields.length
          ? `Please complete the required fields: ${invalidFields.join(', ')}`
          : 'Please complete the required fields'
      }));
      return;
    }

    this.formState.update(s => ({ ...s, isSaving: true, error: null }));

    const orderData: any = this.serviceOrderForm.getRawValue();
    if (!this.isEditMode() && this.pendingPaymentLinkRequests.length) {
      orderData.paymentLinkRequests = this.pendingPaymentLinkRequests;
    }
    if (this.isEditMode()) {
      const createdAt = this.toIsoDateValue(orderData.createdAt);
      if (createdAt) {
        orderData.createdAt = createdAt;
      } else {
        delete orderData.createdAt;
      }
    } else {
      delete orderData.createdAt;
    }

    // Include received parts in payload only on create (no enviar en edición)
    if (!this.isEditMode() && (this.receivedParts || []).length) {
      // Determine final createdById to apply to parts when missing
      let finalCreatedById = orderData.createdById ?? undefined;
      // Normalize falsy / zero values to undefined to avoid FK violations
      if (finalCreatedById === 0 || finalCreatedById === '0' || finalCreatedById === '') finalCreatedById = undefined;
      if (!finalCreatedById) {
        if (this.userType() !== 'user') {
          const emp = this.authService.getCurrentEmployee();
          finalCreatedById = emp?.id ?? undefined;
        } else {
          const u = (this.authService as any).getCurrentUser?.();
          finalCreatedById = u?.id ?? undefined;
        }
      }

      const normalizeId = (v: any) => (v === 0 || v === '0' || v === '' ? undefined : v ?? undefined);
      orderData.receivedParts = (this.receivedParts || []).map(p => ({
        accessory: p.accessory,
        observations: p.observations,
        centerId: normalizeId(p.centerId) ?? orderData.centerId,
        storeId: normalizeId(p.storeId) ?? orderData.storeId,
        createdById: normalizeId(p.createdById) ?? normalizeId(finalCreatedById) ?? undefined
      }));
    }
    // Debug: log payload and auth context to help diagnose server 500
    try {
      console.log('ServiceOrder payload (to send):', orderData);
      if (orderData.receivedParts) {
        console.table(orderData.receivedParts);
      }
      const empDbg = this.authService.getCurrentEmployee?.() ?? null;
      const usrDbg = (this.authService as any).getCurrentUser?.() ?? null;
      console.log('Auth context:', { userType: this.userType(), employee: empDbg, user: usrDbg });
    } catch (e) {
      console.warn('Failed to stringify payload for debug', e);
    }

    const request = this.isEditMode()
      ? this.serviceOrdersService.updateWithImages(
          this.currentServiceOrderId()!,
          orderData,
          this.selectedImageFiles,
          this.deletedImageIds,
        )
      : this.serviceOrdersService.createWithImages(orderData, this.selectedImageFiles);

    request.pipe(takeUntil(this.destroy$))
      .subscribe({
        next: (res: any) => {
          const savedOrder = res as any;
          const savedId = savedOrder?.id ?? this.currentServiceOrderId() ?? null;

          const finalizeSuccess = () => {
            this.formState.update(s => ({ ...s, isSaving: false, success: true }));
            const msg = this.isEditMode() ? 'Service order updated' : 'Service order created';
            this.toastService.success(msg);
            // clear temporary list only when creating (do not clear on edit)
            if (!this.isEditMode()) {
              this.receivedParts = [];
            }
            this.selectedImagePreviews.forEach(url => URL.revokeObjectURL(url));
            this.selectedImageFiles = [];
            this.selectedImagePreviews = [];
            this.deletedImageIds = [];
            setTimeout(() => this.router.navigate(['/service-orders']), 1200);
          };

          // receivedParts were included only on create; backend handles persistence
          finalizeSuccess();
        },
        error: (err) => {
          this.formState.update(s => ({
            ...s,
            isSaving: false,
            error: err?.name === 'TimeoutError'
              ? 'The save request timed out. Check the orders list before trying again.'
              : err?.error?.message || err?.message || 'Error saving order'
          }));
        }
      });
  }

  private getInvalidFieldLabels(): string[] {
    const labels: Record<string, string> = {
      centerId: 'Center',
      storeId: 'Store',
      customerId: 'Customer',
      deviceId: 'Device',
      deviceBrandId: 'Brand',
      model: 'Model',
      paymentTypeId: 'Payment Type',
      assignedTechId: 'Assigned Technician',
      createdById: 'Created By',
      price: 'Price',
      repairCost: 'Repair Cost',
      warrantyDuration: 'Warranty Duration',
      warrantyDurationUnit: 'Warranty Unit',
    };

    return Object.keys(this.serviceOrderForm.controls)
      .filter(key => this.serviceOrderForm.get(key)?.invalid)
      .map(key => labels[key] ?? key);
  }
  

  onCancel(): void {
    this.navigationHistory.goBackOrDefault('/service-orders');
  }

  get activeExistingImages(): ServiceOrderImage[] {
    return (this.serviceOrder()?.images ?? []).filter(
      image => image.status !== 'deleted' && !this.deletedImageIds.includes(image.id),
    );
  }

  get totalImageCount(): number {
    return this.activeExistingImages.length + this.selectedImageFiles.length;
  }

  onImagesSelected(event: Event): void {
    const input = event.target as HTMLInputElement;
    const files = Array.from(input.files ?? []);
    if (!files.length) return;

    const remainingSlots = this.maxImages - this.totalImageCount;
    if (remainingSlots <= 0) {
      this.toastService.error(`Maximum ${this.maxImages} images allowed`);
      input.value = '';
      return;
    }

    const acceptedFiles = files
      .filter(file => this.isAcceptedImage(file))
      .slice(0, remainingSlots);

    if (acceptedFiles.length < files.length) {
      this.toastService.error(`Only ${remainingSlots} more image(s) can be added`);
    }

    acceptedFiles.forEach(file => {
      this.selectedImageFiles.push(file);
      this.selectedImagePreviews.push(URL.createObjectURL(file));
    });

    input.value = '';
  }

  removeSelectedImage(index: number): void {
    const previewUrl = this.selectedImagePreviews[index];
    if (previewUrl) URL.revokeObjectURL(previewUrl);
    this.selectedImageFiles.splice(index, 1);
    this.selectedImagePreviews.splice(index, 1);
  }

  isSignatureCaptureDisabled(): boolean {
    return this.isSaving() || this.isOrderLockedForEditing() || this.isFormReadOnly();
  }

  startSignature(event: PointerEvent, canvas: HTMLCanvasElement): void {
    if (this.isSignatureCaptureDisabled()) return;
    event.preventDefault();
    canvas.setPointerCapture?.(event.pointerId);
    const context = this.getSignatureContext(canvas);
    if (!context) return;

    const point = this.signaturePoint(event, canvas);
    context.beginPath();
    context.moveTo(point.x, point.y);
    this.isDrawingSignature = true;
  }

  drawSignature(event: PointerEvent, canvas: HTMLCanvasElement): void {
    if (!this.isDrawingSignature || this.isSignatureCaptureDisabled()) return;
    event.preventDefault();
    const context = this.getSignatureContext(canvas);
    if (!context) return;

    const point = this.signaturePoint(event, canvas);
    context.lineTo(point.x, point.y);
    context.stroke();
    this.hasSignatureStroke = true;
  }

  endSignature(event: PointerEvent, canvas: HTMLCanvasElement): void {
    if (!this.isDrawingSignature) return;
    event.preventDefault();
    this.isDrawingSignature = false;
    canvas.releasePointerCapture?.(event.pointerId);
  }

  clearSignature(canvas: HTMLCanvasElement): void {
    const context = canvas.getContext('2d');
    if (!context) return;
    context.clearRect(0, 0, canvas.width, canvas.height);
    this.prepareSignatureCanvas(context, canvas);
    this.hasSignatureStroke = false;
    this.isDrawingSignature = false;
  }

  saveSignature(canvas: HTMLCanvasElement): void {
    if (this.isSignatureCaptureDisabled()) return;

    if (!this.hasSignatureStroke) {
      this.toastService.error('Please capture the customer signature first');
      return;
    }

    const existingSignatureIndex = this.selectedImageFiles.findIndex(file =>
      file.name.startsWith('customer-signature')
    );
    const existingSavedSignature = this.activeExistingImages.find(image => image.kind === 'signature');
    const needsNewSlot = existingSignatureIndex === -1;

    if (needsNewSlot && this.totalImageCount >= this.maxImages && !existingSavedSignature) {
      this.toastService.error(`Maximum ${this.maxImages} images allowed`);
      return;
    }

    canvas.toBlob(blob => {
      if (!blob) {
        this.toastService.error('Unable to save signature');
        return;
      }

      const file = new File([blob], 'customer-signature.png', { type: 'image/png' });
      const previewUrl = URL.createObjectURL(file);

      if (existingSavedSignature && !this.deletedImageIds.includes(existingSavedSignature.id)) {
        this.deletedImageIds.push(existingSavedSignature.id);
      }

      if (existingSignatureIndex >= 0) {
        URL.revokeObjectURL(this.selectedImagePreviews[existingSignatureIndex]);
        this.selectedImageFiles[existingSignatureIndex] = file;
        this.selectedImagePreviews[existingSignatureIndex] = previewUrl;
      } else {
        this.selectedImageFiles.push(file);
        this.selectedImagePreviews.push(previewUrl);
      }

      this.toastService.success('Customer signature added');
    }, 'image/png');
  }

  private getSignatureContext(canvas: HTMLCanvasElement): CanvasRenderingContext2D | null {
    const context = canvas.getContext('2d');
    if (!context) return null;

    if (!canvas.dataset['signatureReady']) {
      this.prepareSignatureCanvas(context, canvas);
      canvas.dataset['signatureReady'] = 'true';
    }

    context.lineWidth = 2.4;
    context.lineCap = 'round';
    context.lineJoin = 'round';
    context.strokeStyle = '#111827';
    return context;
  }

  private prepareSignatureCanvas(context: CanvasRenderingContext2D, canvas: HTMLCanvasElement): void {
    context.fillStyle = '#ffffff';
    context.fillRect(0, 0, canvas.width, canvas.height);
  }

  private signaturePoint(event: PointerEvent, canvas: HTMLCanvasElement): { x: number; y: number } {
    const rect = canvas.getBoundingClientRect();
    return {
      x: ((event.clientX - rect.left) / rect.width) * canvas.width,
      y: ((event.clientY - rect.top) / rect.height) * canvas.height,
    };
  }

  markExistingImageForDeletion(image: ServiceOrderImage): void {
    if (!this.deletedImageIds.includes(image.id)) {
      this.deletedImageIds.push(image.id);
    }
  }

  openExistingImage(image: ServiceOrderImage): void {
    this.selectedImage = image;
    this.selectedImageDisplayUrl = this.imageFallbackUrl;

    if (image.status !== 'ready') return;

    this.isLoadingDisplayImage = true;
    this.mediaService.getVariantUrl(image.id, 'display').pipe(
      finalize(() => {
        this.isLoadingDisplayImage = false;
      })
    ).subscribe({
      next: response => {
        this.selectedImageDisplayUrl = response.url || this.imageFallbackUrl;
      },
      error: () => {
        this.selectedImageDisplayUrl = this.imageFallbackUrl;
      },
    });
  }

  openSelectedPreview(index: number): void {
    this.selectedImage = {
      id: 0,
      ownerType: 'local',
      ownerId: 0,
      status: 'ready',
      originalName: this.selectedImageFiles[index]?.name ?? 'New image',
      displayUrl: this.selectedImagePreviews[index],
    };
    this.selectedImageDisplayUrl = this.selectedImagePreviews[index] || this.imageFallbackUrl;
  }

  closeImageModal(): void {
    this.selectedImage = null;
    this.selectedImageDisplayUrl = this.imageFallbackUrl;
    this.isLoadingDisplayImage = false;
  }

  getImageThumbUrl(image: ServiceOrderImage): string {
    return image.status === 'ready' && image.thumbnailUrl
      ? image.thumbnailUrl
      : this.imageFallbackUrl;
  }

  useFallbackImage(event: Event): void {
    const image = event.target as HTMLImageElement;
    if (!image.src.endsWith(this.imageFallbackUrl)) {
      image.src = this.imageFallbackUrl;
    }
  }

  private isAcceptedImage(file: File): boolean {
    const allowedTypes = ['image/jpeg', 'image/png', 'image/webp', 'image/heic', 'image/heif'];
    const allowedExtensions = ['.jpg', '.jpeg', '.png', '.webp', '.heic', '.heif'];
    const fileType = (file.type ?? '').toLowerCase();
    const fileName = (file.name ?? '').toLowerCase();
    const hasAllowedType = allowedTypes.includes(fileType);
    const hasAllowedExtension = allowedExtensions.some(extension => fileName.endsWith(extension));

    if (!hasAllowedType && !hasAllowedExtension) {
      this.toastService.error(`${file.name} is not a supported image type`);
      return false;
    }

    return true;
  }

  openCustomerSearch(): void {
    this.showCustomerSearch = true;
  }

  openCustomerForm(): void {
    this.editingCustomer = null;
    this.showCustomerModal = true;
  }

  closeCustomerForm(): void {
    this.showCustomerModal = false;
  }


  closeCustomerSearch(): void {
    this.showCustomerSearch = false;
  }

  onCustomerSelected(customer: any): void {
    if (customer && customer.id) {
      this.serviceOrderForm.get('customerId')?.setValue(customer.id);
      this.customersService.getAll().pipe(takeUntil(this.destroy$)).subscribe(c => this.customers.set(c || []));
      this.toastService.success('Customer selected');
    }
    this.closeCustomerSearch();
  }

  onCustomerSaved(payload: Customers): void {
    this.customersService.create(payload)
      .pipe(takeUntil(this.destroy$))
      .subscribe({
        next: (created) => {
          this.toastService.success('Customer created');
          const list = this.customers();
          this.customers.set([...(list || []), created as any]);
          if ((created as any)?.id) {
            this.serviceOrderForm.get('customerId')?.setValue((created as any).id);
          }
          this.closeCustomerForm();
        },
        error: () => this.toastService.error('Error creating customer')
      });
  }

  /* Received parts (local management before order save) */
  openReceivedPartModal(): void {
    this.editingReceivedPart = { accessory: '', observations: '', centerId: this.serviceOrderForm.get('centerId')?.value ?? undefined, storeId: this.serviceOrderForm.get('storeId')?.value ?? undefined } as any;
    this.showReceivedPartModal = true;
  }

  closeReceivedPartModal(): void {
    this.editingReceivedPart = null;
    this.showReceivedPartModal = false;
  }

  saveReceivedPartLocal(payload: Partial<ReceivedPart> | null): void {
    if (!payload) return;
    const p: ReceivedPart = {
      id: (payload as any)?.id ?? undefined as any,
      accessory: String(payload.accessory || ''),
      observations: payload.observations ?? undefined,
      centerId: payload.centerId ?? this.serviceOrderForm.get('centerId')?.value ?? undefined,
      storeId: payload.storeId ?? this.serviceOrderForm.get('storeId')?.value ?? undefined,
      serviceOrderId: undefined,
      createdById: (() => {
        const val = payload.createdById ?? this.serviceOrderForm.get('createdById')?.value ?? undefined;
        return (val === 0 || val === '0' || val === '') ? undefined : val;
      })(),
      createdAt: new Date().toISOString()
    } as any;
    const key = this.normalizeAccessory(p.accessory);
    const existingIndex = this.receivedParts.findIndex((rp) => this.normalizeAccessory(rp.accessory) === key);
    if (existingIndex >= 0) {
      this.receivedParts[existingIndex] = { ...this.receivedParts[existingIndex], ...p };
    } else {
      this.receivedParts.push(p);
    }
    this.syncAccessorySwitchesFromReceivedParts();
    this.toastService.success('Accessory added');
    this.closeReceivedPartModal();
  }

  removeReceivedPart(index: number): void {
    if (index < 0 || index >= this.receivedParts.length) return;
    this.receivedParts.splice(index, 1);
    this.syncAccessorySwitchesFromReceivedParts();
  }

  isAccessorySwitchChecked(accessory: string): boolean {
    return !!this.selectedReceivedPartSwitches[accessory];
  }

  accessorySwitchId(accessory: string): string {
    return `received-switch-${String(accessory || '').toLowerCase().replace(/\s+/g, '-')}`;
  }

  onAccessorySwitchChange(accessory: string, checked: boolean): void {
    this.selectedReceivedPartSwitches[accessory] = checked;
    const normalized = this.normalizeAccessory(accessory);
    const existingIndex = this.receivedParts.findIndex((rp) => this.normalizeAccessory(rp.accessory) === normalized);

    if (checked && existingIndex < 0) {
      this.receivedParts.push(this.buildReceivedPartFromAccessory(accessory));
      return;
    }

    if (!checked && existingIndex >= 0) {
      this.receivedParts.splice(existingIndex, 1);
    }
  }

  private buildReceivedPartFromAccessory(accessory: string): ReceivedPart {
    return {
      id: undefined as any,
      accessory,
      observations: '',
      centerId: this.serviceOrderForm.get('centerId')?.value ?? undefined,
      storeId: this.serviceOrderForm.get('storeId')?.value ?? undefined,
      serviceOrderId: undefined,
      createdById: (() => {
        const val = this.serviceOrderForm.get('createdById')?.value ?? undefined;
        return (val === 0 || val === '0' || val === '') ? undefined : val;
      })(),
      createdAt: new Date().toISOString(),
    } as any;
  }

  private syncAccessorySwitchesFromReceivedParts(): void {
    this.predefinedReceivedPartAccessories.forEach((accessory) => {
      const exists = this.receivedParts.some((rp) => this.normalizeAccessory(rp.accessory) === this.normalizeAccessory(accessory));
      this.selectedReceivedPartSwitches[accessory] = exists;
    });
  }

  private normalizeAccessory(value: unknown): string {
    return String(value ?? '').trim().toLowerCase();
  }

  openAddDevice(): void {
    this.editingDevice = { name: '', centerId: this.serviceOrderForm.get('centerId')?.value ?? null };
    this.showDeviceModal = true;
  }

  openEditDevice(device: any): void {
    this.editingDevice = device;
    this.showDeviceModal = true;
  }

  closeDeviceModal(): void {
    this.editingDevice = null;
    this.showDeviceModal = false;
  }

  openAddDeviceBrand(): void {
    this.editingDeviceBrand = { name: '', centerId: this.serviceOrderForm.get('centerId')?.value ?? null };
    this.showDeviceBrandModal = true;
  }

  openEditDeviceBrand(brand: any): void {
    this.editingDeviceBrand = brand;
    this.showDeviceBrandModal = true;
  }

  closeDeviceBrandModal(): void {
    this.editingDeviceBrand = null;
    this.showDeviceBrandModal = false;
  }

  openAddPaymentType(): void {
    this.editingPaymentType = { type: null, createdAt: new Date() as any };
    this.showPaymentTypeModal = true;
  }

  openEditPaymentType(paymentType: any): void {
    this.editingPaymentType = paymentType;
    this.showPaymentTypeModal = true;
  }

  closePaymentTypeModal(): void {
    this.editingPaymentType = null;
    this.showPaymentTypeModal = false;
  }

  onDeviceSaved(payload: Partial<any>): void {
    const emittedId = (payload as any)?.id;
    const editingId = (this.editingDevice as any)?.id;

    if (emittedId) {
      this.devicesService.getAll().pipe(takeUntil(this.destroy$)).subscribe(d => this.devices.set(d || []));
      this.serviceOrderForm.get('deviceId')?.setValue(emittedId);
      this.closeDeviceModal();
      this.toastService.success('Device saved');
      return;
    }

    if (editingId) {
      this.devicesService.update(editingId, payload).subscribe({
        next: () => {
          this.devicesService.getAll().pipe(takeUntil(this.destroy$)).subscribe(d => this.devices.set(d || []));
          this.closeDeviceModal();
          this.toastService.success('Device updated');
        },
        error: () => this.toastService.error('Error updating device')
      });
    } else {
      this.devicesService.create(payload).subscribe({
        next: (created) => {
          this.devicesService.getAll().pipe(takeUntil(this.destroy$)).subscribe(d => this.devices.set(d || []));
          this.serviceOrderForm.get('deviceId')?.setValue((created as any).id);
          this.closeDeviceModal();
          this.toastService.success('Device created');
        },
        error: () => this.toastService.error('Error creating device')
      });
    }
  }

  onDeviceBrandSaved(payload: Partial<any>): void {
    const emittedId = (payload as any)?.id;
    const editingId = (this.editingDeviceBrand as any)?.id;

    if (emittedId) {
      this.deviceBrandsService.getAll().pipe(takeUntil(this.destroy$)).subscribe(b => this.deviceBrands.set(b || []));
      this.serviceOrderForm.get('deviceBrandId')?.setValue(emittedId);
      this.closeDeviceBrandModal();
      this.toastService.success('Brand saved');
      return;
    }

    if (editingId) {
      this.deviceBrandsService.update(editingId, payload).subscribe({
        next: () => {
          this.deviceBrandsService.getAll().pipe(takeUntil(this.destroy$)).subscribe(b => this.deviceBrands.set(b || []));
          this.closeDeviceBrandModal();
          this.toastService.success('Brand updated');
        },
        error: () => this.toastService.error('Error updating brand')
      });
    } else {
      this.deviceBrandsService.create(payload).subscribe({
        next: (created) => {
          this.deviceBrandsService.getAll().pipe(takeUntil(this.destroy$)).subscribe(b => this.deviceBrands.set(b || []));
          this.serviceOrderForm.get('deviceBrandId')?.setValue((created as any).id);
          this.closeDeviceBrandModal();
          this.toastService.success('Brand created');
        },
        error: () => this.toastService.error('Error creating brand')
      });
    }
  }

  onPaymentTypeSaved(payload: Partial<any>): void {
    const emittedId = (payload as any)?.id;
    const editingId = (this.editingPaymentType as any)?.id;

    if (emittedId) {
      this.paymentTypesService.getAll().pipe(takeUntil(this.destroy$)).subscribe(p => this.paymentTypes.set(p || []));
      this.serviceOrderForm.get('paymentTypeId')?.setValue(emittedId);
      this.closePaymentTypeModal();
      this.toastService.success('Payment type saved');
      return;
    }

    if (editingId) {
      this.paymentTypesService.update(editingId, payload).subscribe({
        next: () => {
          this.paymentTypesService.getAll().pipe(takeUntil(this.destroy$)).subscribe(p => this.paymentTypes.set(p || []));
          this.closePaymentTypeModal();
          this.toastService.success('Payment type updated');
        },
        error: () => this.toastService.error('Error updating payment type')
      });
    } else {
      this.paymentTypesService.create(payload).subscribe({
        next: (created) => {
          this.paymentTypesService.getAll().pipe(takeUntil(this.destroy$)).subscribe(p => this.paymentTypes.set(p || []));
          this.serviceOrderForm.get('paymentTypeId')?.setValue((created as any).id);
          this.closePaymentTypeModal();
          this.toastService.success('Payment type created');
        },
        error: () => this.toastService.error('Error creating payment type')
      });
    }
  }

  openAddNote(): void {
    this.editingNote = { createdAt: new Date() as any };
    this.showNoteModal = true;
  }

  openEditNote(note: SONotes): void {
    this.editingNote = note;
    this.showNoteModal = true;
  }

  closeNoteModal(): void {
    this.editingNote = null;
    this.showNoteModal = false;
  }

  openAddDiagnostic(): void {
    this.editingDiagnostic = { createdAt: new Date() as any };
    this.showDiagnosticModal = true;
  }

  openEditDiagnostic(diagnostic: SODiagnostic): void {
    this.editingDiagnostic = diagnostic;
    this.showDiagnosticModal = true;
  }

  closeDiagnosticModal(): void {
    this.editingDiagnostic = null;
    this.showDiagnosticModal = false;
  }

  openAddItem(): void {
    this.editingItem = { serviceOrderId: this.currentServiceOrderId() ?? undefined, createdAt: new Date() as any, updatedAt: new Date() as any };
    this.showItemModal = true;
  }

  openEditItem(item: SOItems): void {
    this.editingItem = item;
    this.showItemModal = true;
  }

  closeItemModal(): void {
    this.editingItem = null;
    this.showItemModal = false;
  }

  openAddStatus(): void {
    this.editingStatus = { createdAt: new Date() as any };
    this.showStatusModal = true;
  }

  openEditStatus(status: RepairStatus): void {
    this.editingStatus = status;
    this.showStatusModal = true;
  }

  closeStatusModal(): void {
    this.editingStatus = null;
    this.showStatusModal = false;
  }

  private resolveCreatedByIdForRelated(payloadCreatedById: number | null | undefined): number | undefined {
    const userType = this.authService.getUserType();
    if (userType === 'employee') {
      const employeeId = this.authService.getEmployeeId();
      return employeeId != null ? Number(employeeId) : undefined;
    }
    if (userType === 'user') {
      const orderCreatedById = this.serviceOrder()?.createdById ?? this.serviceOrderForm.get('createdById')?.value ?? undefined;
      return orderCreatedById != null ? Number(orderCreatedById) : undefined;
    }
    return payloadCreatedById != null ? Number(payloadCreatedById) : undefined;
  }

  onNoteSaved(payload: Partial<SONotes>): void {
    const id = (this.editingNote as SONotes)?.id;
    const p = payload as SONotes;
    const sanitized: Partial<SONotes> = {
      centerId: p.centerId != null ? Number(p.centerId) : undefined,
      storeId: p.storeId != null ? Number(p.storeId) : undefined,
      serviceOrderId: p.serviceOrderId != null ? Number(p.serviceOrderId) : this.currentServiceOrderId() ?? undefined,
      note: p.note,
      createdById: p.createdById != null ? Number(p.createdById) : undefined
    };

    if (id) {
      this.soNotesService.update(id, sanitized).subscribe({
        next: () => { this.loadRelatedCollections(); this.closeNoteModal(); this.toastService.success('Note updated'); },
        error: () => this.toastService.error('Error updating note')
      });
    } else {
      this.soNotesService.create(sanitized).subscribe({
        next: () => { this.loadRelatedCollections(); this.closeNoteModal(); this.toastService.success('Note created'); },
        error: () => this.toastService.error('Error creating note')
      });
    }
  }

  onDiagnosticSaved(payload: Partial<SODiagnostic>): void {
    const id = (this.editingDiagnostic as any)?.id;
    const p = payload as SODiagnostic;
    const sanitized: Partial<SODiagnostic> = {
      centerId: p.centerId != null ? Number(p.centerId) : undefined,
      storeId: p.storeId != null ? Number(p.storeId) : undefined,
      serviceOrderId: p.serviceOrderId != null ? Number(p.serviceOrderId) : this.currentServiceOrderId() ?? undefined,
      diagnostic: p.diagnostic,
      sendEmail: !!p.sendEmail,
      createdAt: p.createdAt,
      createdById: this.resolveCreatedByIdForRelated(p.createdById)
    };

    if (id) {
      this.showDiagnosticSaving = true;
      this.soDiagnosticService.update(id, sanitized).pipe(finalize(() => this.showDiagnosticSaving = false)).subscribe({
        next: () => { this.loadRelatedCollections(); this.closeDiagnosticModal(); this.toastService.success('Diagnostic updated'); },
        error: () => this.toastService.error('Error updating diagnostic')
      });
    } else {
      this.showDiagnosticSaving = true;
      this.soDiagnosticService.create(sanitized).pipe(finalize(() => this.showDiagnosticSaving = false)).subscribe({
        next: () => { this.loadRelatedCollections(); this.closeDiagnosticModal(); this.toastService.success('Diagnostic created'); },
        error: () => this.toastService.error('Error creating diagnostic')
      });
    }
  }

  onItemSaved(payload: Partial<SOItems>): void {
    const id = (this.editingItem as any)?.id;
    const p = payload as SOItems;
    const sanitized: Partial<SOItems> = {
      centerId: p.centerId != null ? Number(p.centerId) : undefined,
      storeId: p.storeId != null ? Number(p.storeId) : undefined,
      serviceOrderId: p.serviceOrderId != null ? Number(p.serviceOrderId) : this.currentServiceOrderId() ?? undefined,
      itemId: p.itemId != null ? Number(p.itemId) : undefined, // itemId agregado
      quantity: p.quantity != null ? Number(p.quantity) : undefined,
      cost: p.cost != null ? Number(p.cost) : undefined,
      price: p.price != null ? Number(p.price) : undefined,
      discount: p.discount != null ? Number(p.discount) : undefined,
      note: p.note,
      createdById: p.createdById != null ? Number(p.createdById) : undefined
      // Removido createdAt, updatedAt, createdById (no están en el DTO del backend)
    };

    if (id) {
      this.soItemsService.update(id, sanitized).subscribe({
        next: () => { this.loadRelatedCollections(); this.closeItemModal(); this.toastService.success('Item updated'); },
        error: () => this.toastService.error('Error updating item')
      });
    } else {
      this.soItemsService.create(sanitized).subscribe({
        next: () => { this.loadRelatedCollections(); this.closeItemModal(); this.toastService.success('Item created'); },
        error: () => this.toastService.error('Error creating item')
      });
    }
  }

  onStatusSaved(payload: Partial<RepairStatus>): void {
    const id = (this.editingStatus as any)?.id;
    const p = payload as RepairStatus;
    const sanitized: any = {
      centerId: p.centerId != null ? Number(p.centerId) : undefined,
      storeId: p.storeId != null ? Number(p.storeId) : undefined,
      serviceOrderId: p.serviceOrderId != null ? Number(p.serviceOrderId) : this.currentServiceOrderId() ?? undefined,
      status: p.status,
      createdById: this.resolveCreatedByIdForRelated(p.createdById)
    };

    if (id) {
      this.showStatusSaving = true;
      this.repairStatusService.update(id, sanitized).pipe(finalize(() => this.showStatusSaving = false)).subscribe({
        next: () => { this.loadRelatedCollections(); this.closeStatusModal(); this.toastService.success('Status updated'); },
        error: () => this.toastService.error('Error updating status')
      });
    } else {
      this.showStatusSaving = true;
      this.repairStatusService.create(sanitized).pipe(finalize(() => this.showStatusSaving = false)).subscribe({
        next: () => { this.loadRelatedCollections(); this.closeStatusModal(); this.toastService.success('Status created'); },
        error: (err) => {
          const msg = err?.error?.message || err?.message || 'Error creating status';
          this.toastService.error(typeof msg === 'string' ? msg : JSON.stringify(msg));
        }
      });
    }
  }

  deleteNote(id: number): void {
    if (!confirm('Delete note?')) return;
    this.soNotesService.delete(id).subscribe({
      next: () => { this.loadRelatedCollections(); this.toastService.success('Note deleted'); },
      error: () => this.toastService.error('Error deleting note')
    });
  }

  deleteDiagnostic(id: number): void {
    if (!confirm('Delete diagnostic?')) return;
    this.soDiagnosticService.delete(id).subscribe({
      next: () => { this.loadRelatedCollections(); this.toastService.success('Diagnostic deleted'); },
      error: () => this.toastService.error('Error deleting diagnostic')
    });
  }

  deleteItem(id: number): void {
    if (!confirm('Delete item?')) return;
    this.soItemsService.delete(id).subscribe({
      next: () => { this.loadRelatedCollections(); this.toastService.success('Item deleted'); },
      error: () => this.toastService.error('Error deleting item')
    });
  }

  deleteStatus(id: number): void {
    if (!confirm('Delete status?')) return;
    this.repairStatusService.delete(id).subscribe({
      next: () => { this.loadRelatedCollections(); this.toastService.success('Status deleted'); },
      error: () => this.toastService.error('Error deleting status')
    });
  }

  private loadRelatedCollections(): void {
    const id = this.currentServiceOrderId();
    if (!id) {
      this.soNotes = [];
      this.soDiagnostics = [];
      this.soItems = [];
      this.repairStatuses = [];
      this.costChangeSubject.next();
      return;
    }

    this.soNotesService.getAll().subscribe(all => {
      this.soNotes = (all || []).filter(n => (n.serviceOrder && (n.serviceOrder as any).id) === id);
    });

    this.soDiagnosticService.getAll().subscribe(all => {
      this.soDiagnostics = (all || []).filter(d => (d.serviceOrder && (d.serviceOrder as any).id) === id);
    });

    this.soItemsService.getAll().subscribe(all => {
      this.soItems = (all || []).filter(i => (i.serviceOrderId ?? (i.serviceOrder && (i.serviceOrder as any).id)) === id);
      // Recalculate totals when items change
      this.costChangeSubject.next();
    });

    this.repairStatusService.getAll().subscribe(all => {
      this.repairStatuses = (all || []).filter(r => (r.serviceOrder && (r.serviceOrder as any).id) === id);
    });
  }

  private markFormGroupTouched(formGroup: FormGroup): void {
    Object.keys(formGroup.controls).forEach(key => {
      formGroup.get(key)?.markAsTouched();
    });
  }

  // Pricing helpers
  getSuggestedPrice(): number {
    const totalCost = Number(this.serviceOrderForm.get('totalCost')?.value) || 0;
    const discount = Number(this.serviceOrderForm.get('costdiscount')?.value) || 0;

    if (!totalCost) return 0;
    const suggested = totalCost / 0.7 - discount;
    return Number(Number.isFinite(suggested) ? suggested : 0);
  }

  getCurrentPrice(): number {
    const cprice = Number(this.serviceOrderForm.get('price')?.value) || 0;
    const discountPercent = Number(this.serviceOrderForm.get('costdiscount')?.value) || 0;
    const discount = cprice * (discountPercent / 100);

    if (!cprice) return 0;
    const subtotal= cprice - discount;
    return Number(Number.isFinite(subtotal) ? subtotal : 0);
  }

  getTaxAmount(): number {
    const current = this.getCurrentPrice();
    const taxPercent = Number(this.serviceOrderForm.get('tax')?.value) || 0;
    const tax = current * (taxPercent / 100);
    return Number(Number.isFinite(tax) ? tax : 0);
  }

  getSuggestedTotal(): number {
    const suggested = this.getSuggestedPrice();
    const tax = this.getTaxAmount();
    return Number(Number.isFinite(suggested + tax) ? suggested + tax : 0);
  }

  getCurrentTotal(): number {
    const total = this.getCurrentPrice();
    const tax = this.getTaxAmount();
    return Number(Number.isFinite(total + tax) ? total + tax : 0);
  }

  shouldShowPending(): boolean {
    const price = Number(this.serviceOrderForm.get('price')?.value) || 0;
    const advancePayment = Number(this.serviceOrderForm.get('advancePayment')?.value) || 0;
    return price > 0 && advancePayment > 0;
  }

  getPendingAmount(): number {
    const pending = this.getCurrentTotal() - (Number(this.serviceOrderForm.get('advancePayment')?.value) || 0);
    return Number(Number.isFinite(pending) ? pending : 0);
  }

  formatCurrency(value: number): string {
    return new Intl.NumberFormat('en-US', {
      style: 'currency',
      currency: 'USD',
      minimumFractionDigits: 2,
      maximumFractionDigits: 2
    }).format(value || 0);
  }

  canManagePaymentLinks(): boolean {
    if (this.userType() === 'user') return true;
    const employee = this.authService.getCurrentEmployee();
    return !!employee && (
      employee.isCenterAdmin === true
      || employee.employee_type === 'Accountant'
      || employee.employee_type === 'AdminStore'
    );
  }

  openPaymentLinkModal(): void {
    this.paymentLinkDraft = { concept: 'total', title: '', amount: 0 };
    this.paymentLinkAmountDollars = 0;
    this.syncPaymentLinkDraft();
    this.showPaymentLinkModal = true;
  }

  closePaymentLinkModal(): void {
    this.showPaymentLinkModal = false;
    this.isPaymentLinkSaving = false;
  }

  onPaymentLinkConceptChange(): void {
    this.paymentLinkDraft.title = '';
    if (this.isManualPaymentLinkAmount()) this.paymentLinkAmountDollars = 0;
    this.syncPaymentLinkDraft();
  }

  savePaymentLink(): void {
    this.syncPaymentLinkDraft();
    if (this.isManualPaymentLinkAmount()) {
      this.paymentLinkDraft.amount = this.toCents(this.paymentLinkAmountDollars);
    }
    if (!Number.isInteger(this.paymentLinkDraft.amount) || this.paymentLinkDraft.amount <= 0) {
      this.toastService.error('Payment link amount must be greater than $0.00');
      return;
    }
    if (this.paymentLinkDraft.concept === 'custom' && !this.paymentLinkDraft.title.trim()) {
      this.toastService.error('Custom title is required');
      return;
    }

    const serviceOrderId = this.currentServiceOrderId();
    if (!serviceOrderId) {
      const request = {
        ...this.paymentLinkDraft,
        title: this.paymentLinkDraft.concept === 'custom'
          ? this.paymentLinkDraft.title.trim()
          : this.paymentLinkConceptLabel(this.paymentLinkDraft.concept),
      };
      this.pendingPaymentLinkRequests = [...this.pendingPaymentLinkRequests, request];
      this.closePaymentLinkModal();
      this.toastService.success('Payment link will be created after the order is saved');
      return;
    }

    const request = { ...this.paymentLinkDraft, title: this.paymentLinkTitle() };
    this.isPaymentLinkSaving = true;
    this.serviceOrdersService.createPaymentLink(serviceOrderId, request)
      .pipe(finalize(() => this.isPaymentLinkSaving = false), takeUntil(this.destroy$))
      .subscribe({
        next: link => {
          this.paymentLinks = [link, ...this.paymentLinks];
          this.closePaymentLinkModal();
          if (link.status === 'failed') {
            this.toastService.error('Order saved, but Square could not create the payment link');
          } else {
            this.toastService.success('Square payment link created');
          }
        },
        error: err => this.toastService.error(err?.error?.message || 'Unable to create payment link'),
      });
  }

  removePendingPaymentLink(index: number): void {
    this.pendingPaymentLinkRequests.splice(index, 1);
    this.pendingPaymentLinkRequests = [...this.pendingPaymentLinkRequests];
  }

  deletePaymentLink(link: ServiceOrderPaymentLink): void {
    const serviceOrderId = this.currentServiceOrderId();
    if (!serviceOrderId || link.status === 'paid') return;
    if (!window.confirm('Delete this payment link from Square?')) return;

    this.serviceOrdersService.deletePaymentLink(serviceOrderId, link.id)
      .pipe(takeUntil(this.destroy$))
      .subscribe({
        next: () => {
          this.paymentLinks = this.paymentLinks.filter(item => item.id !== link.id);
          this.toastService.success('Payment link deleted');
        },
        error: err => {
          this.loadPaymentLinks();
          this.toastService.error(err?.error?.message || 'Unable to delete payment link');
        },
      });
  }

  retryPaymentLink(link: ServiceOrderPaymentLink): void {
    const serviceOrderId = this.currentServiceOrderId();
    if (!serviceOrderId || link.status !== 'failed') return;
    this.serviceOrdersService.retryPaymentLink(serviceOrderId, link.id)
      .pipe(takeUntil(this.destroy$))
      .subscribe({
        next: updated => {
          this.paymentLinks = this.paymentLinks.map(item => item.id === updated.id ? updated : item);
          updated.status === 'pending'
            ? this.toastService.success('Square payment link created')
            : this.toastService.error('Square still could not create the payment link');
        },
        error: err => this.toastService.error(err?.error?.message || 'Unable to retry payment link'),
      });
  }

  copyPaymentLink(url?: string | null): void {
    if (!url) return;
    navigator.clipboard.writeText(url)
      .then(() => this.toastService.success('Payment link copied'))
      .catch(() => this.toastService.error('Unable to copy payment link'));
  }

  paymentLinkAmount(link: ServiceOrderPaymentLink | PaymentLinkRequest): number {
    return 'id' in link ? Number(link.amount || 0) / 100 : Number(link.amount || 0) / 100;
  }

  paymentLinkConceptLabel(concept: PaymentLinkConcept): string {
    const labels: Record<PaymentLinkConcept, string> = {
      total: 'Total',
      advance_payment: 'Advance payment',
      pending_payment: 'Pending payment',
      pickup: 'Pick up',
      delivery: 'Delivery',
      custom: 'Custom',
    };
    return labels[concept];
  }

  isManualPaymentLinkAmount(): boolean {
    return ['pickup', 'delivery', 'custom'].includes(this.paymentLinkDraft.concept);
  }

  paymentLinkTitle(): string {
    return this.buildPaymentLinkTitle(
      this.paymentLinkDraft.concept,
      this.paymentLinkDraft.title,
      this.serviceOrder()?.orderCode || 'New order',
    );
  }

  queuedPaymentLinkTitle(request: PaymentLinkRequest): string {
    return this.buildPaymentLinkTitle(request.concept, request.title, 'New order');
  }

  private buildPaymentLinkTitle(conceptType: PaymentLinkConcept, customTitle: string, orderCode: string): string {
    const customerId = Number(this.serviceOrderForm.get('customerId')?.value);
    const brandId = Number(this.serviceOrderForm.get('deviceBrandId')?.value);
    const customer = this.customers().find(item => Number(item.id) === customerId);
    const brand = this.deviceBrands().find(item => Number(item.id) === brandId);
    const customerName = `${customer?.firstName || 'Customer'} ${customer?.lastName || ''}`.trim();
    const deviceName = `${brand?.name || 'Device'} ${this.serviceOrderForm.get('model')?.value || ''}`.trim();
    const concept = conceptType === 'custom'
      ? customTitle.trim()
      : this.paymentLinkConceptLabel(conceptType);
    return `${customerName} - ${deviceName} - ${concept} - ${orderCode}`;
  }

  private syncPaymentLinkDraft(): void {
    const concept = this.paymentLinkDraft.concept;
    if (concept === 'total') {
      this.paymentLinkDraft.amount = this.toCents(this.getCurrentTotal());
    } else if (concept === 'advance_payment') {
      this.paymentLinkDraft.amount = this.toCents(Number(this.serviceOrderForm.get('advancePayment')?.value) || 0);
    } else if (concept === 'pending_payment') {
      this.paymentLinkDraft.amount = this.toCents(Math.max(this.getPendingAmount(), 0));
    }
    if (!this.isManualPaymentLinkAmount()) {
      this.paymentLinkAmountDollars = this.paymentLinkDraft.amount / 100;
    }
  }

  private loadPaymentLinks(): void {
    const serviceOrderId = this.currentServiceOrderId();
    if (!serviceOrderId || !this.canManagePaymentLinks()) return;
    this.serviceOrdersService.getPaymentLinks(serviceOrderId)
      .pipe(takeUntil(this.destroy$))
      .subscribe({
        next: links => this.paymentLinks = links || [],
        error: () => this.paymentLinks = [],
      });
  }

  private toCents(value: number): number {
    return Math.round((Number(value) || 0) * 100);
  }

  getFieldError(fieldName: string): string | null {
    const field = this.serviceOrderForm.get(fieldName);
    if (!field?.errors || !field?.touched) return null;

    if (field.errors['required']) return 'This field is required';
    if (field.errors['minlength']) return `Minimum ${field.errors['minlength'].requiredLength} characters`;
    if (field.errors['min']) return `Minimum ${field.errors['min'].min}`;
    if (field.errors['max']) return `Maximum ${field.errors['max'].max}`;
    if (field.errors['pattern']) return 'Invalid format';

    return null;
  }

  isFieldInvalid(fieldName: string): boolean {
    const field = this.serviceOrderForm.get(fieldName);
    return !!(field && field.invalid && field.touched);
  }

  getCopilotDeviceName(): string | undefined {
    const selectedId = Number(this.serviceOrderForm?.get('deviceId')?.value);
    if (Number.isFinite(selectedId) && selectedId > 0) {
      const found = this.devices().find((device) => Number((device as any).id) === selectedId);
      if (found?.name) return String(found.name);
    }
    return this.serviceOrder()?.device?.name || undefined;
  }

  getCopilotBrandName(): string | undefined {
    const selectedId = Number(this.serviceOrderForm?.get('deviceBrandId')?.value);
    if (Number.isFinite(selectedId) && selectedId > 0) {
      const found = this.deviceBrands().find((brand) => Number((brand as any).id) === selectedId);
      if (found?.name) return String(found.name);
    }
    return this.serviceOrder()?.deviceBrand?.name || undefined;
  }

  getCopilotModel(): string | undefined {
    const model = this.serviceOrderForm?.get('model')?.value;
    if (typeof model === 'string' && model.trim().length) return model.trim();
    return this.serviceOrder()?.model || undefined;
  }

  getCopilotDefect(): string | undefined {
    const defect = this.serviceOrderForm?.get('defectivePart')?.value;
    if (typeof defect === 'string' && defect.trim().length) return defect.trim();
    return this.serviceOrder()?.defectivePart || undefined;
  }

  clearError(): void {
    this.formState.update(s => ({ ...s, error: null }));
  }
}
