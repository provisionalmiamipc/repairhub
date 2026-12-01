import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { fakeAsync, flushMicrotasks, TestBed, tick } from '@angular/core/testing';
import { firstValueFrom } from 'rxjs';
import { timeoutInterceptor } from '../interceptors/timeout.interceptor';
import { AppStateService } from '../store/app-state.service';
import { CacheManagerService } from '../store/cache-manager.service';
import { prepareServiceOrderImage } from './service-order-image';
import { ServiceOrdersService } from './service-orders.service';

describe('Service order photo uploads', () => {
  let service: ServiceOrdersService;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(withInterceptors([timeoutInterceptor])),
        provideHttpClientTesting(),
        { provide: AppStateService, useValue: { addNotification: jasmine.createSpy() } },
        { provide: CacheManagerService, useValue: { invalidatePattern: jasmine.createSpy() } },
      ],
    });
    service = TestBed.inject(ServiceOrdersService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('keeps the multipart create request alive after 30 seconds and preserves photo and signature kinds', fakeAsync(() => {
    const photo = new File(['photo'], 'photo.jpg', { type: 'image/jpeg' });
    const signature = new File(['signature'], 'customer-signature.png', { type: 'image/png' });
    const success = jasmine.createSpy('success');
    const failure = jasmine.createSpy('failure');

    service.createWithImages({ serial: '123' }, [photo, signature]).subscribe({
      next: success,
      error: failure,
    });
    flushMicrotasks();

    const request = http.expectOne(req => req.method === 'POST' && req.url.endsWith('/service-orders'));
    const body: FormData = request.request.body;
    expect(body.get('data')).toBe(JSON.stringify({ serial: '123' }));
    expect(body.getAll('imageKinds')).toEqual(['image', 'signature']);
    expect(body.getAll('images')).toEqual([photo, signature]);

    tick(31000);
    expect(request.cancelled).toBeFalse();
    request.flush({ id: 1 });
    expect(success).toHaveBeenCalledWith({ id: 1 });
    expect(failure).not.toHaveBeenCalled();
  }));

  it('identifies a photo that cannot be decoded before making the HTTP request', async () => {
    const file = new File([new Uint8Array(600 * 1024)], 'unreadable.heic', { type: 'image/heic' });
    await expectAsync(firstValueFrom(service.createWithImages({}, [file])))
      .toBeRejectedWithError(/unreadable\.heic/);
    http.expectNone(req => req.url.endsWith('/service-orders'));
  });

  it('resizes and compresses a photo whose original exceeds the API size limit', async () => {
    const canvas = document.createElement('canvas');
    canvas.width = 2400;
    canvas.height = 1800;
    const context = canvas.getContext('2d')!;
    const pixels = context.createImageData(canvas.width, canvas.height);
    for (let offset = 0; offset < pixels.data.length; offset += 65536) {
      crypto.getRandomValues(pixels.data.subarray(offset, offset + 65536));
    }
    for (let index = 3; index < pixels.data.length; index += 4) pixels.data[index] = 255;
    context.putImageData(pixels, 0, 0);
    const png = await new Promise<Blob | null>(resolve => canvas.toBlob(resolve));
    const original = new File([png!], 'equipment.png', { type: 'image/png' });
    expect(original.size).toBeGreaterThan(5 * 1024 * 1024);

    const prepared = await prepareServiceOrderImage(original);
    expect(prepared.name).toBe('equipment.jpg');
    expect(prepared.type).toBe('image/jpeg');
    expect(prepared.size).toBeLessThan(5 * 1024 * 1024);
    const bitmap = await createImageBitmap(prepared);
    expect([bitmap.width, bitmap.height]).toEqual([1600, 1200]);
    bitmap.close();
  });
});
