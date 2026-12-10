export type CurrencyCode = 'GHS' | 'USD' | 'GBP' | 'EUR' | 'NGN' | 'KES'
export type DateFormat = 'DD/MM/YYYY' | 'MM/DD/YYYY' | 'YYYY-MM-DD'

export interface AppSettings {
  profile: {
    fullName: string
    email: string
    phone: string
    avatarUrl: string
    compactMode: boolean
  }
  business: {
    name: string
    type: string
    email: string
    phone: string
    address: string
    ghanaPostGps: string
    country: string
    logoUrl: string
    description: string
  }
  regional: {
    currency: CurrencyCode
    country: string
    timezone: string
    dateFormat: DateFormat
    numberFormat: '1,234.56' | '1.234,56'
  }
  tax: {
    enabled: boolean
    name: string
    percentage: number
    registrationNumber: string
    additionalSettings: string
  }
  documents: {
    logoUrl: string
    businessName: string
    email: string
    phone: string
    invoicePrefix: string
    paymentTerms: string
    invoiceFooter: string
    receiptFooter: string
    defaultInvoiceNotes: string
  }
  notifications: Record<'lowStock' | 'newSales' | 'invoiceDue' | 'overdueInvoices' | 'expenseActivity' | 'teamInvitations' | 'subscription', boolean>
  security: {
    loginNotifications: boolean
  }
}

export const defaultSettings: AppSettings = {
  profile: { fullName: 'Akosua Mensah', email: 'akosua@akosuas-crafts.example', phone: '+233 24 555 0182', avatarUrl: '', compactMode: false },
  business: { name: 'Akosua’s Crafts', type: 'Retail & Craft', email: 'hello@akosuas-crafts.example', phone: '+233 24 555 0182', address: '14 Oxford Street, Osu, Accra, Ghana', ghanaPostGps: 'GA-123-4567', country: 'Ghana', logoUrl: '', description: 'Locally made crafts, textiles and skincare products.' },
  regional: { currency: 'GHS', country: 'Ghana', timezone: 'Africa/Accra', dateFormat: 'DD/MM/YYYY', numberFormat: '1,234.56' },
  tax: { enabled: false, name: '', percentage: 0, registrationNumber: '', additionalSettings: '' },
  documents: { logoUrl: '', businessName: 'Akosua’s Crafts', email: 'hello@akosuas-crafts.example', phone: '+233 24 555 0182', invoicePrefix: 'SME-INV', paymentTerms: '14 days', invoiceFooter: 'Thank you for your business.', receiptFooter: 'We appreciate your support of local craft.', defaultInvoiceNotes: '' },
  notifications: { lowStock: true, newSales: true, invoiceDue: true, overdueInvoices: true, expenseActivity: false, teamInvitations: true, subscription: true },
  security: { loginNotifications: true },
}
