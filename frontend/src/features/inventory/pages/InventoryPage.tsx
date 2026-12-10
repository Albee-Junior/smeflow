import { useState } from 'react'
import { Link } from 'react-router-dom'
import { ArrowDownToLine, ArrowUpFromLine, Boxes, CircleDollarSign, Package, Search, SlidersHorizontal, TriangleAlert } from 'lucide-react'
import { StockAdjustmentModal } from '../../../components/products/ProductModals'
import { formatCurrency } from '../../../utils/formatCurrency'
import type { Product, StockAdjustment, StockStatus } from '../../../types/products'
import type { StockMovement } from '../../../types/sales'
import type { Supplier } from '../../suppliers/types/supplier'

interface InventoryPageProps {
  products: Product[]
  onProductsChange: (products: Product[] | ((current: Product[]) => Product[])) => void
  stockMovements: StockMovement[]
  onStockMovementsChange: (movements: StockMovement[] | ((current: StockMovement[]) => StockMovement[])) => void
  suppliers: Supplier[]
  onNotice: (message: string) => void
}

type MovementFilter = 'All movements' | 'Sales' | 'Refunds' | 'Manual adjustments'

export function InventoryPage({ products, onProductsChange, stockMovements, onStockMovementsChange, suppliers, onNotice }: InventoryPageProps) {
  const [query, setQuery] = useState('')
  const [stockFilter, setStockFilter] = useState<'All stock' | StockStatus>('All stock')
  const [movementFilter, setMovementFilter] = useState<MovementFilter>('All movements')
  const [adjustingProduct, setAdjustingProduct] = useState<Product | null>(null)
  const [activeSection, setActiveSection] = useState<'Stock levels' | 'Movement history'>('Stock levels')
  const activeProducts = products.filter((product) => !product.archived)
  const lowStock = activeProducts.filter((product) => product.availableStock <= product.lowStockThreshold)
  const totalUnits = activeProducts.reduce((total, product) => total + product.availableStock, 0)
  const valuation = activeProducts.reduce((total, product) => total + product.costPrice * product.availableStock, 0)

  const visibleProducts = activeProducts.filter((product) => {
    const search = query.trim().toLocaleLowerCase()
    if (search && !`${product.name} ${product.sku} ${product.category}`.toLocaleLowerCase().includes(search)) return false
    return stockFilter === 'All stock' || getStatus(product) === stockFilter
  })

  const visibleMovements = stockMovements.filter((movement) => {
    const search = query.trim().toLocaleLowerCase()
    if (search && !`${movement.productName} ${movement.sku} ${movement.reason}`.toLocaleLowerCase().includes(search)) return false
    if (movementFilter === 'Sales') return movement.source === 'sale'
    if (movementFilter === 'Refunds') return movement.source === 'refund'
    if (movementFilter === 'Manual adjustments') return movement.source === 'manual'
    return true
  })

  function saveAdjustment(adjustment: StockAdjustment) {
    if (!adjustingProduct) return
    const latestProduct = products.find((product) => product.id === adjustingProduct.id)
    if (!latestProduct) {
      onNotice('This product is no longer available in inventory.')
      setAdjustingProduct(null)
      return
    }
    const nextStock = latestProduct.availableStock + (adjustment.type === 'add' ? adjustment.quantity : -adjustment.quantity)
    if (!Number.isInteger(adjustment.quantity) || adjustment.quantity <= 0 || nextStock < 0) {
      onNotice('Enter a valid whole-number quantity. Stock cannot be reduced below zero.')
      return
    }
    onProductsChange((current) => current.map((product) => product.id === latestProduct.id ? { ...product, availableStock: nextStock } : product))
    onStockMovementsChange((current) => [{
      ...adjustment,
      id: crypto.randomUUID(),
      productId: latestProduct.id,
      productName: latestProduct.name,
      sku: latestProduct.sku,
      source: 'manual',
    }, ...current])
    onNotice(`${adjustment.type === 'add' ? 'Added' : 'Reduced'} ${adjustment.quantity} ${latestProduct.unit}${adjustment.quantity === 1 ? '' : 's'} for ${latestProduct.name}.`)
    setAdjustingProduct(null)
  }

  return <section className="relationships-page inventory-page">
    <div className="page-heading relationship-heading">
      <div><p className="eyebrow">STOCK MANAGEMENT</p><h1>Inventory</h1><p className="page-subtitle">Monitor current stock, record movements and track inventory value.</p></div>
      <Link to="/products" className="button button-secondary"><Package size={15} /> Manage products</Link>
    </div>
    <div className="relationship-summary-grid">
      <InventoryMetric label="Total stock units" value={totalUnits.toLocaleString('en-GH')} detail="Across active products" icon={Boxes} tone="blue" />
      <InventoryMetric label="Low stock products" value={String(lowStock.length)} detail="At or below reorder threshold" icon={TriangleAlert} tone="amber" />
      <InventoryMetric label="Out of stock" value={String(activeProducts.filter((product) => product.availableStock === 0).length)} detail="Products needing replenishment" icon={Package} tone="violet" />
      <InventoryMetric label="Inventory valuation" value={formatCurrency(valuation)} detail="Cost price × available units" icon={CircleDollarSign} tone="green" />
    </div>
    {lowStock.length > 0 && <div className="inventory-warning"><TriangleAlert size={16} /><span><strong>{lowStock.length} products need attention.</strong> Review low stock and out-of-stock items below.</span></div>}
    <section className="panel relationship-directory inventory-directory">
      <div className="inventory-section-tabs"><button className={activeSection === 'Stock levels' ? 'active' : ''} onClick={() => setActiveSection('Stock levels')}>Stock levels <span>{activeProducts.length}</span></button><button className={activeSection === 'Movement history' ? 'active' : ''} onClick={() => setActiveSection('Movement history')}>Movement history <span>{stockMovements.length}</span></button></div>
      <div className="relationship-toolbar">
        <label className="product-search"><Search size={16} /><input value={query} onChange={(event) => setQuery(event.currentTarget.value)} placeholder="Search products or SKU..." aria-label="Search inventory" />{query && <button aria-label="Clear inventory search" onClick={() => setQuery('')}>×</button>}</label>
        {activeSection === 'Stock levels' ? <div className="product-filters"><label className="filter-select"><SlidersHorizontal size={14} /><select aria-label="Filter inventory stock status" value={stockFilter} onChange={(event) => setStockFilter(event.currentTarget.value as typeof stockFilter)}><option>All stock</option><option>In stock</option><option>Low stock</option><option>Out of stock</option></select></label></div> : <div className="product-filters"><label className="filter-select"><select aria-label="Filter movement type" value={movementFilter} onChange={(event) => setMovementFilter(event.currentTarget.value as MovementFilter)}><option>All movements</option><option>Sales</option><option>Refunds</option><option>Manual adjustments</option></select></label></div>}
      </div>
      {activeSection === 'Stock levels' ? <div className="relationship-table-scroll"><table className="relationship-table inventory-table"><thead><tr><th>Product</th><th>SKU</th><th>Category</th><th>Current stock</th><th>Low-stock threshold</th><th>Stock status</th><th>Preferred supplier</th><th>Inventory value</th><th>Action</th></tr></thead><tbody>{visibleProducts.map((product) => <tr key={product.id}>
        <td><Link to="/products" className="inventory-product-name">{product.name}</Link></td><td>{product.sku}</td><td><span className="category-chip">{product.category}</span></td><td className="relationship-financial">{product.availableStock} {product.unit}{product.availableStock === 1 ? '' : 's'}</td><td>{product.lowStockThreshold} {product.unit}{product.lowStockThreshold === 1 ? '' : 's'}</td><td><InventoryStatus status={getStatus(product)} /></td><td>{suppliers.find((supplier) => supplier.id === product.supplierId) ? <Link className="inventory-supplier-link" to={`/suppliers/${product.supplierId}`}>{suppliers.find((supplier) => supplier.id === product.supplierId)?.name}</Link> : '—'}</td><td className="relationship-financial">{formatCurrency(product.costPrice * product.availableStock)}</td><td><button className="button button-secondary inventory-adjust-button" onClick={() => setAdjustingProduct(product)}>{product.availableStock === 0 ? <ArrowDownToLine size={13} /> : <SlidersHorizontal size={13} />}{product.availableStock === 0 ? 'Restock' : 'Adjust'}</button></td>
      </tr>)}</tbody></table>{!visibleProducts.length && <InventoryEmpty search={query} />}</div> : <div className="inventory-movement-list">{visibleMovements.map((movement) => <div className="inventory-movement-row" key={movement.id}>
        <span className={`inventory-movement-icon ${movement.type}`}>{movement.type === 'add' ? <ArrowDownToLine size={15} /> : <ArrowUpFromLine size={15} />}</span>
        <div className="inventory-movement-product"><strong>{movement.productName}</strong><small>{movement.sku} · {movement.reason}</small></div>
        <span className={`inventory-movement-delta ${movement.type}`}>{movement.type === 'add' ? '+' : '−'}{movement.quantity}</span>
        <span className={`inventory-source ${movement.source}`}>{movement.source === 'sale' ? 'Sale' : movement.source === 'refund' ? 'Refund' : 'Manual'}</span>
        <time>{formatDate(movement.date)}</time>
      </div>)}{!visibleMovements.length && <InventoryEmpty search={query} history />}</div>}
      {activeSection === 'Stock levels' && <div className="product-table-footer">Showing <strong>{visibleProducts.length}</strong> of <strong>{activeProducts.length}</strong> products · Inventory is valued at cost price</div>}
      {activeSection === 'Movement history' && visibleMovements.length > 0 && <div className="product-table-footer">Showing <strong>{visibleMovements.length}</strong> stock movements</div>}
    </section>
    <div className="inventory-locations-note"><Boxes size={14} /><span>Stock locations can be configured later. Current quantities are tracked at your primary business location.</span></div>
    {adjustingProduct && <StockAdjustmentModal product={adjustingProduct} onClose={() => setAdjustingProduct(null)} onSave={saveAdjustment} />}
  </section>
}

function InventoryMetric({ label, value, detail, icon: Icon, tone }: { label: string; value: string; detail: string; icon: typeof Boxes; tone: string }) {
  return <article className="metric-card relationship-metric-card"><span className={`metric-icon ${tone}`}><Icon size={17} /></span><p className="metric-label">{label}</p><div className="metric-value">{value}</div><small>{detail}</small></article>
}

function InventoryStatus({ status }: { status: StockStatus }) {
  return <span className={`product-status ${status.toLocaleLowerCase().replaceAll(' ', '-')}`}><span className="inventory-status-dot" />{status}</span>
}

function InventoryEmpty({ search, history = false }: { search: string; history?: boolean }) {
  return <div className="relationship-empty compact"><span className="empty-icon"><Search size={19} /></span><strong>{search ? 'No inventory records match your search' : history ? 'No stock movements yet' : 'No products in this stock filter'}</strong><p>{search ? 'Try another product name, SKU or category.' : history ? 'Sales, refunds and manual stock adjustments will appear here.' : 'Try a different stock status filter.'}</p></div>
}

function getStatus(product: Product): StockStatus {
  if (product.availableStock === 0) return 'Out of stock'
  if (product.availableStock <= product.lowStockThreshold) return 'Low stock'
  return 'In stock'
}

function formatDate(value: string) {
  const date = new Date(value.includes('T') ? value : `${value}T12:00:00`)
  return Number.isNaN(date.getTime()) ? '—' : new Intl.DateTimeFormat('en-GH', { day: 'numeric', month: 'short', year: 'numeric' }).format(date)
}
