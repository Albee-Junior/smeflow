import { useState, type FormEvent } from 'react'
import { ArrowDownLeft, Package, ShoppingBag, Wallet, X } from 'lucide-react'
import type { QuickAction } from '../types'

interface QuickActionModalProps {
  action: QuickAction
  onClose: () => void
  onSuccess: (message: string) => void
}

const actionDetails = {
  sale: { title: 'Record a sale', description: 'Add a new transaction to your sales.', submit: 'Save sale', success: 'Sale recorded successfully.', icon: ShoppingBag },
  product: { title: 'Add a product', description: 'Add a product to your business inventory.', submit: 'Add product', success: 'Product added to your inventory.', icon: Package },
  expense: { title: 'Add an expense', description: 'Keep track of a business expense.', submit: 'Save expense', success: 'Expense recorded successfully.', icon: Wallet },
}

export function QuickActionModal({ action, onClose, onSuccess }: QuickActionModalProps) {
  const [error, setError] = useState('')
  const details = actionDetails[action]
  const Icon = details.icon

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const formData = new FormData(event.currentTarget)
    const name = String(formData.get('name') ?? '').trim()
    const amount = Number(formData.get('amount'))
    if (!name || !Number.isFinite(amount) || amount <= 0) {
      setError('Enter a name and a valid amount greater than zero.')
      return
    }
    onSuccess(details.success)
  }

  return <div className="modal-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose() }}>
    <div className="action-modal" role="dialog" aria-modal="true" aria-labelledby="modal-title">
      <div className="modal-heading"><span className="modal-icon"><Icon size={19} /></span><button className="icon-button" aria-label="Close dialog" onClick={onClose}><X size={19} /></button></div>
      <h2 id="modal-title">{details.title}</h2><p className="modal-description">{details.description}</p>
      <form onSubmit={handleSubmit}>
        <label>{action === 'sale' ? 'Customer or item' : action === 'product' ? 'Product name' : 'Expense name'}<input name="name" placeholder={action === 'sale' ? 'e.g. Ama Serwaa · Kente Tote' : action === 'product' ? 'e.g. Handwoven basket' : 'e.g. Packaging supplies'} autoFocus /></label>
        <label>{action === 'product' ? 'Unit price (GH₵)' : 'Amount (GH₵)'}<div className="amount-input"><ArrowDownLeft size={15} /><input name="amount" type="number" min="0.01" step="0.01" placeholder="0.00" /></div></label>
        {action === 'product' && <label>Quantity in stock<input name="quantity" type="number" min="0" step="1" placeholder="e.g. 20" /></label>}
        {error && <p className="form-error" role="alert">{error}</p>}
        <div className="modal-actions"><button type="button" className="button button-secondary" onClick={onClose}>Cancel</button><button type="submit" className="button button-primary">{details.submit}</button></div>
      </form>
      <p className="mock-data-note">Demo mode · Your information won’t be saved.</p>
    </div>
  </div>
}
