const arabicHeaderAliases: Record<string, string> = {
  "معرف المتجر": "vendor_id",
  "معرّف المتجر": "vendor_id",
  "معرف القسم": "category_id",
  "معرّف القسم": "category_id",
  "اسم المنتج": "name",
  "الوصف": "description",
  "السعر": "price",
  "سعر الخصم": "discount_price",
  "الكمية": "stock_quantity",
  "رمز sku": "sku",
  "رمز المنتج": "sku",
  "الباركود": "barcode",
  "التصنيف": "category",
  "التكلفة": "cost",
  "العلامة التجارية": "brand",
  "الوحدة": "unit",
  "نسبة الضريبة": "tax_rate",
  "مدة التحضير بالدقائق": "preparation_minutes",
  "الصور (json)": "images_json",
  "الصور": "images_json",
  "المواصفات (json)": "specifications_json",
  "المواصفات": "specifications_json",
  "متاح": "is_available",
  "مميز": "is_featured",
};

const englishHeaderAliases: Record<string, string> = {
  "product name": "name", "item name": "name", "sale price": "price", "selling price": "price",
  "discount price": "discount_price", quantity: "stock_quantity", qty: "stock_quantity", stock: "stock_quantity",
  "product code": "sku", "item code": "sku", "bar code": "barcode", category: "category",
  "tax rate": "tax_rate", "preparation minutes": "preparation_minutes", "images": "images_json", "photos": "images_json",
  "specifications": "specifications_json", brand: "brand", unit: "unit", cost: "cost", "is available": "is_available",
  availability: "is_available", available: "is_available", "is featured": "is_featured", featured: "is_featured",
};

export function normalizeAdminProductCsvHeaders(headers: string[]) {
  return headers.map((header) => {
    const normalized = header.trim().toLocaleLowerCase();
    if (Object.hasOwn(arabicHeaderAliases, normalized)) return arabicHeaderAliases[normalized];
    return Object.hasOwn(englishHeaderAliases, normalized) ? englishHeaderAliases[normalized] : normalized;
  });
}
