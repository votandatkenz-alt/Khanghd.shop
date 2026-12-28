/**
 * Resize and compress an uploaded image file to a compact JPEG data URL
 * so it fits comfortably inside a Firestore document (well under the 1MB limit).
 */
export interface CompressImageOptions {
  maxWidth?: number;
  maxLength?: number;
}

export function compressImageToDataUrl(
  file: File,
  options?: CompressImageOptions
): Promise<string> {
  const maxWidth = options?.maxWidth ?? 800;
  const targetMaxLen = options?.maxLength ?? 320_000;
  const hardMaxLen = Math.min(345_000, Math.round(targetMaxLen * 1.1));
  return new Promise((resolve, reject) => {
    if (!file.type.startsWith('image/')) {
      reject(new Error('Vui lòng chọn đúng tệp hình ảnh (JPG, PNG, WebP).'));
      return;
    }
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Không đọc được file ảnh.'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Định dạng ảnh không hợp lệ.'));
      img.onload = () => {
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
          let out = canvas.toDataURL('image/jpeg', quality);
          while (out.length > targetMaxLen && quality > 0.35) {
            quality -= 0.1;
            out = canvas.toDataURL('image/jpeg', quality);
          }
          return out;
        };

        try {
          let dataUrl = renderAtWidth(maxWidth, 0.74);
          if (dataUrl.length > hardMaxLen && maxWidth > 540) {
            dataUrl = renderAtWidth(Math.round(maxWidth * 0.78), 0.68);
          }
          if (dataUrl.length > hardMaxLen && maxWidth > 420) {
            dataUrl = renderAtWidth(520, 0.6);
          }
          if (
            dataUrl.length > hardMaxLen ||
            !/^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(dataUrl)
          ) {
            reject(
              new Error('Ảnh quá nặng sau khi nén. Bạn hãy chọn ảnh nhỏ hơn hoặc chụp gọn lại.')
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

export function isSafeDataOrHttpImageUrl(raw?: string): boolean {
  const trimmed = (raw ?? '').trim();
  if (!trimmed) return false;
  return (
    trimmed.startsWith('https://') ||
    trimmed.startsWith('http://') ||
    /^data:image\/(jpeg|jpg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(trimmed)
  );
}
