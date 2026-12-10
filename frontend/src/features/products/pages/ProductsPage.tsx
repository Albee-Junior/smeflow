import { useMemo, useState } from 'react'
import { Archive, ArchiveRestore, Package, Pencil, Plus, Search, SlidersHorizontal, X } from 'lucide-react'
import type { LucideIcon } from 'lucide-react'
import { productCategories } from '../../../data/products'
import { ConfirmArchiveDialog, ProductModal } from '../../../components/products/ProductModals'
import { formatCurrency } from '../../../utils/formatCurrency'
import type { Product, ProductFormValues } from '../../../types/products'
import type { Supplier } from '../../suppliers/types/supplier'

interface ProductsPageProps {
  products: Product[]
  onProductsChange: (products: Product[] | ((current: Product[]) => Product[])) => void
  suppliers: Supplier[]
  onNotice: (message: string) => void
}

export function ProductsPage({ products, onProductsChange, suppliers, onNotice }: ProductsPageProps) {
  const [search, setSearch] = useState('')
  const [category, setCategory] = useState('All categories')
  const [showArchived, setShowArchived] = useState(false)
  const [productToEdit, setProductToEdit] = useState<Product | null>(null)
  const [productToArchive, setProductToArchive] = useState<Product | null>(null)
  const [addingProduct, setAddingProduct] = useState(false)

  const activeProducts = products.filter((product) => !product.archived)
  const currentProductCount = showArchived ? products.length - activeProducts.length : activeProducts.length
  const categories = useMemo(() => [...new Set([...productCategories, ...products.map((product) => product.category)])].sort(), [products])
  const summary = { products: products.length, active: activeProducts.length, archived: products.length - activeProducts.length, categories: categories.length }

  const visibleProducts = products.filter((product) => {
    if (product.archived !== showArchived) return false
    const query = search.trim().toLocaleLowerCase()
    if (query && !product.name.toLocaleLowerCase().includes(query) && !product.sku.toLocaleLowerCase().includes(query)) return false
    if (!showArchived && category !== 'All categories' && product.category !== category) return false
    return true
  })
  const supplierName = (supplierId?: string) => suppliers.find((supplier) => supplier.id === supplierId)?.name ?? '—'

  function saveProduct(values: ProductFormValues) {
    const duplicate = products.some((product) => product.id !== productToEdit?.id && product.sku.trim().toLocaleLowerCase() === values.sku.trim().toLocaleLowerCase())
    if (duplicate) {
      onNotice(`SKU “${values.sku}” is already in use. Choose a unique SKU.`)
      return
    }

    if (productToEdit) {
      const details = { ...values, supplierId: values.supplierId || undefined }
      onProductsChange((current) => current.map((product) => product.id === productToEdit.id ? { ...product, ...details } : product))
      onNotice(`${values.name} updated successfully.`)
    } else {
      const newProduct: Product = { ...values, supplierId: values.supplierId || undefined, id: crypto.randomUUID(), archived: false }
      onProductsChange((current) => [newProduct, ...current])
      onNotice(`${values.name} added to your inventory.`)
    }
    setAddingProduct(false)
    setProductToEdit(null)
  }

  function archiveProduct() {
    if (!productToArchive) return
    onProductsChange((current) => current.map((product) => product.id === productToArchive.id ? { ...product, archived: true } : product))
    onNotice(`${productToArchive.name} moved to archived products.`)
    setProductToArchive(null)
  }

  function restoreProduct(product: Product) {
    onProductsChange((current) => current.map((item) => item.id === product.id ? { ...item, archived: false } : item))
    onNotice(`${product.name} restored to your products.`)
  }

  return <section className="products-page">
    <div className="page-heading products-heading">
      <div><p className="eyebrow">BUSINESS MANAGEMENT</p><h1>Products</h1><p className="page-subtitle">Manage your catalog, pricing, categories and preferred suppliers.</p></div>
      <button className="button button-primary" onClick={() => setAddingProduct(true)}><Plus size={17} /> Add product</button>
    </div>

    <div className="product-summary-grid" aria-label="Inventory summary">
      <SummaryCard label="Total products" value={summary.products.toLocaleString('en-GH')} icon={Package} tone="blue" />
      <SummaryCard label="Active products" value={summary.active.toLocaleString('en-GH')} icon={Package} tone="green" />
      <SummaryCard label="Archived products" value={summary.archived.toLocaleString('en-GH')} icon={Archive} tone="amber" />
      <SummaryCard label="Product categories" value={summary.categories.toLocaleString('en-GH')} icon={SlidersHorizontal} tone="violet" />
    </div>

    <section className="panel product-list-panel">
      <div className="products-panel-heading">
        <div><h2>{showArchived ? 'Archived products' : 'Product catalogue'} <span className="product-count">{currentProductCount}</span></h2><p>{showArchived ? 'Products you have archived.' : 'Manage product information, categories, pricing and suppliers.'}</p></div>
        <button className={`archive-view-button${showArchived ? ' selected' : ''}`} onClick={() => { setShowArchived((current) => !current); setSearch('') }}>{showArchived ? <ArchiveRestore size={15} /> : <Archive size={15} />}{showArchived ? 'View active products' : 'Archived'}{!showArchived && <span>{products.filter((product) => product.archived).length}</span>}</button>
      </div>

      <div className="product-toolbar">
        <label className="product-search"><Search size={16} /><input value={search} onChange={(event) => setSearch(event.currentTarget.value)} placeholder="Search products or SKU..." aria-label="Search products by name or SKU" />{search && <button aria-label="Clear product search" onClick={() => setSearch('')}><X size={14} /></button>}</label>
        <div className="product-filters">
          {!showArchived && <label className="filter-select"><SlidersHorizontal size={14} /><select aria-label="Filter by category" value={category} onChange={(event) => setCategory(event.currentTarget.value)}><option>All categories</option>{categories.map((item) => <option key={item}>{item}</option>)}</select></label>}
        </div>
      </div>

      <div className="product-table-scroll"><table className="product-table">
        <thead><tr><th>Product</th><th>SKU</th><th>Category</th><th>Selling price</th><th>Cost price</th><th>Preferred supplier</th><th>Status</th><th><span className="sr-only">Actions</span></th></tr></thead>
        <tbody>
          {visibleProducts.map((product) => <ProductRow key={product.id} product={product} preferredSupplier={supplierName(product.supplierId)}
            onEdit={() => { setProductToEdit(product); setAddingProduct(false) }}
            onArchive={() => setProductToArchive(product)}
            onRestore={() => restoreProduct(product)}
          />)}
        </tbody>
      </table>
      </div>
      {visibleProducts.length === 0 && <div className="products-empty-state">
        <span className="empty-icon">{showArchived ? <Archive size={20} /> : <Search size={20} />}</span>
        <strong>{showArchived ? 'No archived products' : search || category !== 'All categories' ? 'No products match your filters' : 'No products yet'}</strong>
        <p>{showArchived ? 'Archived products will appear here.' : search || category !== 'All categories' ? 'Try another search or clear one of the selected filters.' : 'Add your first product to start managing your catalog.'}</p>
        {!showArchived && !search && category === 'All categories' && <button className="button button-primary" onClick={() => setAddingProduct(true)}><Plus size={16} /> Add product</button>}
      </div>}
      {visibleProducts.length > 0 && <div className="product-table-footer">Showing <strong>{visibleProducts.length}</strong> of <strong>{showArchived ? products.filter((product) => product.archived).length : summary.products}</strong> {showArchived ? 'archived products' : 'products'}</div>}
    </section>

    {(addingProduct || productToEdit) && <ProductModal product={productToEdit} categories={categories} suppliers={suppliers} existingProducts={products} onClose={() => { setAddingProduct(false); setProductToEdit(null) }} onSave={saveProduct} />}
    {productToArchive && <ConfirmArchiveDialog product={productToArchive} onClose={() => setProductToArchive(null)} onConfirm={archiveProduct} />}
  </section>
}

function SummaryCard({ label, value, icon: Icon, tone }: { label: string; value: string; icon: LucideIcon; tone: string }) {
  return <article className="metric-card product-summary-card">
    <span className={`metric-icon ${tone}`}><Icon size={18} /></span>
    <p className="metric-label">{label}</p>
    <div className="metric-value">{value}</div>
  </article>
}

function ProductRow({ product, preferredSupplier, onEdit, onArchive, onRestore }: { product: Product; preferredSupplier: string; onEdit: () => void; onArchive: () => void; onRestore: () => void }) {
  return <tr>
    <td><div className="product-name-cell"><span className="product-avatar"><Package size={16} /></span><span className="product-name-copy"><strong>{product.name}</strong><small>{product.description || '—'}</small></span></div></td>
    <td className="product-sku">{product.sku}</td>
    <td><span className="category-chip">{product.category}</span></td>
    <td className="product-price">{formatCurrency(product.sellingPrice)}</td>
    <td className="product-cost">{formatCurrency(product.costPrice)}</td>
    <td className="product-supplier-cell">{preferredSupplier}</td>
    <td><span className={`product-status ${product.archived ? 'archived' : 'in-stock'}`}><span className="inventory-status-dot" />{product.archived ? 'Archived' : 'Active'}</span></td>
    <td><div className="product-row-actions">
      {product.archived ? <button className="row-action restore-action" onClick={onRestore} aria-label={`Restore ${product.name}`} title="Restore product"><ArchiveRestore size={15} /></button> : <>
        <button className="row-action" onClick={onEdit} aria-label={`Edit ${product.name}`} title="Edit product"><Pencil size={15} /></button>
        <button className="row-action archive-action" onClick={onArchive} aria-label={`Archive ${product.name}`} title="Archive product"><Archive size={15} /></button>
      </>}
    </div></td>
  </tr>
}
