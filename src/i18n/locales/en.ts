export const en = {
  common: {
    unavailable: "Unavailable",
    save: "Save",
    cancel: "Cancel",
    edit: "Edit",
    add: "Add",
    search: "Search",
    filter: "Filter",
    all: "All",
    loading: "Loading…",
    retry: "Retry",
    confirm: "Confirm",
    back: "Back",
    close: "Close",
    yes: "Yes",
    no: "No",
    required: "This field is required",
    saved: "Saved successfully.",
    saveFailed: "Could not save changes. Try again.",
    items: { one: "One item", other: "{count} items" },
  },
  navigation: {
    home: "Home", store: "Store", products: "Products", categories: "Categories", stores: "Stores", cart: "Cart", account: "My account", orders: "My orders", notifications: "Notifications", support: "Help and support", signIn: "Sign in", signOut: "Sign out", admin: "Administration", merchant: "Merchant dashboard",
  },
  orderStatus: {
    pending: "Awaiting confirmation", accepted: "Order confirmed", preparing: "Preparing", ready: "Ready to ship", shipped: "Shipped", out_for_delivery: "Out for delivery", delivered: "Delivered", completed: "Complete", cancelled: "Cancelled", canceled: "Cancelled", rejected: "Rejected", delivery_failed: "Delivery failed", refunded: "Refunded", partially_refunded: "Partially refunded",
  },
  paymentStatus: { pending: "Awaiting payment", unpaid: "Unpaid", paid: "Payment confirmed", failed: "Payment failed", rejected: "Payment rejected", refunded: "Refunded", partially_refunded: "Partially refunded", unknown: "Unknown payment status" },
  status: { active: "Active", inactive: "Inactive", approved: "Approved", archived: "Archived", draft: "Draft", open: "Open", processing: "Processing", under_review: "Under review", needs_changes: "Changes required", new: "New", resolved: "Resolved", closed: "Closed", waiting_customer: "Waiting for customer", in_progress: "In progress", preview: "Preview", posted: "Posted", suspended: "Suspended", unknown: "Unknown status" },
  paymentMethod: { apple_pay: "Apple Pay", bank_transfer: "Bank transfer", cash: "Cash", cash_on_delivery: "Cash on delivery", card: "Bank card", cod: "Cash on delivery", google_pay: "Google Pay", instapay: "InstaPay", myfatoorah: "MyFatoorah", online: "Online payment", stripe: "Bank card", vodafone_cash: "Vodafone Cash", other: "Other payment method" },
  role: { admin: "Administrator", customer: "Customer", driver: "Driver", guest: "Guest", merchant: "Merchant", vendor: "Merchant", super_admin: "Platform owner", unknown: "User" },
  currency: { egp: "Egyptian pound", code: "Currency code", nameArabic: "Arabic currency name", nameEnglish: "English currency name", symbol: "Display symbol", decimalPlaces: "Decimal places", exchangeRate: "Exchange rate against EGP", exchangeRateHelp: "Value of one currency unit in Egyptian pounds. EGP is 1.", lastUpdated: "Exchange rate updated", default: "Default currency", active: "Active", inactive: "Inactive", defaultBadge: "Default", history: "Exchange rate history", historyEmpty: "No exchange rate changes recorded.", add: "Add currency", update: "Update currency", setDefault: "Set as default currency", activate: "Activate currency", deactivate: "Disable currency", rateNote: "Reason for rate update", saveSuccess: "Currency and exchange rate saved.", saveError: "Could not save the currency. Check the data and permissions.", rateError: "The exchange rate must be positive.", referenced: "A currency linked to financial transactions cannot be deleted. Disable it instead.", baseLocked: "The Egyptian pound is the accounting base currency.", futureSupport: "Changing the default currency does not enable unsupported payment gateways.", noRates: "No other currencies are registered.", codeExists: "This currency code is already in use.", defaultRequired: "Set another active currency as default before disabling the current one.", loadFailed: "Could not load currency and exchange rate data. Reload the page.", currency: "Currency", rate: "Exchange rate", updatedBy: "Updated by" },
  finance: { subtotal: "Items subtotal", discount: "Discount", shipping: "Shipping", tax: "Tax", total: "Total", commission: "Commission", balance: "Balance", settlement: "Settlement", exchangeRateSnapshot: "Exchange rate at transaction time", currencySnapshot: "Transaction currency", mixedCurrencyBlocked: "Amounts in different currencies cannot be added without a documented conversion." },
  settings: { currencies: "Currencies", language: "Language", region: "Time zone", taxes: "Taxes", paymentMethods: "Payment methods", shipping: "Shipping", orderStatuses: "Order statuses", general: "General settings", currencyBase: "Base currency" },
  errors: { permission: "You are not allowed to perform this action.", invalidInput: "Check the entered information and try again.", operationFailed: "The operation could not be completed. Try again.", notFound: "The requested information was not found.", unsupportedCurrency: "This currency is not currently available for financial transactions." },
} as const;

export default en;
