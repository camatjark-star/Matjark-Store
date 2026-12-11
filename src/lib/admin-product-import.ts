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
  "نسبة الضريبة": "tax_rate",
  "مدة التحضير بالدقائق": "preparation_minutes",
  "الصور (json)": "images_json",
  "المواصفات (json)": "specifications_json",
  "متاح": "is_available",
  "مميز": "is_featured",
};

export function normalizeAdminProductCsvHeaders(headers: string[]) {
  return headers.map((header) => {
    const normalized = header.trim().toLocaleLowerCase();
    return Object.hasOwn(arabicHeaderAliases, normalized) ? arabicHeaderAliases[normalized] : normalized;
  });
}
