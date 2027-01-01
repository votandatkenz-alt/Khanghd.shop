/**
 * Resize and compress an uploaded image file to WebP (target ~300–500KB max)
 * for fast loading and low bandwidth on Supabase Storage.
 * Automatically falls back to JPEG only if the browser cannot encode WebP.
 */
export interface CompressImageOptions {
  maxWidth?: number;
  /** Maximum binary size in bytes (default 450 KB to keep uploads in the 300–500KB sweet spot) */
  maxBytes?: number;
  /** Legacy character-length cap (data URL length). Used when maxBytes is omitted. */
  maxLength?: number;
  /** Prefer WebP output (default true). */
  preferWebP?: boolean;
}

function estimateBase64Bytes(dataUrl: string): number {
  const commaIdx = dataUrl.indexOf(',');
  if (commaIdx === -1) return dataUrl.length;
  const b64Len = dataUrl.length - commaIdx - 1;
  return Math.floor((b64Len * 3) / 4);
}

function encodeCanvas(
  canvas: HTMLCanvasElement,
  mime: 'image/webp' | 'image/jpeg',
  quality: number
): string {
  const out = canvas.toDataURL(mime, quality);
  if (mime === 'image/webp' && !out.startsWith('data:image/webp;base64,')) {
    return canvas.toDataURL('image/jpeg', quality);
  }
  return out;
}

export function dataUrlToBlob(dataUrl: string): Blob {
  const match = dataUrl.match(/^data:([^;]+);base64,(.+)$/);
  if (!match) {
    throw new Error('Dữ liệu ảnh không hợp lệ.');
  }
  const mime = match[1];
  const binary = atob(match[2]);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return new Blob([bytes], { type: mime });
}

export function compressImageToDataUrl(
  file: File,
  options?: CompressImageOptions
): Promise<string> {
  const maxWidth = options?.maxWidth ?? 1280;
  const preferWebP = options?.preferWebP !== false;
  // Target 300–500 KB max binary size (default 450 KB)
  const targetMaxBytes =
    options?.maxBytes ??
    (options?.maxLength ? Math.max(120_000, Math.floor((options.maxLength * 3) / 4)) : 450_000);
  const hardMaxBytes = Math.min(520_000, Math.round(targetMaxBytes * 1.12));

  return new Promise((resolve, reject) => {
    const looksLikeImage =
      file.type.startsWith('image/') ||
      (!file.type && /\.(jpe?g|png|webp|gif|heic|heif)$/i.test(file.name));
    if (!looksLikeImage) {
      reject(new Error('Vui lòng chọn đúng tệp hình ảnh (JPG, PNG, WebP).'));
      return;
    }
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Không đọc được file ảnh.'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Định dạng ảnh không hợp lệ.'));
      img.onload = () => {
        const mime: 'image/webp' | 'image/jpeg' = preferWebP ? 'image/webp' : 'image/jpeg';

        const renderAtWidth = (widthLimit: number, initialQuality: number): string => {
          const scale = img.width > widthLimit ? widthLimit / img.width : 1;
          const targetW = Math.max(1, Math.round(img.width * scale));
          const targetH = Math.max(1, Math.round(img.height * scale));
          const canvas = document.createElement('canvas');
          canvas.width = targetW;
          canvas.height = targetH;
          const ctx = canvas.getContext('2d');
          if (!ctx) {
            throw new Error('Không thể xử lý ảnh.');
          }
          ctx.drawImage(img, 0, 0, targetW, targetH);

          let quality = initialQuality;
          let out = encodeCanvas(canvas, mime, quality);
          while (estimateBase64Bytes(out) > targetMaxBytes && quality > 0.42) {
            quality -= 0.08;
            out = encodeCanvas(canvas, mime, quality);
          }
          return out;
        };

        try {
          let dataUrl = renderAtWidth(maxWidth, 0.84);
          if (estimateBase64Bytes(dataUrl) > hardMaxBytes && maxWidth > 960) {
            dataUrl = renderAtWidth(960, 0.78);
          }
          if (estimateBase64Bytes(dataUrl) > hardMaxBytes && maxWidth > 720) {
            dataUrl = renderAtWidth(720, 0.72);
          }
          if (estimateBase64Bytes(dataUrl) > hardMaxBytes) {
            dataUrl = renderAtWidth(540, 0.64);
          }
          if (
            !/^data:image\/(webp|jpeg);base64,[A-Za-z0-9+/=]+$/.test(dataUrl) ||
            estimateBase64Bytes(dataUrl) > 580_000
          ) {
            reject(
              new Error('Ảnh quá nặng sau khi nén WebP. Bạn hãy chọn ảnh gọn hơn nhé.')
            );
            return;
          }
          resolve(dataUrl);
        } catch (err) {
          reject(err instanceof Error ? err : new Error('Không thể xử lý ảnh.'));
        }
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  });
}

export async function compressImageToWebPBlob(
  file: File,
  options?: CompressImageOptions
): Promise<{ blob: Blob; mime: string; ext: 'webp' | 'jpg'; sizeBytes: number; dataUrl: string }> {
  const dataUrl = await compressImageToDataUrl(file, {
    maxWidth: options?.maxWidth ?? 1280,
    maxBytes: options?.maxBytes ?? 450_000,
    preferWebP: true,
  });
  const blob = dataUrlToBlob(dataUrl);
  const isWebP = blob.type === 'image/webp';
  return {
    blob,
    mime: blob.type || (isWebP ? 'image/webp' : 'image/jpeg'),
    ext: isWebP ? 'webp' : 'jpg',
    sizeBytes: blob.size,
    dataUrl,
  };
}

export function isSafeDataOrHttpImageUrl(raw?: string): boolean {
  const trimmed = (raw ?? '').trim();
  if (!trimmed) return false;
  return (
    trimmed.startsWith('https://') ||
    trimmed.startsWith('http://') ||
    /^data:image\/(jpeg|jpg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(trimmed)
  );
}
