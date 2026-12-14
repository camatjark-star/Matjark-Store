export const PRODUCT_SELECT = "id,slug,name,description,images,price,discount_price,stock_quantity,vendor_id,is_featured,created_at,vendor:vendors!inner(business_name,status,is_open)";
export const PRODUCT_CARD_SELECT = "id,slug,name,images,price,discount_price,stock_quantity,vendor_id,vendor:vendors!inner(business_name,status,is_open)";

