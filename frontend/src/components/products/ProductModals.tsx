import { useState, type FormEvent, type ReactNode } from 'react'
import { Archive, CalendarDays, Package, Plus, RotateCcw, X } from 'lucide-react'
import type { Product, ProductFormValues, ProductUnit, StockAdjustment } from '../../types/products'
import type { Supplier } from '../../features/suppliers/types/supplier'

interface ProductModalProps {
  product: Product | null
  categories: string[]
  suppliers: Supplier[]
  existingProducts: Product[]
  onClose: () => void
  onSave: (values: ProductFormValues) => void
}

const units: ProductUnit[] = ['piece', 'pack', 'box', 'bottle', 'pair', 'kg', 'litre']

export function ProductModal({ product, categories, suppliers, existingProducts, onClose, onSave }: ProductModalProps) {
  const [error, setError] = useState('')

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const formData = new FormData(event.currentTarget)
    const name = String(formData.get('name') ?? '').trim()
    const sku = String(formData.get('sku') ?? '').trim()
    const costPrice = Number(formData.get('costPrice'))
    const sellingPrice = Number(formData.get('sellingPrice'))
    const availableStock = product ? product.availableStock : Number(formData.get('availableStock'))
    const lowStockThreshold = Number(formData.get('lowStockThreshold'))
    const category = String(formData.get('category') ?? '')
    const unit = String(formData.get('unit') ?? '') as ProductUnit

    if (!name || !sku || !category || !units.includes(unit)) {
      setError('Complete all required product details.')
      return
    }
    if (existingProducts.some((existing) => existing.id !== product?.id && existing.sku.trim().toLocaleLowerCase() === sku.toLocaleLowerCase())) {
      setError('This SKU is already in use. Enter a unique SKU.')
      return
    }
    if (!Number.isFinite(costPrice) || costPrice < 0 || !Number.isFinite(sellingPrice) || sellingPrice <= 0) {
      setError('Enter a valid cost price and a selling price greater than zero.')
      return
    }
    if (!Number.isInteger(availableStock) || availableStock < 0 || !Number.isInteger(lowStockThreshold) || lowStockThreshold < 0) {
      setError('Stock and low-stock threshold must be whole numbers of zero or more.')
      return
    }

    onSave({
      name, sku,       category,
      supplierId: String(formData.get('supplierId') ?? '') || undefined,
      costPrice, sellingPrice, availableStock, lowStockThreshold, unit,
      description: String(formData.get('description') ?? '').trim(),
    })
  }

  return <ModalFrame onClose={onClose} labelledBy="product-modal-title">
    <div className="modal-heading"><span className="modal-icon"><Package size={19} /></span><button className="icon-button" aria-label="Close dialog" onClick={onClose}><X size={19} /></button></div>
    <h2 id="product-modal-title">{product ? 'Edit product' : 'Add a product'}</h2>
    <p className="modal-description">{product ? 'Update the details for this product.' : 'Add a product to your business inventory.'}</p>
    <form className="product-form" onSubmit={handleSubmit}>
      <label>Product name <span className="required-mark">*</span><input name="name" required maxLength={100} defaultValue={product?.name} placeholder="e.g. Handwoven basket" /></label>
      <label>SKU <span className="required-mark">*</span><input name="sku" required maxLength={40} defaultValue={product?.sku} placeholder="e.g. HOM-HWB-012" /></label>
      <label className="form-full">Description <span className="optional-label">Optional</span><textarea name="description" rows={2} maxLength={500} defaultValue={product?.description} placeholder="Add a short product description" /></label>
      <label>Category <span className="required-mark">*</span><input name="category" required list="product-categories" maxLength={60} defaultValue={product?.category} placeholder="Choose or create a category" /><datalist id="product-categories">{categories.map((category) => <option key={category} value={category} />)}</datalist></label>
      <label>Unit of measurement <span className="required-mark">*</span><select name="unit" required defaultValue={product?.unit ?? 'piece'}>{units.map((unit) => <option key={unit} value={unit}>{unit[0].toUpperCase() + unit.slice(1)}</option>)}</select></label>
      <label className="form-full">Preferred supplier <span className="optional-label">Optional</span><select name="supplierId" defaultValue={product?.supplierId ?? ''}><option value="">No preferred supplier</option>{suppliers.filter((supplier) => supplier.status === 'Active' || supplier.id === product?.supplierId).map((supplier) => <option key={supplier.id} value={supplier.id}>{supplier.name}{supplier.status === 'Archived' ? ' · Archived' : ''}</option>)}</select></label>
      <label>Cost price (GH₵) <span className="required-mark">*</span><input name="costPrice" type="number" min="0" step="0.01" required defaultValue={product?.costPrice} placeholder="0.00" /></label>
      <label>Selling price (GH₵) <span className="required-mark">*</span><input name="sellingPrice" type="number" min="0.01" step="0.01" required defaultValue={product?.sellingPrice} placeholder="0.00" /></label>
      {product ? <div className="current-stock-field"><span>Available stock</span><strong>{product.availableStock} {product.unit}{product.availableStock === 1 ? '' : 's'}</strong><small>Use “Adjust stock” to record stock changes.</small></div> : <label>Initial stock quantity <span className="required-mark">*</span><input name="availableStock" type="number" min="0" step="1" required defaultValue={0} /></label>}
      <label>Low-stock threshold <span className="required-mark">*</span><input name="lowStockThreshold" type="number" min="0" step="1" required defaultValue={product?.lowStockThreshold ?? 5} /></label>
      {error && <p className="form-error form-full" role="alert">{error}</p>}
      <div className="modal-actions form-full"><button type="button" className="button button-secondary" onClick={onClose}>Cancel</button><button type="submit" className="button button-primary">{product ? 'Save changes' : 'Add product'}</button></div>
    </form>
  </ModalFrame>
}

interface StockAdjustmentModalProps {
  product: Product
  onClose: () => void
  onSave: (adjustment: StockAdjustment) => void
}

export function StockAdjustmentModal({ product, onClose, onSave }: StockAdjustmentModalProps) {
  const [error, setError] = useState('')

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const formData = new FormData(event.currentTarget)
    const type = String(formData.get('type'))
    const quantity = Number(formData.get('quantity'))
    const reason = String(formData.get('reason') ?? '').trim()
    const date = String(formData.get('date') ?? '')
    if ((type !== 'add' && type !== 'reduce') || !Number.isInteger(quantity) || quantity <= 0 || !reason || !date) {
      setError('Enter a whole-number quantity, reason and date.')
      return
    }
    if (type === 'reduce' && quantity > product.availableStock) {
      setError(`You can reduce at most ${product.availableStock} ${product.unit}${product.availableStock === 1 ? '' : 's'}.`)
      return
    }
    onSave({ type, quantity, reason, date })
  }

  return <ModalFrame onClose={onClose} labelledBy="stock-modal-title">
    <div className="modal-heading"><span className="modal-icon"><RotateCcw size={19} /></span><button className="icon-button" aria-label="Close dialog" onClick={onClose}><X size={19} /></button></div>
    <h2 id="stock-modal-title">Adjust stock</h2>
    <p className="modal-description">{product.name} · Current stock: {product.availableStock} {formatUnitName(product.unit, product.availableStock)}</p>
    <form className="product-form stock-adjustment-form" onSubmit={handleSubmit}>
      <label className="form-full">Adjustment type <span className="required-mark">*</span><select name="type" defaultValue="add"><option value="add">Add stock</option><option value="reduce">Reduce stock</option></select></label>
      <label>Quantity <span className="required-mark">*</span><input name="quantity" type="number" min="1" step="1" required placeholder="e.g. 10" /></label>
      <label>Date <span className="required-mark">*</span><span className="date-input-wrap"><CalendarDays size={15} /><input name="date" type="date" required defaultValue={new Date().toISOString().slice(0, 10)} /></span></label>
      <label className="form-full">Reason <span className="required-mark">*</span><input name="reason" required maxLength={160} placeholder="e.g. New supplier delivery" /></label>
      {error && <p className="form-error form-full" role="alert">{error}</p>}
      <div className="modal-actions form-full"><button type="button" className="button button-secondary" onClick={onClose}>Cancel</button><button type="submit" className="button button-primary"><Plus size={15} />Apply adjustment</button></div>
    </form>
    <p className="mock-data-note">Demo mode · Stock changes are kept in page state.</p>
  </ModalFrame>
}

interface ConfirmArchiveDialogProps {
  product: Product
  onClose: () => void
  onConfirm: () => void
}

export function ConfirmArchiveDialog({ product, onClose, onConfirm }: ConfirmArchiveDialogProps) {
  return <ModalFrame onClose={onClose} labelledBy="archive-dialog-title">
    <div className="modal-heading"><span className="modal-icon archive-modal-icon"><Archive size={19} /></span><button className="icon-button" aria-label="Close dialog" onClick={onClose}><X size={19} /></button></div>
    <h2 id="archive-dialog-title">Archive this product?</h2>
    <p className="modal-description">“{product.name}” will be hidden from your active products. You can still find it in Archived products.</p>
    <div className="modal-actions"><button className="button button-secondary" onClick={onClose}>Keep product</button><button className="button button-danger" onClick={onConfirm}>Archive product</button></div>
  </ModalFrame>
}

function ModalFrame({ children, onClose, labelledBy }: { children: ReactNode; onClose: () => void; labelledBy: string }) {
  return <div className="modal-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose() }}>
    <div className="action-modal product-modal" role="dialog" aria-modal="true" aria-labelledby={labelledBy} onKeyDown={(event) => { if (event.key === 'Escape') onClose() }}>{children}</div>
  </div>
}

function formatUnitName(unit: ProductUnit, quantity: number) {
  if (unit === 'kg') return unit
  return quantity === 1 ? unit : `${unit}s`
}
