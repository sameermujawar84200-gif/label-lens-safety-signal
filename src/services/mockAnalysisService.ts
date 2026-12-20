import { DEFAULT_DEMO_PRODUCT_ID, MOCK_PRODUCTS } from '../data/mockProducts';
import { ProductAnalysis } from '../types/ingredient';

export function getDemoProducts(): ProductAnalysis[] {
  return MOCK_PRODUCTS;
}

export function getProductById(id: string | undefined): ProductAnalysis | undefined {
  if (!id) return MOCK_PRODUCTS.find((p) => p.id === DEFAULT_DEMO_PRODUCT_ID);
  return MOCK_PRODUCTS.find((p) => p.id === id);
}

/**
 * Phase 1 mock analysis runner.
 * In Phase 2, this function will POST the captured/uploaded image to
 * `/api/analyze-label` backed by Gemini Vision OCR and FSSAI lookup.
 */
export async function simulateLabelAnalysis(options: {
  demoProductId?: string;
  uploadedPreviewUrl?: string;
  uploadedFileName?: string;
}): Promise<ProductAnalysis> {
  await new Promise((resolve) => setTimeout(resolve, 650));

  if (options.demoProductId) {
    const match = MOCK_PRODUCTS.find((p) => p.id === options.demoProductId);
    if (match) {
      return {
        ...match,
        scannedAt: new Date().toISOString(),
      };
    }
  }

  const baseProduct =
    MOCK_PRODUCTS.find((p) => p.id === DEFAULT_DEMO_PRODUCT_ID) ?? MOCK_PRODUCTS[0];
  const cleanName = options.uploadedFileName
    ? options.uploadedFileName.replace(/\.[^/.]+$/, '').replace(/[-_]+/g, ' ').trim()
    : baseProduct.name;

  return {
    ...baseProduct,
    id: `scan-${Date.now()}`,
    name: cleanName ? `${cleanName} (Sample Analysis)` : baseProduct.name,
    imageUrl: options.uploadedPreviewUrl ?? baseProduct.imageUrl,
    scannedAt: new Date().toISOString(),
  };
}
