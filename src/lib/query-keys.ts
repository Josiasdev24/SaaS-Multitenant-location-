export const PROPERTIES_KEY = ["properties"] as const;
export const TENANTS_KEY = ["tenants"] as const;
export const LEASES_KEY = ["leases"] as const;
export const DASHBOARD_KEY = ["dashboard"] as const;
export const propertyKey = (id: string) => ["property", id] as const;
export const INVOICES_KEY = ["invoices"] as const;
export const RENT_PAYMENTS_KEY = ["rent-payments"] as const;
export const CHARGES_KEY = ["charges"] as const;
export const EXPENSES_KEY = ["expenses"] as const;
export const REF_DATA_KEY = ["ref-data"] as const;
/** Tout ce que dépend d'un paiement ou d'une facture. */
export const FINANCE_KEYS = [INVOICES_KEY, RENT_PAYMENTS_KEY, DASHBOARD_KEY] as const;
export const MAINTENANCE_KEY = ["maintenance"] as const;
export const DOCUMENTS_KEY = ["documents"] as const;
export const NOTIFICATIONS_KEY = ["notifications"] as const;
