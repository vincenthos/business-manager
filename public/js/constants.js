// Storage key constants - single source of truth
// All localStorage and sessionStorage keys should use these constants

export const STORAGE_KEYS = {
    // Vehicle records (localStorage)
    VEHICLE_DB: 'vehicle_service_db',

    // Stock inventory (localStorage)
    STOCK_DB: 'stock_db',

    // Finance expenses (localStorage)
    FINANCE_EXPENSES: 'finance_expenses',

    // Finance settings (localStorage)
    FINANCE_SETTINGS: 'finance_settings',

    // Invoice data (localStorage) - primary
    INVOICE_DB: 'invoice_db',

    // Invoice history alternate key (localStorage)
    INVOICE_HISTORY_DB: 'invoice_history_db',

    // Shop information (localStorage)
    SHOP: 'shop',

    // Workshop timeline data (localStorage)
    VEHICLE_TIMELINES: 'vehicle_timelines',

    // Invoice transfer data from service manager (sessionStorage)
    INVOICE_TRANSFER_DATA: 'invoice_transfer_data',

    // Timeline type preference (localStorage)
    TIMELINE_TYPE: 'timelineType',
};