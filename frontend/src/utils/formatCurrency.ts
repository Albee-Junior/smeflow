export function formatCurrency(amount: number) {
  let currency = 'GHS'
  try {
    const stored = localStorage.getItem('smeflow-settings')
    if (stored) {
      const regional = JSON.parse(stored).regional as { currency?: string } | undefined
      if (regional?.currency && /^[A-Z]{3}$/.test(regional.currency)) currency = regional.currency
    }
  } catch (error) {
    console.warn('Unable to read the selected display currency.', error)
  }
  if (currency === 'GHS') return `GH₵ ${amount.toLocaleString('en-GH', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
  return new Intl.NumberFormat('en-GH', { style: 'currency', currency, minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(amount)
}
