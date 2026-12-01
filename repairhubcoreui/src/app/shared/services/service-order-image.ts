const targetPhotoBytes = 500 * 1024;
const maxUploadBytes = 5 * 1024 * 1024;
const maxPhotoSide = 1600;
const jpegQualities = [0.85, 0.75, 0.65];

export function isServiceOrderSignature(file: File): boolean {
  return file.name.startsWith('customer-signature');
}

export async function prepareServiceOrderImage(file: File): Promise<File> {
  if (isServiceOrderSignature(file)) {
    if (file.size > maxUploadBytes) throw new Error(`"${file.name}" exceeds the 5MB limit.`);
    return file;
  }
  if (file.size <= targetPhotoBytes) return file;

  const url = URL.createObjectURL(file);
  const image = new Image();
  const canvas = document.createElement('canvas');

  try {
    image.src = url;
    await image.decode();

    const scale = Math.min(1, maxPhotoSide / Math.max(image.naturalWidth, image.naturalHeight));
    canvas.width = Math.max(1, Math.round(image.naturalWidth * scale));
    canvas.height = Math.max(1, Math.round(image.naturalHeight * scale));

    const context = canvas.getContext('2d');
    if (!context) throw new Error('Canvas is unavailable');

    context.fillStyle = '#fff';
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.imageSmoothingQuality = 'high';
    context.drawImage(image, 0, 0, canvas.width, canvas.height);

    let smallest: Blob | undefined;
    for (const quality of jpegQualities) {
      const encoded = await new Promise<Blob | null>(resolve => canvas.toBlob(resolve, 'image/jpeg', quality));
      if (encoded?.type !== 'image/jpeg' || encoded.size === 0) break;

      if (!smallest || encoded.size < smallest.size) smallest = encoded;
      if (encoded.size <= targetPhotoBytes) break;
    }

    if (!smallest || smallest.size > maxUploadBytes) throw new Error('JPEG compression failed');
    if (scale === 1 && file.size <= smallest.size) return file;

    const name = file.name.replace(/\.[^.]+$/, '') + '.jpg';
    return new File([smallest], name, { type: smallest.type, lastModified: file.lastModified });
  } catch {
    throw new Error(`Could not prepare "${file.name}". Remove it and try a smaller JPEG photo.`);
  } finally {
    image.removeAttribute('src');
    URL.revokeObjectURL(url);
    canvas.width = canvas.height = 0;
  }
}
