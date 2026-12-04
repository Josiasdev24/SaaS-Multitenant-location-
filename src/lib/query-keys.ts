export const PROPERTIES_KEY = ["properties"] as const;
export const TENANTS_KEY = ["tenants"] as const;
export const LEASES_KEY = ["leases"] as const;
export const DASHBOARD_KEY = ["dashboard"] as const;
export const propertyKey = (id: string) => ["property", id] as const;
