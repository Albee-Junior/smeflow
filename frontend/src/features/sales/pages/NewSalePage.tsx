import { useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { ArrowLeft, ArrowRight, Banknote, Check, ChevronDown, Minus, Plus, Search, ShoppingBag, Smartphone, Trash2, UserRound, Wallet } from 'lucide-react'
import { formatCurrency } from '../../../utils/formatCurrency'
import type { Product } from '../../../types/products'
import { getPaymentStatus, type PaymentMethod, type Sale, type SaleCompletionResult, type SaleDiscountType, type SaleDraftItem, type StockMovement } from '../../../types/sales'
import { CustomerFormModal } from '../../customers/components/CustomerDialogs'
import type { Customer, CustomerFormValues } from '../../customers/types/customer'

interface NewSalePageProps {
  products: Product[]
  customers: Customer[]
  onCustomersChange: (customers: Customer[] | ((current: Customer[]) => Customer[])) => void
  onNotice: (message: string) => void
  onComplete: (result: SaleCompletionResult) => boolean
  onCancel: () => void
}

const walkInCustomer = 'walk-in'
const otherCustomer = 'other'

const paymentMethods: Array<{ value: PaymentMethod; icon: typeof Banknote }> = [
  { value: 'Cash', icon: Banknote },
  { value: 'Mobile Money', icon: Smartphone },
  { value: 'Bank Transfer', icon: Wallet },
]

export function NewSalePage({ products, customers, onCustomersChange, onNotice, onComplete, onCancel }: NewSalePageProps) {
  const navigate = useNavigate()
  const [cart, setCart] = useState<SaleDraftItem[]>([])
  const [search, setSearch] = useState('')
  const [category, setCategory] = useState('All categories')
  const [customer, setCustomer] = useState(walkInCustomer)
  const [customCustomer, setCustomCustomer] = useState('')
  const [discountType, setDiscountType] = useState<SaleDiscountType>('fixed')
  const [discountValue, setDiscountValue] = useState(0)
  const [taxAmount, setTaxAmount] = useState(0)
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('Cash')
  const [fullPayment, setFullPayment] = useState(true)
  const [amountTendered, setAmountTendered] = useState(0)
  const [error, setError] = useState('')
  const [productMenuOpen, setProductMenuOpen] = useState(false)
  const [confirmCheckout, setConfirmCheckout] = useState(false)
  const [confirmCancel, setConfirmCancel] = useState(false)
  const [addingCustomer, setAddingCustomer] = useState(false)

  const categories = useMemo(() => ['All categories', ...new Set(products.filter((product) => !product.archived).map((product) => product.category))], [products])
  const filteredProducts = useMemo(() => products.filter((product) => {
    if (product.archived) return false
    const query = search.trim().toLocaleLowerCase()
    if (query && !product.name.toLocaleLowerCase().includes(query) && !product.sku.toLocaleLowerCase().includes(query)) return false
    return category === 'All categories' || product.category === category
  }), [products, search, category])

  const subtotal = cart.reduce((total, item) => total + item.quantity * item.unitPrice, 0)
  const rawDiscount = discountType === 'percentage' ? subtotal * Math.max(0, Math.min(100, discountValue)) / 100 : Math.max(0, discountValue)
  const discountAmount = roundMoney(Math.min(subtotal, rawDiscount))
  const safeTaxAmount = roundMoney(Math.max(0, taxAmount))
  const total = roundMoney(Math.max(0, subtotal - discountAmount + safeTaxAmount))
  const paid = fullPayment ? total : roundMoney(Math.max(0, Math.min(total, amountTendered)))
  const outstanding = roundMoney(Math.max(0, total - paid))

  function addProduct(product: Product) {
    if (product.availableStock <= 0) {
      setError(`${product.name} is out of stock.`)
      return
    }
    setError('')
    const existing = cart.find((item) => item.productId === product.id)
    if (existing && existing.quantity >= product.availableStock) {
      setError(`Only ${product.availableStock} ${product.unit}${product.availableStock === 1 ? '' : 's'} available for ${product.name}.`)
      return
    }
    setCart((current) => {
      if (existing) {
        return current.map((item) => item.productId === product.id ? { ...item, quantity: item.quantity + 1, availableStock: product.availableStock } : item)
      }
      return [...current, { productId: product.id, productName: product.name, sku: product.sku, quantity: 1, unitPrice: product.sellingPrice, availableStock: product.availableStock }]
    })
  }

  function updateQuantity(productId: string, nextQuantity: number) {
    setError('')
    setCart((current) => current.map((item) => {
      if (item.productId !== productId) return item
      const product = products.find((candidate) => candidate.id === productId)
      const max = product?.availableStock ?? item.availableStock
      return { ...item, availableStock: max, quantity: Math.max(1, Math.min(max, Math.floor(nextQuantity))) }
    }))
  }

  function removeItem(productId: string) {
    setCart((current) => current.filter((item) => item.productId !== productId))
  }

  function reviewCheckout() {
    if (!cart.length) {
      setError('Add at least one product to the sale.')
      return
    }
    const outOfStockItem = cart.find((item) => {
      const currentProduct = products.find((product) => product.id === item.productId)
      return !currentProduct || item.quantity > currentProduct.availableStock
    })
    if (outOfStockItem) {
      setError(`${outOfStockItem.productName} has insufficient stock. Update the quantity and try again.`)
      return
    }
    if (!Number.isFinite(taxAmount) || taxAmount < 0 || !Number.isFinite(discountValue) || discountValue < 0 || (discountType === 'percentage' && discountValue > 100) || (discountType === 'fixed' && discountValue > subtotal)) {
      setError('Enter valid tax and discount values. Fixed discounts cannot exceed the subtotal; percentage discounts cannot exceed 100%.')
      return
    }
    if (!Number.isFinite(amountTendered) || amountTendered < 0 || amountTendered > total) {
      setError('Partial payment must be between zero and the sale total.')
      return
    }
    if (customer === otherCustomer && !customCustomer.trim()) {
      setError('Enter a customer name or select walk-in customer.')
      return
    }

    setConfirmCheckout(true)
  }

  function completeCheckout() {
    setConfirmCheckout(false)
    const now = new Date()
    const id = crypto.randomUUID()
    const receiptNumber = `SME-${now.getFullYear()}-${id.slice(0, 6).toUpperCase()}`
    const customerRecord = customers.find((item) => item.id === customer)
    const customerName = customer === otherCustomer ? customCustomer.trim() : customerRecord?.name ?? 'Walk-in customer'
    const sale: Sale = {
      id,
      receiptNumber,
      saleStatus: 'Completed',
      customerId: customerRecord?.id ?? null,
      customerName,
      customerPhone: customerRecord?.phone ?? '',
      items: cart.map((item) => ({
        productId: item.productId,
        productName: item.productName,
        sku: item.sku,
        quantity: item.quantity,
        unitPrice: item.unitPrice,
        unitCost: products.find((product) => product.id === item.productId)?.costPrice,
        refundedQuantity: 0,
      })),
      subtotal: roundMoney(subtotal),
      discountType: discountValue > 0 ? discountType : null,
      discountValue: discountValue > 0 ? discountValue : 0,
      discountAmount,
      taxAmount: safeTaxAmount,
      total,
      amountPaid: paid,
      outstandingBalance: outstanding,
      paymentMethod,
      paymentStatus: getPaymentStatus(paid, total),
      createdAt: now.toISOString(),
      refundStatus: null,
      refundedAmount: 0,
      refunds: [],
    }
    const movements: StockMovement[] = cart.map((item) => ({
      id: crypto.randomUUID(),
      productId: item.productId,
      productName: item.productName,
      sku: item.sku,
      type: 'reduce',
      quantity: item.quantity,
      reason: `POS sale · ${receiptNumber}`,
      date: now.toISOString(),
      source: 'sale',
    }))

    if (onComplete({ sale, movements })) navigate('/sales')
  }

  function saveCustomer(values: CustomerFormValues) {
    const duplicate = customers.find((item) => item.phone.replace(/\D/g, '') === values.phone.replace(/\D/g, '') || (values.email && item.email.toLowerCase() === values.email.toLowerCase()))
    if (duplicate) {
      onNotice('A customer with this phone number or email already exists.')
      return false
    }
    const { notesText, ...details } = values
    const customerRecord: Customer = {
      ...details,
      id: crypto.randomUUID(),
      notes: notesText ? [{ id: crypto.randomUUID(), body: notesText, createdAt: new Date().toISOString() }] : [],
      registeredAt: new Date().toISOString(),
      status: 'Active',
    }
    onCustomersChange((current) => [customerRecord, ...current])
    setCustomer(customerRecord.id)
    setAddingCustomer(false)
    onNotice(`${customerRecord.name} added to your customers.`)
    return true
  }

  return <section className="pos-page">
    <div className="pos-heading">
      <div><button className="pos-back-link" onClick={onCancel}><ArrowLeft size={15} />Back to sales</button><h1>New sale</h1><p>Choose products and complete checkout.</p></div>
      <span className="pos-draft-badge"><span />Draft sale</span>
    </div>
    <div className="pos-layout">
      <section className="panel pos-catalog-panel">
        <div className="pos-catalog-heading"><div><h2>Choose products</h2><p>Select items to add them to the sale.</p></div><span className="catalog-count">{products.filter((product) => !product.archived && product.availableStock > 0).length} available</span></div>
        <label className="product-search pos-search"><Search size={16} /><input value={search} onChange={(event) => setSearch(event.currentTarget.value)} placeholder="Search products or SKU..." aria-label="Search POS products" />{search && <button aria-label="Clear product search" onClick={() => setSearch('')}>×</button>}</label>
        <div className="pos-category-list" aria-label="Product categories">{categories.map((item) => <button key={item} className={category === item ? 'active' : ''} onClick={() => setCategory(item)}>{item}</button>)}</div>
        <div className="pos-product-grid">
          {filteredProducts.map((product) => <button key={product.id} className={`pos-product-card${product.availableStock === 0 ? ' unavailable' : ''}`} onClick={() => addProduct(product)} disabled={product.availableStock === 0}>
            <span className="pos-product-art"><ShoppingBag size={19} /></span>
            <span className="pos-product-info"><strong>{product.name}</strong><small>{product.sku}</small><span className="pos-product-price">{formatCurrency(product.sellingPrice)}</span></span>
            <span className={`pos-product-stock${product.availableStock <= product.lowStockThreshold ? ' low' : ''}`}>{product.availableStock > 0 ? `${product.availableStock} in stock` : 'Out of stock'}</span>
            {product.availableStock > 0 && <span className="pos-add-product"><Plus size={14} /></span>}
          </button>)}
          {filteredProducts.length === 0 && <div className="pos-empty-products"><Search size={20} /><strong>No products found</strong><span>Try another search or category.</span></div>}
        </div>
      </section>

      <aside className="panel pos-cart-panel">
        <div className="pos-cart-heading"><div><h2>Current sale</h2><p>{cart.reduce((sum, item) => sum + item.quantity, 0)} items</p></div><button className="pos-clear-cart" disabled={!cart.length} onClick={() => { setCart([]); setError('') }}>Clear cart</button></div>
        <div className="pos-customer-field">
          <label htmlFor="pos-customer"><UserRound size={15} />Customer</label>
          <div className="pos-customer-select-wrap"><select id="pos-customer" value={customer} onChange={(event) => setCustomer(event.currentTarget.value)}><option value={walkInCustomer}>Walk-in customer</option>{customers.filter((item) => item.status === 'Active').map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}<option value={otherCustomer}>Other customer (not saved)</option></select><ChevronDown size={15} /></div>
          {customer === otherCustomer && <input className="pos-custom-customer" value={customCustomer} onChange={(event) => setCustomCustomer(event.currentTarget.value)} placeholder="Customer name" aria-label="Customer name" />}
          <button type="button" className="pos-add-customer-link" onClick={() => setAddingCustomer(true)}><Plus size={13} /> Add customer</button>
        </div>
        <div className="pos-cart-items">
          {cart.length === 0 ? <div className="pos-empty-cart"><span><ShoppingBag size={20} /></span><strong>Your cart is empty</strong><p>Select a product to get started. Your stock will only update when checkout is completed.</p></div> : cart.map((item) => <div className="pos-cart-item" key={item.productId}>
            <div className="pos-cart-item-top"><div><strong>{item.productName}</strong><small>{formatCurrency(item.unitPrice)} each · {item.sku}</small></div><button className="pos-remove-item" aria-label={`Remove ${item.productName}`} onClick={() => removeItem(item.productId)}><Trash2 size={15} /></button></div>
            <div className="pos-cart-item-bottom"><div className="quantity-stepper"><button aria-label={`Decrease ${item.productName} quantity`} disabled={item.quantity <= 1} onClick={() => updateQuantity(item.productId, item.quantity - 1)}><Minus size={13} /></button><span>{item.quantity}</span><button aria-label={`Increase ${item.productName} quantity`} disabled={item.quantity >= (products.find((product) => product.id === item.productId)?.availableStock ?? item.availableStock)} onClick={() => updateQuantity(item.productId, item.quantity + 1)}><Plus size={13} /></button></div><strong>{formatCurrency(item.quantity * item.unitPrice)}</strong></div>
          </div>)}
        </div>
        <div className="pos-checkout">
          <button className="pos-optional-toggle" onClick={() => setProductMenuOpen((open) => !open)} aria-expanded={productMenuOpen}><span>Discount &amp; tax</span><ChevronDown size={15} className={productMenuOpen ? 'chevron-up' : ''} /></button>
          {productMenuOpen && <div className="pos-adjustment-fields">
            <label>Discount type<select value={discountType} onChange={(event) => setDiscountType(event.currentTarget.value as SaleDiscountType)}><option value="fixed">Fixed amount (GH₵)</option><option value="percentage">Percentage (%)</option></select></label>
            <label>Discount value<input type="number" min="0" max={discountType === 'percentage' ? 100 : subtotal} step="0.01" value={discountValue} onChange={(event) => setDiscountValue(Number(event.currentTarget.value))} /></label>
            <label className="pos-tax-field">Tax amount (GH₵)<input type="number" min="0" step="0.01" value={taxAmount} onChange={(event) => setTaxAmount(Number(event.currentTarget.value))} /><small>Optional · Set a tax amount if configured for your business. No rate is assumed.</small></label>
          </div>}
          <div className="pos-total-line"><span>Subtotal</span><span>{formatCurrency(subtotal)}</span></div>
          {discountAmount > 0 && <div className="pos-total-line discount-line"><span>Discount{discountType === 'percentage' ? ` (${discountValue}%)` : ''}</span><span>− {formatCurrency(discountAmount)}</span></div>}
          {safeTaxAmount > 0 && <div className="pos-total-line"><span>Tax</span><span>{formatCurrency(safeTaxAmount)}</span></div>}
          <div className="pos-grand-total"><span>Total due</span><strong>{formatCurrency(total)}</strong></div>
          <div className="pos-payment-heading"><span>Payment method</span><small>Choose how the customer pays</small></div>
          <div className="pos-payment-methods">{paymentMethods.map(({ value, icon: Icon }) => <button key={value} className={paymentMethod === value ? 'selected' : ''} onClick={() => setPaymentMethod(value)}><Icon size={15} />{value}{paymentMethod === value && <Check size={13} className="payment-selected-check" />}</button>)}</div>
          <div className="pos-payment-type"><button className={fullPayment ? 'selected' : ''} onClick={() => setFullPayment(true)}>Full payment</button><button className={!fullPayment ? 'selected' : ''} onClick={() => setFullPayment(false)}>Partial payment</button></div>
          {!fullPayment && <label className="pos-amount-paid">Amount received<input type="number" min="0" max={total} step="0.01" value={amountTendered} onChange={(event) => setAmountTendered(Number(event.currentTarget.value))} placeholder="0.00" /></label>}
          {!fullPayment && <div className="pos-balance-line"><span>Outstanding balance</span><strong>{formatCurrency(outstanding)}</strong></div>}
          {error && <p className="pos-error" role="alert">{error}</p>}
          <button className="button button-primary pos-complete-button" disabled={!cart.length} onClick={reviewCheckout}>Complete sale <ArrowRight size={16} /></button>
          <button className="pos-cancel-checkout" onClick={() => cart.length ? setConfirmCancel(true) : onCancel()}>Cancel sale</button>
        </div>
      </aside>
    </div>
    {confirmCheckout && <div className="pos-confirmation-backdrop"><section className="pos-confirmation" role="dialog" aria-modal="true" aria-labelledby="pos-confirm-title">
      <span className="pos-confirm-icon"><Check size={19} /></span><h2 id="pos-confirm-title">Confirm this sale?</h2><p>Record this sale and deduct the selected items from inventory.</p>
      <div className="pos-confirm-summary"><span>{cart.reduce((sum, item) => sum + item.quantity, 0)} items · {customer === otherCustomer ? customCustomer : customer === walkInCustomer ? 'Walk-in customer' : customers.find((item) => item.id === customer)?.name ?? 'Customer'}</span><strong>{formatCurrency(total)}</strong><small>{paid === 0 ? 'Unpaid' : paid < total ? `${formatCurrency(paid)} paid · ${formatCurrency(outstanding)} outstanding` : `${paymentMethod} · Full payment`}</small></div>
      <div className="modal-actions"><button className="button button-secondary" onClick={() => setConfirmCheckout(false)}>Review sale</button><button className="button button-primary" onClick={completeCheckout}>Confirm sale</button></div>
    </section></div>}
    {confirmCancel && <div className="pos-confirmation-backdrop"><section className="pos-confirmation" role="dialog" aria-modal="true" aria-labelledby="pos-cancel-title">
      <span className="pos-confirm-icon cancel"><Trash2 size={18} /></span><h2 id="pos-cancel-title">Discard this sale?</h2><p>Your cart will be cleared. No stock has been deducted.</p>
      <div className="modal-actions"><button className="button button-secondary" onClick={() => setConfirmCancel(false)}>Keep editing</button><button className="button button-danger" onClick={onCancel}>Discard sale</button></div>
    </section></div>}
    {addingCustomer && <CustomerFormModal customer={null} onClose={() => setAddingCustomer(false)} onSave={saveCustomer} />}
  </section>
}

function roundMoney(value: number) {
  return Math.round((value + Number.EPSILON) * 100) / 100
}
