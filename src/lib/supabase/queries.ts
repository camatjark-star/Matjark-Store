const PRODUCT_VARIANTS_SELECT = "variants:product_variants_public(id,name,price_delta,is_available,is_default,sort_order)";
export const PRODUCT_SELECT = `id,slug,name,description,images,price,discount_price,in_stock,vendor_id,local_store_id,catalog_scope,is_featured,created_at,vendor:vendors(business_name,status,is_open,inventory_mode),local_store:local_category_stores!products_local_store_fk(name,status),${PRODUCT_VARIANTS_SELECT}`;
export const PRODUCT_CARD_SELECT = `id,slug,name,images,price,discount_price,in_stock,vendor_id,local_store_id,catalog_scope,category_id,created_at,vendor:vendors(business_name,status,is_open,inventory_mode),local_store:local_category_stores!products_local_store_fk(name,status),${PRODUCT_VARIANTS_SELECT}`;

