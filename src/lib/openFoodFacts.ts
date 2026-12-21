export interface FoodProduct {
  barcode: string;
  name: string;
  brands?: string;
  quantity?: string;
  imageUrl?: string;
  ecoscoreGrade?: string;
  ecoscoreScore?: number;
  co2Per100g?: number;
  packaging: string[];
  labels: string[];
  origins: string[];
  ecoTags: string[];
  nutriscoreGrade?: string;
  novaGroup?: number;
  nutriments: {
    kcal?: number;
    fat?: number;
    saturatedFat?: number;
    sugars?: number;
    salt?: number;
    fiber?: number;
    protein?: number;
  };
}

export type FoodLookupResult =
  | { found: true; product: FoodProduct }
  | { found: false; message: string };

const FIELDS = [
  'product_name',
  'product_name_en',
  'brands',
  'quantity',
  'image_front_small_url',
  'image_url',
  'ecoscore_grade',
  'ecoscore_score',
  'ecoscore_data',
  'nutriscore_grade',
  'nova_group',
  'nutriments',
  'labels_tags',
  'packaging_tags',
  'origins_tags',
  'ingredients_analysis_tags',
].join(',');

function cleanTags(tags: unknown, limit = 5): string[] {
  if (!Array.isArray(tags)) return [];
  return tags
    .filter((t): t is string => typeof t === 'string' && t.length > 0)
    .map((t) => t.replace(/^[a-z]{2}:/, '').replace(/-/g, ' '))
    .slice(0, limit);
}

function num(v: unknown): number | undefined {
  return typeof v === 'number' && Number.isFinite(v) ? v : undefined;
}

export async function lookupFoodByBarcode(rawCode: string): Promise<FoodLookupResult> {
  const code = rawCode.trim();
  if (!code) {
    return { found: false, message: 'Not in our database of known foods.' };
  }

  const url = `https://world.openfoodfacts.org/api/v2/product/${encodeURIComponent(code)}.json?fields=${FIELDS}`;
  const res = await fetch(url);
  if (res.status === 404) {
    return { found: false, message: 'Not in our database of known foods.' };
  }
  if (!res.ok) {
    throw new Error(`Open Food Facts returned ${res.status}`);
  }

  const json = (await res.json()) as { status?: number; product?: Record<string, unknown> };
  if (json.status !== 1 || !json.product) {
    return { found: false, message: 'Not in our database of known foods.' };
  }

  const p = json.product;
  const nut = (p.nutriments as Record<string, unknown> | undefined) ?? {};
  const ecoData = (p.ecoscore_data as Record<string, unknown> | undefined) ?? {};
  const agri = (ecoData.agribalyse as Record<string, unknown> | undefined) ?? {};

  const name =
    (typeof p.product_name_en === 'string' && p.product_name_en.trim()) ||
    (typeof p.product_name === 'string' && p.product_name.trim()) ||
    'Unnamed product';

  const co2Total = num(agri.co2_total);

  return {
    found: true,
    product: {
      barcode: code,
      name,
      brands: typeof p.brands === 'string' && p.brands.trim() ? p.brands.trim() : undefined,
      quantity: typeof p.quantity === 'string' && p.quantity.trim() ? p.quantity.trim() : undefined,
      imageUrl:
        (typeof p.image_front_small_url === 'string' && p.image_front_small_url) ||
        (typeof p.image_url === 'string' && p.image_url) ||
        undefined,
      ecoscoreGrade: typeof p.ecoscore_grade === 'string' ? p.ecoscore_grade.toLowerCase() : undefined,
      ecoscoreScore: num(p.ecoscore_score),
      co2Per100g: co2Total !== undefined ? Math.round(co2Total * 100) / 100 : undefined,
      packaging: cleanTags(p.packaging_tags, 4),
      labels: cleanTags(p.labels_tags, 5),
      origins: cleanTags(p.origins_tags, 3),
      ecoTags: cleanTags(p.ingredients_analysis_tags, 4),
      nutriscoreGrade: typeof p.nutriscore_grade === 'string' ? p.nutriscore_grade.toLowerCase() : undefined,
      novaGroup: num(p.nova_group),
      nutriments: {
        kcal: num(nut['energy-kcal_100g']),
        fat: num(nut.fat_100g),
        saturatedFat: num(nut['saturated-fat_100g']),
        sugars: num(nut.sugars_100g),
        salt: num(nut.salt_100g),
        fiber: num(nut.fiber_100g),
        protein: num(nut.proteins_100g),
      },
    },
  };
}
