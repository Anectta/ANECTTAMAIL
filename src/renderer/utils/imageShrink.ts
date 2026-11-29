/**
 * Reduz imagens grandes antes de guardá-las nas configurações (assinatura, foto de perfil).
 *
 * Uma imagem de câmera ou de design (ex.: 1536 x 1024, 1,3 MB) exibida com 67 px de largura
 * pesava nas configurações (lentidão ao salvar) e em todo e-mail enviado. Guardar no máximo
 * `maxWidth` px mantém a imagem nítida mesmo em telas de alta resolução.
 */

/** Tamanho final mantendo a proporção; nunca aumenta a imagem. */
export function shrinkSize(width: number, height: number, maxWidth: number): { width: number; height: number } {
  if (!(width > 0) || !(height > 0) || width <= maxWidth) return { width, height };
  return { width: maxWidth, height: Math.max(1, Math.round((height * maxWidth) / width)) };
}

/** Formatos redesenhados (SVG e GIF animado ficam como estão). */
export const isShrinkableDataUrl = (dataUrl: string) => /^data:image\/(png|jpe?g|webp|bmp);base64,/i.test(dataUrl);

/** Devolve a imagem com no máximo `maxWidth` px de largura (PNG continua PNG, com transparência). */
export function shrinkImageDataUrl(dataUrl: string, maxWidth = 600): Promise<string> {
  if (!isShrinkableDataUrl(dataUrl)) return Promise.resolve(dataUrl);
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      try {
        const size = shrinkSize(img.naturalWidth, img.naturalHeight, maxWidth);
        if (size.width === img.naturalWidth) {
          resolve(dataUrl);
          return;
        }
        const canvas = document.createElement('canvas');
        canvas.width = size.width;
        canvas.height = size.height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(dataUrl);
          return;
        }
        ctx.imageSmoothingEnabled = true;
        ctx.imageSmoothingQuality = 'high';
        ctx.drawImage(img, 0, 0, size.width, size.height);
        const jpeg = /^data:image\/jpe?g/i.test(dataUrl);
        const out = jpeg ? canvas.toDataURL('image/jpeg', 0.9) : canvas.toDataURL('image/png');
        resolve(out.length < dataUrl.length ? out : dataUrl);
      } catch {
        resolve(dataUrl);
      }
    };
    img.onerror = () => resolve(dataUrl);
    img.src = dataUrl;
  });
}
