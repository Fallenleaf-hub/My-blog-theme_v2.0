// Client-side Canvas image compressor -> WebP (<= 2MB) for KV light media store

const MAX_BYTES = 2 * 1024 * 1024;
const MAX_DIMENSION = 1920;

export async function compressImageForKv(file: File): Promise<File> {
  // Keep animated GIF or SVG untouched if already <= 2MB
  if ((file.type === 'image/gif' || file.type === 'image/svg+xml') && file.size <= MAX_BYTES) {
    return file;
  }

  const bitmap = await createImageBitmap(file).catch(() => null);
  if (!bitmap) {
    if (file.size > MAX_BYTES) {
      throw new Error('图片超过 2MB 且无法在浏览器中压缩');
    }
    return file;
  }

  try {
    let { width, height } = bitmap;
    if (width > MAX_DIMENSION || height > MAX_DIMENSION) {
      const ratio = Math.min(MAX_DIMENSION / width, MAX_DIMENSION / height);
      width = Math.round(width * ratio);
      height = Math.round(height * ratio);
    }

    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) return file;
    ctx.drawImage(bitmap, 0, 0, width, height);

    const baseName = file.name.replace(/\.[^.]+$/, '') || 'image';

    for (const quality of [0.86, 0.75, 0.62, 0.5]) {
      const blob = await new Promise<Blob | null>((resolve) =>
        canvas.toBlob((b) => resolve(b), 'image/webp', quality)
      );
      if (blob && blob.size <= MAX_BYTES) {
        return new File([blob], `${baseName}.webp`, { type: 'image/webp' });
      }
    }

    throw new Error('图片压缩后仍大于 2MB，请缩小尺寸后重试');
  } finally {
    bitmap.close();
  }
}
