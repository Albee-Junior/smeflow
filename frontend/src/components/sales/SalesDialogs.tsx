import { useMemo, useState, type FormEvent } from 'react'
import { Check, Printer, RotateCcw, X } from 'lucide-react'
import { businessDetails } from '../../data/sales'
import { formatCurrency } from '../../utils/formatCurrency'
import { getAvailableRefundQuantity, type RefundItemSelection, type RefundRecord, type RefundResult, type Sale } from '../../types/sales'
import { SMEFlowMark } from '../SMEFlowMark'

export function ReceiptModal({ sale, onClose }: { sale: Sale; onClose: () => void }) {
  return <div className="modal-backdrop receipt-modal-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose() }}>
    <section className="receipt-modal" role="dialog" aria-modal="true" aria-labelledby="receipt-title">
      <div className="receipt-modal-actions"><span>Sale receipt</span><div><button className="button button-secondary" onClick={() => window.print()}><Printer size={15} /> Print</button><button className="icon-button" aria-label="Close receipt" onClick={onClose}><X size={19} /></button></div></div>
      <article className="print-receipt">
        <header className="receipt-business">
          <SMEFlowMark className="receipt-brand-mark" />
          <strong id="receipt-title">{businessDetails.name}</strong>
          <p>{businessDetails.address}</p><p>{businessDetails.phone} · {businessDetails.email}</p><small>TIN: {businessDetails.tin}</small>
        </header>
        <div className="receipt-title-row"><div><h2>SALES RECEIPT</h2><strong>{sale.receiptNumber}</strong></div><span className={`product-status ${sale.paymentStatus.toLowerCase().replaceAll(' ', '-')}`}>{sale.paymentStatus}</span></div>
        <div className="receipt-details">
          <div><small>DATE</small><strong>{new Intl.DateTimeFormat('en-GH', { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(sale.createdAt))}</strong></div>
          <div><small>CUSTOMER</small><strong>{sale.customerName}</strong>{sale.customerPhone && <span>{sale.customerPhone}</span>}</div>
        </div>
        <table className="receipt-items-table"><thead><tr><th>ITEM</th><th>QTY</th><th>UNIT PRICE</th><th>TOTAL</th></tr></thead><tbody>
          {sale.items.map((item, index) => <tr key={`${item.productId}-${index}`}><td><strong>{item.productName}</strong><small>{item.sku}</small></td><td>{item.quantity}</td><td>{formatCurrency(item.unitPrice)}</td><td>{formatCurrency(item.unitPrice * item.quantity)}</td></tr>)}
        </tbody></table>
        <div className="receipt-totals">
          <div><span>Subtotal</span><strong>{formatCurrency(sale.subtotal)}</strong></div>
          {sale.discountAmount > 0 && <div><span>Discount{sale.discountType === 'percentage' ? ` (${sale.discountValue}%)` : ''}</span><strong>− {formatCurrency(sale.discountAmount)}</strong></div>}
          {sale.taxAmount > 0 && <div><span>Tax</span><strong>{formatCurrency(sale.taxAmount)}</strong></div>}
          <div className="receipt-grand-total"><span>Total</span><strong>{formatCurrency(sale.total)}</strong></div>
          <div><span>Amount paid · {sale.paymentMethod}</span><strong>{formatCurrency(sale.amountPaid)}</strong></div>
          {sale.outstandingBalance > 0 && <div className="receipt-balance"><span>Outstanding balance</span><strong>{formatCurrency(sale.outstandingBalance)}</strong></div>}
          {sale.refundedAmount > 0 && <div><span>Refunded to date</span><strong>− {formatCurrency(sale.refundedAmount)}</strong></div>}
        </div>
        <footer className="receipt-thanks"><Check size={15} /> Thank you for supporting a local Ghanaian business.</footer>
      </article>
    </section>
  </div>
}

interface RefundModalProps {
  sale: Sale
  onClose: () => void
  onComplete: (result: RefundResult) => boolean
}

interface RefundDraftItem extends RefundItemSelection {
  maxQuantity: number
  refundUnitAmount: number
}

export function RefundModal({ sale, onClose, onComplete }: RefundModalProps) {
  const [reason, setReason] = useState('')
  const [error, setError] = useState('')
  const [confirming, setConfirming] = useState(false)
  const [items, setItems] = useState<RefundDraftItem[]>(() => sale.items.map((item) => ({
    productId: item.productId,
    productName: item.productName,
    quantity: 0,
    unitPrice: item.unitPrice,
    restock: true,
    maxQuantity: getAvailableRefundQuantity(item),
    refundUnitAmount: sale.subtotal > 0 ? roundMoney(item.unitPrice * sale.total / sale.subtotal) : 0,
  })))
  const refundablePaid = Math.max(0, sale.amountPaid - sale.refundedAmount)
  const refundTotal = useMemo(() => items.reduce((total, item) => total + item.quantity * item.refundUnitAmount, 0), [items])
  const selectedItems = items.filter((item) => item.quantity > 0)

  function updateItem(productId: string, update: Partial<RefundDraftItem>) {
    setItems((current) => current.map((item) => item.productId === productId ? { ...item, ...update } : item))
    setError('')
  }

  function handleReview(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!selectedItems.length) {
      setError('Select at least one item and quantity to refund.')
      return
    }
    if (!reason.trim()) {
      setError('Provide a reason for this refund.')
      return
    }
    if (selectedItems.some((item) => !Number.isInteger(item.quantity) || item.quantity < 0 || item.quantity > item.maxQuantity)) {
      setError('Refund quantities must be whole numbers within the remaining quantity.')
      return
    }
    if (refundTotal <= 0 || refundTotal > refundablePaid) {
      setError(`Refund total cannot exceed the remaining amount paid (${formatCurrency(refundablePaid)}).`)
      return
    }
    setConfirming(true)
  }

  function confirmRefund() {
    const now = new Date().toISOString()
    const refund: RefundRecord = {
      id: crypto.randomUUID(),
      saleId: sale.id,
      reason: reason.trim(),
      createdAt: now,
      items: selectedItems.map((item) => ({
        productId: item.productId,
        productName: item.productName,
        quantity: item.quantity,
        unitPrice: item.unitPrice,
        restock: item.restock,
      })),
      total: refundTotal,
    }
    const itemsAfterRefund = sale.items.map((saleItem) => {
      const selected = selectedItems.find((item) => item.productId === saleItem.productId)
      return selected ? { ...saleItem, refundedQuantity: saleItem.refundedQuantity + selected.quantity } : saleItem
    })
    const allItemsRefunded = itemsAfterRefund.every((item) => item.refundedQuantity >= item.quantity)
    const updatedSale: Sale = {
      ...sale,
      items: itemsAfterRefund,
      refundedAmount: sale.refundedAmount + refundTotal,
      refundStatus: allItemsRefunded ? 'Refunded' : 'Partially refunded',
      refunds: [...sale.refunds, refund],
    }
    if (onComplete({ sale: updatedSale, refund, movements: [] })) onClose()
  }

  return <div className="modal-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose() }}>
    <section className="action-modal refund-modal" role="dialog" aria-modal="true" aria-labelledby="refund-title" onKeyDown={(event) => { if (event.key === 'Escape') onClose() }}>
      <div className="modal-heading"><span className="modal-icon"><RotateCcw size={19} /></span><button className="icon-button" aria-label="Close refund" onClick={onClose}><X size={19} /></button></div>
      <h2 id="refund-title">{confirming ? 'Confirm refund' : 'Refund items'}</h2>
      <p className="modal-description">{sale.receiptNumber} · {sale.customerName} · Paid: {formatCurrency(refundablePaid)}</p>
      {confirming ? <div className="refund-confirmation">
        <p>Refund <strong>{formatCurrency(refundTotal)}</strong> to the customer?</p>
        <div className="refund-confirm-items">{selectedItems.map((item) => <div key={item.productId}><span>{item.quantity} × {item.productName}</span><span>{item.restock ? 'Restock' : 'Do not restock'}</span></div>)}</div>
        <p className="refund-reason-confirmation">Reason: {reason.trim()}</p>
        {error && <p className="form-error" role="alert">{error}</p>}
        <div className="modal-actions"><button className="button button-secondary" onClick={() => setConfirming(false)}>Go back</button><button className="button button-danger" onClick={confirmRefund}>Confirm refund</button></div>
      </div> : <form onSubmit={handleReview}>
        <div className="refund-item-list">{items.map((item) => <div className="refund-item-row" key={item.productId}>
          <div className="refund-item-copy"><strong>{item.productName}</strong><small>Up to {item.maxQuantity} refundable · {formatCurrency(item.refundUnitAmount)} refund per unit</small></div>
          <input aria-label={`Quantity to refund for ${item.productName}`} type="number" min="0" max={item.maxQuantity} step="1" value={item.quantity} onChange={(event) => updateItem(item.productId, { quantity: Number(event.currentTarget.value) })} />
          <label className="restock-toggle"><input type="checkbox" checked={item.restock} disabled={item.quantity === 0} onChange={(event) => updateItem(item.productId, { restock: event.currentTarget.checked })} />Restock</label>
        </div>)}</div>
        <label className="refund-reason-field">Refund reason <span className="required-mark">*</span><textarea rows={2} maxLength={240} value={reason} onChange={(event) => setReason(event.currentTarget.value)} placeholder="e.g. Product arrived damaged" /></label>
        <div className="refund-total-row"><span>Refund total</span><strong>{formatCurrency(refundTotal)}</strong></div>
        {error && <p className="form-error" role="alert">{error}</p>}
        <div className="modal-actions"><button type="button" className="button button-secondary" onClick={onClose}>Cancel</button><button type="submit" className="button button-primary">Review refund</button></div>
        <p className="mock-data-note">Restock is optional per item. Refunds cannot exceed the remaining amount paid.</p>
      </form>}
    </section>
  </div>
}

function roundMoney(value: number) {
  return Math.round((value + Number.EPSILON) * 100) / 100
}
