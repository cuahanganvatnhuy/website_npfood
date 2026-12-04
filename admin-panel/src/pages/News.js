import { useState, useEffect, useMemo } from 'react';
import { getAllNews, createNews, updateNews, deleteNews } from '../services/pageService.js';
import LoadingSpinner from '../components/LoadingSpinner.js';
import NewsContentEditor from '../components/NewsContentEditor.js';
import { getNewsContentText, sanitizeNewsContent } from '../utils/newsContent.js';
import '../css/News.css';

const emptyForm = {
  title: '',
  content: '',
  summary: '',
  slug: '',
  metaTitle: '',
  metaDescription: '',
  imageUrl: '',
  imageAlt: '',
  author: 'Admin',
  published: true
};

const createNewsSlug = (value) => String(value || '')
  .normalize('NFD')
  .replace(/[\u0300-\u036f]/g, '')
  .replace(/đ/gi, 'd')
  .toLocaleLowerCase()
  .replace(/[^a-z0-9]+/g, '-')
  .replace(/^-+|-+$/g, '')
  .slice(0, 90);

const truncateText = (value, maxLength) => {
  const text = String(value || '').replace(/\s+/g, ' ').trim();
  if (text.length <= maxLength) return text;
  const shortened = text.slice(0, maxLength - 1);
  const lastSpace = shortened.lastIndexOf(' ');
  return `${(lastSpace > maxLength * 0.7 ? shortened.slice(0, lastSpace) : shortened).trim()}…`;
};

const createMetaDescription = (summary, content) => (
  truncateText(summary || getNewsContentText(content), 160)
);
const allowedCoverImageTypes = new Set(['image/jpeg', 'image/png', 'image/webp', 'image/gif']);

const formatDate = (value) => {
  if (!value) return '—';
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? '—' : date.toLocaleDateString('vi-VN');
};

const News = () => {
  const [news, setNews] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [saving, setSaving] = useState(false);
  const [showModal, setShowModal] = useState(false);
  const [editingNews, setEditingNews] = useState(null);
  const [formData, setFormData] = useState(emptyForm);
  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');

  useEffect(() => {
    fetchNews();
  }, []);

  const fetchNews = async () => {
    try {
      setLoadError('');
      setNews(await getAllNews());
    } catch (error) {
      console.error('Lỗi khi tải tin tức:', error);
      setLoadError(error.message || 'Không thể tải danh sách tin tức.');
    } finally {
      setLoading(false);
    }
  };

  const handleAddNews = () => {
    setEditingNews(null);
    setFormData({ ...emptyForm });
    setShowModal(true);
  };

  const handleEditNews = (newsItem) => {
    setEditingNews(newsItem);
    setFormData({
      title: newsItem.title || '',
      content: newsItem.content || '',
      summary: newsItem.summary || '',
      slug: newsItem.slug || createNewsSlug(newsItem.title),
      metaTitle: newsItem.metaTitle || truncateText(newsItem.title ? `${newsItem.title} | NP Food` : '', 70),
      metaDescription: newsItem.metaDescription || createMetaDescription(newsItem.summary, newsItem.content),
      imageUrl: newsItem.imageUrl || '',
      imageAlt: newsItem.imageAlt || newsItem.title || '',
      author: newsItem.author || 'Admin',
      published: newsItem.published !== false
    });
    setShowModal(true);
  };

  const handleDeleteNews = async (newsId) => {
    if (!window.confirm('Bạn có chắc chắn muốn xóa bài viết này?')) return;
    try {
      await deleteNews(newsId);
      await fetchNews();
    } catch (error) {
      console.error('Lỗi khi xóa tin tức:', error);
      alert('Xóa tin tức thất bại: ' + error.message);
    }
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    if (!getNewsContentText(formData.content).trim()) {
      alert('Hãy thêm phần nội dung chữ cho bài viết trước khi lưu.');
      return;
    }
    setSaving(true);
    const newsData = {
      ...formData,
      content: sanitizeNewsContent(formData.content),
      slug: createNewsSlug(formData.slug) || createNewsSlug(formData.title),
      metaTitle: truncateText(formData.metaTitle || `${formData.title} | NP Food`, 70),
      metaDescription: truncateText(
        formData.metaDescription || createMetaDescription(formData.summary, formData.content),
        160
      ),
      imageAlt: truncateText(formData.imageAlt || formData.title, 125)
    };
    try {
      if (editingNews) {
        await updateNews(editingNews.id, newsData);
      } else {
        await createNews(newsData);
      }
      setShowModal(false);
      await fetchNews();
    } catch (error) {
      console.error('Lỗi khi lưu tin tức:', error);
      alert('Lưu tin tức thất bại: ' + error.message);
    } finally {
      setSaving(false);
    }
  };

  const handleTogglePublished = async (newsItem) => {
    try {
      await updateNews(newsItem.id, { published: !newsItem.published });
      await fetchNews();
    } catch (error) {
      console.error('Lỗi khi cập nhật trạng thái bài viết:', error);
      alert('Cập nhật trạng thái thất bại: ' + error.message);
    }
  };

  const handleImageUpload = (event) => {
    const file = event.currentTarget.files?.[0];
    event.currentTarget.value = '';
    if (!file) return;
    if (!allowedCoverImageTypes.has(file.type)) {
      alert('Ảnh đại diện chỉ hỗ trợ JPG, PNG, WebP hoặc GIF.');
      return;
    }
    if (file.size > 8 * 1024 * 1024) {
      alert('Ảnh đại diện không được vượt quá 8 MB.');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setFormData((current) => ({ ...current, imageUrl: reader.result }));
      }
    };
    reader.onerror = () => alert('Không thể đọc tệp hình ảnh.');
    reader.readAsDataURL(file);
  };

  const filteredNews = useMemo(() => {
    const query = searchTerm.trim().toLocaleLowerCase();
    return news.filter((item) => {
      const matchesStatus = statusFilter === 'all' ||
        (statusFilter === 'published' ? item.published !== false : item.published === false);
      const matchesSearch = !query ||
        [item.title, item.summary, item.content, item.author]
          .some((value) => String(value || '').toLocaleLowerCase().includes(query));
      return matchesStatus && matchesSearch;
    });
  }, [news, searchTerm, statusFilter]);

  const publishedCount = news.filter((item) => item.published !== false).length;
  const draftCount = news.length - publishedCount;

  return (
    <div className="news-container">
      <div className="news-page">
        <div className="news-page-heading">
          <div>
            <span className="news-eyebrow">NỘI DUNG CỬA HÀNG</span>
            <h2>Tin tức & bài viết</h2>
            <p>Chia sẻ tin mới, câu chuyện và thông tin hữu ích với khách hàng.</p>
          </div>
          <div className="news-summary">
            <span><small>Tổng bài viết</small><strong>{news.length}</strong></span>
            <span className="news-summary-divider" />
            <span><small>Đang hiển thị</small><strong>{publishedCount}</strong></span>
            <span className="news-summary-draft"><small>Bản nháp</small><strong>{draftCount}</strong></span>
          </div>
        </div>

        <section className="news-card">
          <div className="news-card-header">
            <div>
              <h3>Danh sách bài viết</h3>
              <p>{filteredNews.length} bài viết</p>
            </div>
            <div className="news-toolbar">
              <input
                type="search"
                value={searchTerm}
                onChange={(event) => setSearchTerm(event.target.value)}
                placeholder="Tìm tiêu đề, nội dung..."
                className="news-search"
                aria-label="Tìm bài viết"
              />
              <select
                value={statusFilter}
                onChange={(event) => setStatusFilter(event.target.value)}
                className="news-filter"
                aria-label="Lọc trạng thái bài viết"
              >
                <option value="all">Tất cả bài viết</option>
                <option value="published">Đang hiển thị</option>
                <option value="draft">Bản nháp</option>
              </select>
              <button type="button" onClick={handleAddNews} className="news-add-button">
                <span aria-hidden="true">＋</span>
                Thêm bài viết
              </button>
            </div>
          </div>

          {loading ? (
            <div className="news-message">
              <LoadingSpinner message="Đang tải tin tức..." inline />
            </div>
          ) : loadError ? (
            <div className="news-message news-load-error" role="alert">
              <strong>Không tải được danh sách bài viết</strong>
              <p>{loadError}</p>
              <button type="button" className="news-add-button" onClick={() => { setLoading(true); fetchNews(); }}>Thử lại</button>
            </div>
          ) : filteredNews.length === 0 ? (
            <div className="news-message news-empty">
              <span aria-hidden="true">📰</span>
              <strong>{news.length === 0 ? 'Chưa có bài viết' : 'Không tìm thấy bài viết'}</strong>
              <p>{news.length === 0 ? 'Tạo bài viết đầu tiên để cập nhật tin tức cho cửa hàng.' : 'Thử từ khóa hoặc bộ lọc khác.'}</p>
              {news.length === 0 && <button type="button" className="news-add-button" onClick={handleAddNews}>Thêm bài viết</button>}
            </div>
          ) : (
            <div className="news-table-scroll">
              <table className="news-table">
                <thead>
                  <tr>
                    <th>Bài viết</th>
                    <th>Tác giả</th>
                    <th>Ngày tạo</th>
                    <th>Trạng thái</th>
                    <th>Thao tác</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredNews.map((item) => (
                    <tr key={item.id}>
                      <td>
                        <div className="news-article-cell">
                          {item.imageUrl ? (
                            <img src={item.imageUrl} alt="" className="news-thumbnail" />
                          ) : (
                            <span className="news-thumbnail news-thumbnail-empty">📰</span>
                          )}
                          <div className="news-article-info">
                            <strong>{item.title || 'Chưa có tiêu đề'}</strong>
                            <span>{item.summary || getNewsContentText(item.content) || 'Chưa có phần tóm tắt'}</span>
                          </div>
                        </div>
                      </td>
                      <td>{item.author || 'Admin'}</td>
                      <td>{formatDate(item.createdAt)}</td>
                      <td>
                        <span className={`news-status ${item.published === false ? 'draft' : 'published'}`}>
                          <span />
                          {item.published === false ? 'Bản nháp' : 'Đang hiển thị'}
                        </span>
                      </td>
                      <td>
                        <div className="news-actions">
                          <button type="button" onClick={() => handleEditNews(item)} className="news-action edit">Sửa</button>
                          <button type="button" onClick={() => handleTogglePublished(item)} className="news-action toggle">
                            {item.published === false ? 'Đăng' : 'Ẩn'}
                          </button>
                          <button type="button" onClick={() => handleDeleteNews(item.id)} className="news-action delete">Xóa</button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </div>

      {showModal && (
        <div className="news-modal-overlay">
          <div className="news-modal" role="dialog" aria-modal="true" aria-labelledby="news-modal-title">
            <div className="news-modal-header">
              <div>
                <span className="news-eyebrow">NỘI DUNG CỬA HÀNG</span>
                <h3 id="news-modal-title">{editingNews ? 'Chỉnh sửa bài viết' : 'Tạo bài viết mới'}</h3>
              </div>
              <button type="button" onClick={() => setShowModal(false)} className="news-modal-close" aria-label="Đóng">×</button>
            </div>
            <form onSubmit={handleSubmit}>
              <div className="news-modal-body">
                <div className="news-form-group">
                  <label htmlFor="news-title">Tiêu đề</label>
                  <input
                    id="news-title"
                    value={formData.title}
                    maxLength={150}
                    onChange={(event) => {
                      const title = event.target.value;
                      setFormData((current) => ({
                        ...current,
                        title,
                        slug: editingNews ? current.slug : createNewsSlug(title),
                        metaTitle: truncateText(title ? `${title} | NP Food` : '', 70),
                        imageAlt: title
                      }));
                    }}
                    className="news-form-input"
                    required
                  />
                </div>
                <div className="news-form-group">
                  <label htmlFor="news-summary">Tóm tắt</label>
                  <textarea
                    id="news-summary"
                    value={formData.summary}
                    onChange={(event) => {
                      const summary = event.target.value;
                      setFormData((current) => ({
                        ...current,
                        summary,
                        metaDescription: createMetaDescription(summary, current.content)
                      }));
                    }}
                    className="news-form-input news-textarea"
                    rows={2}
                    maxLength={300}
                    placeholder="Tóm tắt ngắn, nêu rõ nội dung chính của bài viết..."
                  />
                </div>
                <div className="news-form-group">
                  <label htmlFor="news-content">Nội dung</label>
                  <NewsContentEditor
                    key={editingNews?.id || 'new-news'}
                    initialValue={formData.content}
                    onChange={(content) => setFormData((current) => ({
                      ...current,
                      content,
                      metaDescription: createMetaDescription(current.summary, content)
                    }))}
                  />
                </div>
                <div className="news-form-group">
                  <label htmlFor="news-author">Tác giả</label>
                  <input id="news-author" value={formData.author} onChange={(event) => setFormData({ ...formData, author: event.target.value })} className="news-form-input" required />
                </div>
                <div className="news-form-group">
                  <label htmlFor="news-image">Ảnh bài viết</label>
                  <input
                    id="news-image"
                    type="file"
                    accept="image/jpeg,image/png,image/webp,image/gif"
                    onChange={handleImageUpload}
                    className="news-file-input"
                  />
                  <div className="news-image-picker">
                    <label htmlFor="news-image" className="news-image-add">
                      <span>＋</span>
                      <small>{formData.imageUrl ? 'Đổi ảnh' : 'Chọn ảnh'}</small>
                    </label>
                    {formData.imageUrl && (
                      <div className="news-image-preview">
                        <img src={formData.imageUrl} alt="Xem trước ảnh bài viết" />
                        <button type="button" onClick={() => setFormData({ ...formData, imageUrl: '' })} aria-label="Xóa ảnh">×</button>
                      </div>
                    )}
                  </div>
                </div>
                <fieldset className="news-seo-section">
                  <legend>SEO bài viết</legend>
                  <p>Tự điền theo tiêu đề và tóm tắt; bạn có thể chỉnh lại trước khi đăng.</p>
                  <div className="news-seo-grid">
                    <div className="news-form-group">
                      <label htmlFor="news-slug">Đường dẫn thân thiện</label>
                      <input
                        id="news-slug"
                        value={formData.slug}
                        onChange={(event) => setFormData((current) => ({
                          ...current,
                          slug: createNewsSlug(event.target.value)
                        }))}
                        className="news-form-input"
                        maxLength={90}
                        placeholder="ten-bai-viet"
                      />
                    </div>
                    <div className="news-form-group">
                      <label htmlFor="news-image-alt">Mô tả ảnh đại diện (ALT)</label>
                      <input
                        id="news-image-alt"
                        value={formData.imageAlt}
                        onChange={(event) => setFormData((current) => ({ ...current, imageAlt: event.target.value }))}
                        className="news-form-input"
                        maxLength={125}
                      />
                      <small>{formData.imageAlt.length}/125 ký tự</small>
                    </div>
                    <div className="news-form-group">
                      <label htmlFor="news-meta-title">Tiêu đề SEO</label>
                      <input
                        id="news-meta-title"
                        value={formData.metaTitle}
                        onChange={(event) => setFormData((current) => ({ ...current, metaTitle: event.target.value }))}
                        className="news-form-input"
                        maxLength={70}
                      />
                      <small>{formData.metaTitle.length}/70 ký tự</small>
                    </div>
                    <div className="news-form-group">
                      <label htmlFor="news-meta-description">Mô tả SEO</label>
                      <textarea
                        id="news-meta-description"
                        value={formData.metaDescription}
                        onChange={(event) => setFormData((current) => ({ ...current, metaDescription: event.target.value }))}
                        className="news-form-input news-textarea"
                        rows={3}
                        maxLength={160}
                      />
                      <small>{formData.metaDescription.length}/160 ký tự</small>
                    </div>
                  </div>
                </fieldset>
                <label className="news-publish-toggle">
                  <input type="checkbox" checked={formData.published} onChange={(event) => setFormData({ ...formData, published: event.target.checked })} />
                  <span>Hiển thị bài viết sau khi lưu</span>
                </label>
              </div>
              <div className="news-modal-footer">
                <button type="button" onClick={() => setShowModal(false)} className="news-cancel-button">Hủy</button>
                <button type="submit" className="news-save-button" disabled={saving}>
                  {saving ? 'Đang lưu...' : editingNews ? 'Lưu thay đổi' : 'Tạo bài viết'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

export default News;
