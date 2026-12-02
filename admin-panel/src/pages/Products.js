import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  createProduct,
  deleteProduct,
  deleteProducts,
  getAllProducts,
  setProductsPurchasable,
  updateProduct
} from '../services/productService.js';
import { getAllCategories } from '../services/categoryService.js';
import CurrencyInput from '../components/CurrencyInput.js';
import LoadingSpinner from '../components/LoadingSpinner.js';
import ProductDescriptionEditor from '../components/ProductDescriptionEditor.js';
import {
  getProductDescriptionText,
  sanitizeProductDescription
} from '../utils/productDescription.js';
import {
  downloadProductImportTemplate,
  exportProductsToExcel,
  parseProductImportFile
} from '../utils/productSpreadsheet.js';
import readImageFile from '../utils/readImageFile.js';
import '../css/Products.css';

const MAX_PRODUCT_IMAGES = 5;

const createProductSeoSlug = (value) => String(value || '')
  .normalize('NFD')
  .replace(/[\u0300-\u036f]/g, '')
  .replace(/đ/gi, 'd')
  .toLocaleLowerCase()
  .replace(/[^a-z0-9]+/g, '-')
  .replace(/^-+|-+$/g, '')
  .slice(0, 90);

const truncateSeoText = (value, maxLength) => {
  const text = String(value || '').replace(/\s+/g, ' ').trim();
  if (text.length <= maxLength) return text;
  const shortened = text.slice(0, maxLength - 1);
  const lastSpace = shortened.lastIndexOf(' ');
  return `${(lastSpace > maxLength * 0.7 ? shortened.slice(0, lastSpace) : shortened).trim()}…`;
};

const getSeoMetaDescription = (description) => (
  truncateSeoText(getProductDescriptionText(description), 160)
);

const getProductImages = (product) => {
  if (Array.isArray(product.imageUrls) && product.imageUrls.length > 0) {
    return product.imageUrls.slice(0, MAX_PRODUCT_IMAGES);
  }
  return product.imageUrl ? [product.imageUrl] : [];
};

const emptyForm = {
  name: '',
  description: '',
  sku: '',
  price: '',
  stock: '',
  categoryId: '',
  imageUrls: [],
  slug: '',
  metaTitle: '',
  metaDescription: '',
  imageAlt: '',
  isActive: true,
  isPurchasable: true
};

const Products = () => {
  const [products, setProducts] = useState([]);
  const [categories, setCategories] = useState([]);
  const [loading, setLoading] = useState(true);
  const [showModal, setShowModal] = useState(false);
  const [editingProduct, setEditingProduct] = useState(null);
  const [formData, setFormData] = useState(emptyForm);
  const [searchTerm, setSearchTerm] = useState('');
  const [currentPage, setCurrentPage] = useState(1);
  const [productsPerPage, setProductsPerPage] = useState(10);
  const [selectedProductIds, setSelectedProductIds] = useState([]);
  const [bulkActionError, setBulkActionError] = useState('');
  const [deletingSelected, setDeletingSelected] = useState(false);
  const [updatingSelected, setUpdatingSelected] = useState(false);
  const [uploadingImages, setUploadingImages] = useState(false);
  const [spreadsheetBusy, setSpreadsheetBusy] = useState(false);
  const [openProductActionMenu, setOpenProductActionMenu] = useState(null);
  const importFileRef = useRef(null);
  const productActionMenuRef = useRef(null);
  const productActionButtonRefs = useRef(new Map());
  const openProductActionMenuId = openProductActionMenu?.productId;

  useEffect(() => {
    fetchProducts();
    fetchCategories();
  }, []);

  useEffect(() => {
    if (!openProductActionMenuId) return undefined;

    const closeOnOutsideClick = (event) => {
      const trigger = productActionButtonRefs.current.get(openProductActionMenuId);
      if (productActionMenuRef.current?.contains(event.target) || trigger?.contains(event.target)) return;
      setOpenProductActionMenu(null);
    };
    const closeOnEscape = (event) => {
      if (event.key !== 'Escape') return;
      productActionButtonRefs.current.get(openProductActionMenuId)?.focus();
      setOpenProductActionMenu(null);
    };
    const repositionMenu = () => {
      const trigger = productActionButtonRefs.current.get(openProductActionMenuId);
      if (!trigger?.isConnected) {
        setOpenProductActionMenu(null);
        return;
      }
      setOpenProductActionMenu((current) => (
        current?.productId === openProductActionMenuId
          ? { ...current, ...getProductActionMenuPosition(trigger) }
          : current
      ));
    };

    document.addEventListener('mousedown', closeOnOutsideClick);
    window.addEventListener('keydown', closeOnEscape);
    window.addEventListener('resize', repositionMenu);
    window.addEventListener('scroll', repositionMenu, true);
    return () => {
      document.removeEventListener('mousedown', closeOnOutsideClick);
      window.removeEventListener('keydown', closeOnEscape);
      window.removeEventListener('resize', repositionMenu);
      window.removeEventListener('scroll', repositionMenu, true);
    };
  }, [openProductActionMenuId]);

  const fetchProducts = async () => {
    try {
      const loadedProducts = await getAllProducts();
      const availableIds = new Set(loadedProducts.map((product) => product.id));
      setProducts(loadedProducts);
      setSelectedProductIds((current) => current.filter((id) => availableIds.has(id)));
    } catch (error) {
      console.error('Lỗi khi tải sản phẩm:', error);
    } finally {
      setLoading(false);
    }
  };

  const fetchCategories = async () => {
    try {
      setCategories(await getAllCategories());
    } catch (error) {
      console.error('Lỗi khi tải danh mục sản phẩm:', error);
    }
  };

  const handleAddProduct = () => {
    setEditingProduct(null);
    setFormData({ ...emptyForm, imageUrls: [] });
    setShowModal(true);
  };

  const handleNameChange = (name) => {
    setFormData((current) => ({
      ...current,
      name,
      slug: createProductSeoSlug(name),
      metaTitle: truncateSeoText(name ? `${name} | Hạt Việt Food` : '', 70),
      imageAlt: name ? `${name} - Hạt Việt Food` : ''
    }));
  };

  const handleDescriptionChange = (description) => {
    setFormData((current) => ({
      ...current,
      description,
      metaDescription: getSeoMetaDescription(description)
    }));
  };

  const handleEditProduct = (product) => {
    setEditingProduct(product);
    setFormData({
      name: product.name || '',
      description: product.description || '',
      sku: product.sku || '',
      price: product.price ?? '',
      stock: product.stock ?? '',
      categoryId: product.categoryId || '',
      imageUrls: getProductImages(product),
      slug: product.slug || createProductSeoSlug(product.name),
      metaTitle: product.metaTitle || truncateSeoText(product.name ? `${product.name} | Hạt Việt Food` : '', 70),
      metaDescription: product.metaDescription || getSeoMetaDescription(product.description),
      imageAlt: product.imageAlt || (product.name ? `${product.name} - Hạt Việt Food` : ''),
      isActive: product.isActive !== false,
      isPurchasable: product.isPurchasable !== false
    });
    setShowModal(true);
  };

  const handleDeleteProduct = async (productId) => {
    if (!window.confirm('Bạn có chắc chắn muốn xóa sản phẩm này?')) return;
    try {
      await deleteProduct(productId);
      setSelectedProductIds((current) => current.filter((id) => id !== productId));
      await fetchProducts();
    } catch (error) {
      console.error('Lỗi khi xóa sản phẩm:', error);
      alert('Xóa sản phẩm thất bại: ' + error.message);
    }
  };

  const handleDeleteSelectedProducts = async () => {
    const selectedIds = products
      .filter((product) => selectedProductIds.includes(product.id))
      .map((product) => product.id);
    if (selectedIds.length === 0) return;
    if (!window.confirm(`Bạn có chắc chắn muốn xóa ${selectedIds.length} sản phẩm đã chọn? Thao tác này không thể hoàn tác.`)) return;

    setDeletingSelected(true);
    setBulkActionError('');
    try {
      await deleteProducts(selectedIds);
      const deletedIds = new Set(selectedIds);
      setProducts((current) => current.filter((product) => !deletedIds.has(product.id)));
      setSelectedProductIds((current) => current.filter((id) => !deletedIds.has(id)));
    } catch (error) {
      console.error('Lỗi khi xóa các sản phẩm đã chọn:', error);
      setBulkActionError(`Xóa sản phẩm thất bại: ${error.message || 'Vui lòng thử lại.'}`);
    } finally {
      setDeletingSelected(false);
    }
  };

  const handleSetSelectedPurchasable = async (isPurchasable) => {
    const selectedIds = products
      .filter((product) => selectedProductIds.includes(product.id))
      .map((product) => product.id);
    if (selectedIds.length === 0) return;

    setUpdatingSelected(true);
    setBulkActionError('');
    try {
      await setProductsPurchasable(selectedIds, isPurchasable);
      const selectedIdSet = new Set(selectedIds);
      setProducts((current) => current.map((product) => (
        selectedIdSet.has(product.id) ? { ...product, isPurchasable } : product
      )));
    } catch (error) {
      console.error('Lỗi khi cập nhật trạng thái bán hàng loạt:', error);
      setBulkActionError(`Cập nhật trạng thái thất bại: ${error.message || 'Vui lòng thử lại.'}`);
    } finally {
      setUpdatingSelected(false);
    }
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    const images = formData.imageUrls.slice(0, MAX_PRODUCT_IMAGES);
    const generatedSlug = createProductSeoSlug(formData.name);
    const generatedMetaTitle = truncateSeoText(formData.name ? `${formData.name} | Hạt Việt Food` : '', 70);
    const generatedMetaDescription = getSeoMetaDescription(formData.description);
    const productData = {
      ...formData,
      description: sanitizeProductDescription(formData.description),
      slug: createProductSeoSlug(formData.slug) || generatedSlug,
      metaTitle: truncateSeoText(formData.metaTitle || generatedMetaTitle, 70),
      metaDescription: truncateSeoText(formData.metaDescription || generatedMetaDescription, 160),
      imageAlt: truncateSeoText(formData.imageAlt || (formData.name ? `${formData.name} - Hạt Việt Food` : ''), 125),
      imageUrls: images,
      imageUrl: images[0] || '',
      price: Number(formData.price),
      stock: Number(formData.stock)
    };

    try {
      if (editingProduct) {
        await updateProduct(editingProduct.id, productData);
      } else {
        await createProduct(productData);
      }
      setShowModal(false);
      await fetchProducts();
    } catch (error) {
      console.error('Lỗi khi lưu sản phẩm:', error);
      alert('Lưu sản phẩm thất bại: ' + error.message);
    }
  };

  const handleToggleActive = async (product) => {
    try {
      await updateProduct(product.id, { isActive: product.isActive === false });
      await fetchProducts();
    } catch (error) {
      console.error('Lỗi khi cập nhật trạng thái sản phẩm:', error);
      alert('Cập nhật trạng thái thất bại: ' + error.message);
    }
  };

  const handleTogglePurchasable = async (product) => {
    try {
      await updateProduct(product.id, { isPurchasable: product.isPurchasable === false });
      await fetchProducts();
    } catch (error) {
      console.error('Lỗi khi cập nhật trạng thái bán sản phẩm:', error);
      alert('Cập nhật trạng thái bán thất bại: ' + error.message);
    }
  };

  const toggleProductActionMenu = (event, productId) => {
    if (openProductActionMenu?.productId === productId) {
      setOpenProductActionMenu(null);
      return;
    }
    setOpenProductActionMenu({
      productId,
      ...getProductActionMenuPosition(event.currentTarget)
    });
  };

  const handleImageUpload = async (event) => {
    const files = Array.from(event.currentTarget.files || []);
    event.currentTarget.value = '';
    if (files.length === 0) return;

    const availableSlots = MAX_PRODUCT_IMAGES - formData.imageUrls.length;
    if (availableSlots <= 0) {
      alert(`Mỗi sản phẩm chỉ được tải tối đa ${MAX_PRODUCT_IMAGES} hình.`);
      return;
    }

    const imageFiles = files.filter((file) => file.type.startsWith('image/'));
    if (imageFiles.length !== files.length) {
      alert('Một số tệp không phải hình ảnh và đã được bỏ qua.');
    }
    if (imageFiles.length > availableSlots) {
      alert(`Chỉ có thể thêm ${availableSlots} hình nữa. Tối đa ${MAX_PRODUCT_IMAGES} hình cho mỗi sản phẩm.`);
    }

    setUploadingImages(true);
    try {
      const newImages = await Promise.all(imageFiles.slice(0, availableSlots).map(readImageFile));
      setFormData((current) => ({
        ...current,
        imageUrls: [...current.imageUrls, ...newImages].slice(0, MAX_PRODUCT_IMAGES)
      }));
    } catch (error) {
      console.error('Lỗi khi đọc hình ảnh sản phẩm:', error);
      alert('Không thể tải một hoặc nhiều hình ảnh. Vui lòng thử lại.');
    } finally {
      setUploadingImages(false);
    }
  };

  const handleRemoveImage = (indexToRemove) => {
    setFormData((current) => ({
      ...current,
      imageUrls: current.imageUrls.filter((_, index) => index !== indexToRemove)
    }));
  };

  const handleExportProducts = async () => {
    setSpreadsheetBusy(true);
    try {
      await exportProductsToExcel(products, categories);
    } catch (error) {
      console.error('Lỗi khi xuất file sản phẩm:', error);
      alert(`Xuất file Excel thất bại: ${error.message || 'Vui lòng thử lại.'}`);
    } finally {
      setSpreadsheetBusy(false);
    }
  };

  const handleDownloadImportTemplate = async () => {
    setSpreadsheetBusy(true);
    try {
      const currentCategories = await getAllCategories();
      setCategories(currentCategories);
      await downloadProductImportTemplate(currentCategories);
    } catch (error) {
      console.error('Lỗi khi tạo mẫu Excel sản phẩm:', error);
      alert(`Tải mẫu Excel thất bại: ${error.message || 'Vui lòng thử lại.'}`);
    } finally {
      setSpreadsheetBusy(false);
    }
  };

  const handleImportProducts = async (event) => {
    const file = event.currentTarget.files?.[0];
    event.currentTarget.value = '';
    if (!file) return;

    setSpreadsheetBusy(true);
    try {
      const { rows, errors } = await parseProductImportFile(file, categories, products);
      if (errors.length > 0) {
        const shownErrors = errors.slice(0, 8).join('\n');
        const remainingCount = errors.length - Math.min(errors.length, 8);
        alert(
          `File có ${errors.length} lỗi nên chưa nhập sản phẩm nào:\n${shownErrors}` +
          (remainingCount > 0 ? `\n...và ${remainingCount} lỗi khác.` : '')
        );
        return;
      }

      let successCount = 0;
      const writeErrors = [];
      for (const row of rows) {
        try {
          if (row.productId) {
            await updateProduct(row.productId, row.productData);
          } else {
            await createProduct(row.productData);
          }
          successCount += 1;
        } catch (error) {
          console.error(`Lỗi khi nhập sản phẩm ở dòng ${row.rowNumber}:`, error);
          writeErrors.push(`Dòng ${row.rowNumber}: ${error.message || 'Không thể lưu sản phẩm.'}`);
        }
      }

      await fetchProducts();
      const writeErrorSummary = writeErrors.slice(0, 8).join('\n');
      const remainingErrorCount = writeErrors.length - Math.min(writeErrors.length, 8);
      alert(
        `Đã nhập/cập nhật ${successCount}/${rows.length} sản phẩm.` +
        (writeErrors.length > 0
          ? `\nCác dòng chưa lưu được:\n${writeErrorSummary}` +
            (remainingErrorCount > 0 ? `\n...và ${remainingErrorCount} lỗi khác.` : '')
          : '')
      );
    } catch (error) {
      console.error('Lỗi khi đọc file Excel sản phẩm:', error);
      alert(`Không thể nhập file Excel: ${error.message || 'Vui lòng dùng file .xlsx hợp lệ.'}`);
    } finally {
      setSpreadsheetBusy(false);
    }
  };

  const filteredProducts = products.filter((product) => {
    const search = searchTerm.toLocaleLowerCase();
    return [product.name, getProductDescriptionText(product.description), product.sku]
      .some((value) => String(value || '').toLocaleLowerCase().includes(search));
  });
  const totalPages = Math.max(1, Math.ceil(filteredProducts.length / productsPerPage));
  const displayedPage = Math.min(currentPage, totalPages);
  const firstVisibleProduct = (displayedPage - 1) * productsPerPage;
  const paginatedProducts = filteredProducts.slice(
    firstVisibleProduct,
    firstVisibleProduct + productsPerPage
  );
  const allFilteredProductsSelected = filteredProducts.length > 0 &&
    filteredProducts.every((product) => selectedProductIds.includes(product.id));
  const activeProducts = products.filter((product) => product.isActive !== false).length;

  return (
    <div className="products-container">
      <div className="products-page">
        <div className="products-page-heading">
          <div>
            <span className="products-eyebrow">QUẢN LÝ CỬA HÀNG</span>
            <h2>Sản phẩm</h2>
            <p>Quản lý thông tin, giá bán và số lượng tồn kho.</p>
          </div>
          <div className="products-summary">
            <span className="products-summary-icon">📦</span>
            <span className="products-summary-stat">
              <small>Tổng sản phẩm</small>
              <strong>{products.length}</strong>
            </span>
            <span className="products-summary-divider" />
            <span className="products-summary-stat">
              <small>Đang kinh doanh</small>
              <strong>{activeProducts}</strong>
            </span>
          </div>
        </div>

        <section className="products-card">
          <div className="products-card-header">
            <div>
              <h3>Danh sách sản phẩm</h3>
              <p>{filteredProducts.length} sản phẩm</p>
            </div>
            <div className="products-toolbar">
              <input
                ref={importFileRef}
                type="file"
                accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
                onChange={handleImportProducts}
                className="product-import-input"
                aria-label="Chọn file Excel sản phẩm"
              />
              <input
                type="search"
                placeholder="Tìm sản phẩm..."
                value={searchTerm}
                onChange={(event) => {
                  setSearchTerm(event.target.value);
                  setCurrentPage(1);
                }}
                className="product-search"
                aria-label="Tìm sản phẩm"
              />
              {selectedProductIds.length > 0 && (
                <>
                  <button
                    type="button"
                    className="product-bulk-action is-selling"
                    onClick={() => handleSetSelectedPurchasable(true)}
                    disabled={deletingSelected || updatingSelected}
                  >
                    {updatingSelected ? 'Đang cập nhật...' : `Bán đã chọn (${selectedProductIds.length})`}
                  </button>
                  <button
                    type="button"
                    className="product-bulk-action is-view-only"
                    onClick={() => handleSetSelectedPurchasable(false)}
                    disabled={deletingSelected || updatingSelected}
                  >
                    {updatingSelected ? 'Đang cập nhật...' : `Chỉ xem đã chọn (${selectedProductIds.length})`}
                  </button>
                <button
                  type="button"
                  className="product-bulk-delete"
                  onClick={handleDeleteSelectedProducts}
                  disabled={deletingSelected || updatingSelected}
                >
                  {deletingSelected
                    ? 'Đang xóa...'
                    : `Xóa đã chọn (${selectedProductIds.length})`}
                </button>
                </>
              )}
              <button
                type="button"
                onClick={handleDownloadImportTemplate}
                className="product-spreadsheet-button"
                disabled={spreadsheetBusy}
              >
                Tải mẫu
              </button>
              <button
                type="button"
                onClick={() => importFileRef.current?.click()}
                className="product-spreadsheet-button"
                disabled={spreadsheetBusy}
              >
                {spreadsheetBusy ? 'Đang xử lý...' : 'Nhập Excel'}
              </button>
              <button
                type="button"
                onClick={handleExportProducts}
                className="product-spreadsheet-button"
                disabled={spreadsheetBusy || products.length === 0}
              >
                Xuất Excel
              </button>
              <button
                type="button"
                onClick={handleAddProduct}
                className="product-add-button"
                disabled={spreadsheetBusy}
              >
                <span aria-hidden="true">＋</span>
                Thêm sản phẩm
              </button>
            </div>
          </div>

          {bulkActionError && (
            <p className="product-bulk-error" role="alert">{bulkActionError}</p>
          )}

          {loading ? (
            <div className="products-loading">
              <LoadingSpinner message="Đang tải sản phẩm..." inline />
            </div>
          ) : filteredProducts.length === 0 ? (
            <div className="products-empty">
              <span aria-hidden="true">📦</span>
              <strong>{searchTerm ? 'Không tìm thấy sản phẩm' : 'Chưa có sản phẩm'}</strong>
              <p>{searchTerm ? 'Thử từ khóa tìm kiếm khác.' : 'Thêm sản phẩm đầu tiên vào cửa hàng của bạn.'}</p>
              {!searchTerm && <button onClick={handleAddProduct} className="product-add-button">Thêm sản phẩm</button>}
            </div>
          ) : (
            <>
              <div className="products-table-scroll">
              <table className="products-table">
                <thead>
                  <tr>
                    <th className="product-select-cell">
                      <input
                        type="checkbox"
                        className="product-select-checkbox"
                        aria-label="Chọn tất cả sản phẩm trong danh sách"
                        checked={allFilteredProductsSelected}
                        disabled={deletingSelected || updatingSelected}
                        onChange={(event) => {
                          const shouldSelect = event.target.checked;
                          const filteredProductIds = filteredProducts.map((product) => product.id);
                          setSelectedProductIds((current) => {
                            const next = new Set(current);
                            filteredProductIds.forEach((id) => {
                              if (shouldSelect) next.add(id);
                              else next.delete(id);
                            });
                            return [...next];
                          });
                        }}
                      />
                    </th>
                    <th>Sản phẩm</th>
                    <th>Danh mục</th>
                    <th>Giá bán</th>
                    <th>Tồn kho</th>
                    <th>Trạng thái</th>
                    <th>Thao tác</th>
                  </tr>
                </thead>
                <tbody>
                  {paginatedProducts.map((product) => {
                    const category = categories.find((item) => item.id === product.categoryId);
                    const primaryImage = getProductImages(product)[0];
                    return (
                      <tr key={product.id}>
                        <td className="product-select-cell">
                          <input
                            type="checkbox"
                            className="product-select-checkbox"
                            aria-label={`Chọn sản phẩm ${product.name}`}
                            checked={selectedProductIds.includes(product.id)}
                            disabled={deletingSelected || updatingSelected}
                            onChange={(event) => {
                              setSelectedProductIds((current) => event.target.checked
                                ? [...new Set([...current, product.id])]
                                : current.filter((id) => id !== product.id));
                            }}
                          />
                        </td>
                        <td>
                          <div className="product-cell">
                            {primaryImage ? (
                              <img src={primaryImage} alt={product.name} className="product-thumb" />
                            ) : (
                              <span className="product-thumb product-thumb-empty">📦</span>
                            )}
                            <div className="product-info">
                              <div className="product-name" title={product.name}>{product.name}</div>
                              {product.sku && <div className="product-sku">Mã SP: {product.sku}</div>}
                              {product.description && (
                                <div className="product-description">
                                  {getProductDescriptionText(product.description)}
                                </div>
                              )}
                            </div>
                          </div>
                        </td>
                        <td>
                          {category ? (
                            <span className="product-category">
                              {category.icon && <span>{category.icon}</span>}
                              {category.name}
                            </span>
                          ) : <span className="product-muted">Chưa phân loại</span>}
                        </td>
                        <td className="product-price">{Number(product.price || 0).toLocaleString('vi-VN')} ₫</td>
                        <td>{Number(product.stock || 0).toLocaleString('vi-VN')}</td>
                        <td>
                          <span className={`product-status ${
                            product.isActive === false || product.isPurchasable === false ? 'is-inactive' : 'is-active'
                          }`}>
                            <span className="product-status-dot" />
                            {product.isActive === false
                              ? 'Đã ẩn'
                              : product.isPurchasable === false ? 'Chỉ xem' : 'Đang bán'}
                          </span>
                        </td>
                        <td>
                          <div className="product-actions">
                            <button
                              ref={(element) => {
                                if (element) productActionButtonRefs.current.set(product.id, element);
                                else productActionButtonRefs.current.delete(product.id);
                              }}
                              type="button"
                              className="product-action-menu-trigger"
                              onClick={(event) => toggleProductActionMenu(event, product.id)}
                              aria-label={`Thao tác ${product.name}`}
                              aria-expanded={openProductActionMenu?.productId === product.id}
                              aria-controls={`product-action-menu-${product.id}`}
                              disabled={deletingSelected || updatingSelected}
                            >
                              <svg aria-hidden="true" viewBox="0 0 20 20" focusable="false">
                                <circle cx="4" cy="10" r="1.5" />
                                <circle cx="10" cy="10" r="1.5" />
                                <circle cx="16" cy="10" r="1.5" />
                              </svg>
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
              </div>
              <div className="products-pagination">
                <div className="products-pagination-info">
                  <span>
                    Hiển thị {firstVisibleProduct + 1}–{firstVisibleProduct + paginatedProducts.length} / {filteredProducts.length} sản phẩm
                  </span>
                  <label className="products-page-size">
                    <span>Số sản phẩm mỗi trang</span>
                    <select
                      value={productsPerPage}
                      onChange={(event) => {
                        setProductsPerPage(Number(event.target.value));
                        setCurrentPage(1);
                      }}
                      aria-label="Số sản phẩm mỗi trang"
                    >
                      <option value={10}>10 / trang</option>
                      <option value={20}>20 / trang</option>
                      <option value={100}>100 / trang</option>
                    </select>
                  </label>
                </div>
                <nav className="products-pagination-controls" aria-label="Phân trang sản phẩm">
                  <button
                    type="button"
                    onClick={() => setCurrentPage(displayedPage - 1)}
                    disabled={displayedPage === 1}
                  >
                    Trước
                  </button>
                  <span>Trang {displayedPage} / {totalPages}</span>
                  <button
                    type="button"
                    onClick={() => setCurrentPage(displayedPage + 1)}
                    disabled={displayedPage === totalPages}
                  >
                    Sau
                  </button>
                </nav>
              </div>
            </>
          )}
        </section>
      </div>

      {showModal && createPortal(
        <div className="product-modal-overlay">
          <div className="product-modal" role="dialog" aria-modal="true" aria-labelledby="product-modal-title">
            <div className="product-modal-header">
              <div>
                <span className="products-eyebrow">THÔNG TIN CỬA HÀNG</span>
                <h3 id="product-modal-title">{editingProduct ? 'Chỉnh sửa sản phẩm' : 'Thêm sản phẩm mới'}</h3>
              </div>
              <button type="button" onClick={() => setShowModal(false)} className="product-modal-close" aria-label="Đóng">×</button>
            </div>
            <form onSubmit={handleSubmit}>
              <div className="product-modal-body">
                <div className="product-form-grid">
                  <div className="product-form-group">
                    <label className="product-form-label" htmlFor="product-name">Tên sản phẩm</label>
                    <input id="product-name" value={formData.name} onChange={(event) => handleNameChange(event.target.value)} className="product-form-input" required />
                  </div>
                  <div className="product-form-group">
                    <label className="product-form-label" htmlFor="product-sku">Mã sản phẩm</label>
                    <input id="product-sku" value={formData.sku} onChange={(event) => setFormData({ ...formData, sku: event.target.value })} className="product-form-input" />
                  </div>
                  <div className="product-form-group product-form-full">
                    <label className="product-form-label" htmlFor="product-description">Mô tả sản phẩm</label>
                    <ProductDescriptionEditor
                      key={editingProduct?.id || 'new-product'}
                      initialValue={formData.description}
                      onChange={handleDescriptionChange}
                    />
                  </div>
                  <div className="product-form-group">
                    <label className="product-form-label" htmlFor="product-category">Danh mục</label>
                    <select id="product-category" value={formData.categoryId} onChange={(event) => setFormData({ ...formData, categoryId: event.target.value })} className="product-form-input">
                      <option value="">Chọn danh mục</option>
                      {categories.map((category) => <option key={category.id} value={category.id}>{category.name}</option>)}
                    </select>
                  </div>
                  <div className="product-form-group">
                    <label className="product-form-label" htmlFor="product-price">Giá bán (VNĐ)</label>
                    <CurrencyInput id="product-price" value={formData.price} onValueChange={(value) => setFormData({ ...formData, price: value })} className="product-form-input" required />
                  </div>
                  <div className="product-form-group">
                    <label className="product-form-label" htmlFor="product-stock">Số lượng tồn kho</label>
                    <input id="product-stock" type="number" min="0" step="1" value={formData.stock} onChange={(event) => setFormData({ ...formData, stock: event.target.value })} className="product-form-input" required />
                  </div>
                  <fieldset className="product-form-full product-seo-section">
                    <legend>SEO sản phẩm</legend>
                    <p>Tự động điền từ tên và mô tả. Bạn có thể chỉnh lại trước khi lưu.</p>
                    <div className="product-seo-grid">
                      <div className="product-form-group">
                        <label className="product-form-label" htmlFor="product-seo-slug">Đường dẫn thân thiện</label>
                        <input
                          id="product-seo-slug"
                          value={formData.slug}
                          onChange={(event) => setFormData((current) => ({ ...current, slug: createProductSeoSlug(event.target.value) }))}
                          className="product-form-input"
                          placeholder="ten-san-pham"
                          maxLength={90}
                        />
                      </div>
                      <div className="product-form-group">
                        <label className="product-form-label" htmlFor="product-seo-image-alt">Tên ảnh ALT</label>
                        <input
                          id="product-seo-image-alt"
                          value={formData.imageAlt}
                          onChange={(event) => setFormData((current) => ({ ...current, imageAlt: event.target.value }))}
                          className="product-form-input"
                          placeholder="Tên sản phẩm - Hạt Việt Food"
                          maxLength={125}
                        />
                        <small>{formData.imageAlt.length}/125 ký tự</small>
                      </div>
                      <div className="product-form-group">
                        <label className="product-form-label" htmlFor="product-seo-title">Tiêu đề SEO</label>
                        <input
                          id="product-seo-title"
                          value={formData.metaTitle}
                          onChange={(event) => setFormData((current) => ({ ...current, metaTitle: event.target.value }))}
                          className="product-form-input"
                          maxLength={70}
                        />
                        <small>{formData.metaTitle.length}/70 ký tự</small>
                      </div>
                      <div className="product-form-group">
                        <label className="product-form-label" htmlFor="product-seo-description">Mô tả SEO</label>
                        <textarea
                          id="product-seo-description"
                          value={formData.metaDescription}
                          onChange={(event) => setFormData((current) => ({ ...current, metaDescription: event.target.value }))}
                          className="product-form-input product-form-textarea"
                          rows={3}
                          maxLength={160}
                        />
                        <small>{formData.metaDescription.length}/160 ký tự</small>
                      </div>
                    </div>
                  </fieldset>
                  <div className="product-form-group product-form-full">
                    <div className="product-images-heading">
                      <label className="product-form-label" htmlFor="product-image">Hình ảnh sản phẩm</label>
                      <span>{formData.imageUrls.length} / {MAX_PRODUCT_IMAGES}</span>
                    </div>
                    <div className="product-image-grid">
                      {formData.imageUrls.map((imageUrl, index) => (
                        <div className="product-image-card" key={`${index}-${imageUrl.slice(0, 32)}`}>
                          <img src={imageUrl} alt={`Ảnh sản phẩm ${index + 1}`} />
                          {index === 0 && <span className="product-image-primary">Ảnh đại diện</span>}
                          <button
                            type="button"
                            onClick={() => handleRemoveImage(index)}
                            className="product-image-remove"
                            aria-label={`Xóa ảnh ${index + 1}`}
                          >
                            ×
                          </button>
                        </div>
                      ))}
                      {formData.imageUrls.length < MAX_PRODUCT_IMAGES && (
                        <label className={`product-image-add ${uploadingImages ? 'is-uploading' : ''}`} htmlFor="product-image">
                          <span>{uploadingImages ? '…' : '＋'}</span>
                          <small>{uploadingImages ? 'Đang xử lý' : 'Thêm ảnh'}</small>
                        </label>
                      )}
                    </div>
                    <p className="product-images-help">Tải tối đa 5 hình. Hình đầu tiên sẽ làm ảnh đại diện.</p>
                    <input
                      id="product-image"
                      type="file"
                      accept="image/*"
                      multiple
                      disabled={uploadingImages || formData.imageUrls.length >= MAX_PRODUCT_IMAGES}
                      onChange={handleImageUpload}
                      className="product-image-input"
                    />
                  </div>
                  <label className="product-form-group product-form-full product-checkbox">
                    <input type="checkbox" checked={formData.isActive} onChange={(event) => setFormData({ ...formData, isActive: event.target.checked })} />
                    <span>Đang kinh doanh</span>
                  </label>
                </div>
              </div>
              <div className="product-modal-footer">
                <button type="button" onClick={() => setShowModal(false)} className="product-modal-cancel">Hủy</button>
                <button type="submit" className="product-modal-submit" disabled={uploadingImages}>
                  {uploadingImages ? 'Đang xử lý ảnh...' : editingProduct ? 'Lưu thay đổi' : 'Thêm sản phẩm'}
                </button>
              </div>
            </form>
          </div>
        </div>,
        document.body
      )}
      {openProductActionMenu && (() => {
        const product = products.find((item) => item.id === openProductActionMenu.productId);
        if (!product) return null;
        const closeMenu = () => setOpenProductActionMenu(null);
        return createPortal(
          <div
            ref={productActionMenuRef}
            id={`product-action-menu-${product.id}`}
            className="product-action-menu"
            style={{ top: openProductActionMenu.top, left: openProductActionMenu.left }}
          >
            <button type="button" onClick={() => { closeMenu(); handleEditProduct(product); }}>
              Sửa
            </button>
            <button type="button" onClick={() => { closeMenu(); handleTogglePurchasable(product); }}>
              {product.isPurchasable === false ? 'Bán' : 'Chỉ xem'}
            </button>
            <div className="product-action-menu-divider" />
            <button type="button" onClick={() => { closeMenu(); handleToggleActive(product); }}>
              {product.isActive === false ? 'Hiện' : 'Ẩn'}
            </button>
            <div className="product-action-menu-divider" />
            <button
              type="button"
              className="is-danger"
              onClick={() => { closeMenu(); handleDeleteProduct(product.id); }}
            >
              Xóa
            </button>
          </div>,
          document.body
        );
      })()}
    </div>
  );
};

const getProductActionMenuPosition = (trigger) => {
  const rect = trigger.getBoundingClientRect();
  const menuHeight = 220;
  const top = rect.bottom + menuHeight + 8 <= window.innerHeight
    ? rect.bottom + 8
    : Math.max(8, rect.top - menuHeight - 8);
  const left = Math.max(12, Math.min(rect.right - 220, window.innerWidth - 232));
  return { top, left };
};

export default Products;
