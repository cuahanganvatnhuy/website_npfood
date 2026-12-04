import { useEffect, useState } from 'react';
import {
  defaultSeoSettings,
  loadSeoSettings,
  saveSeoSettings
} from '../services/seoSettingsService.js';
import '../css/SeoSettings.css';

const getSeoSettingsError = (error) => {
  const errorDetails = `${error?.code || ''} ${error?.message || ''}`.toUpperCase();
  if (errorDetails.includes('PERMISSION_DENIED') || errorDetails.includes('PERMISSION DENIED')) {
    return 'Firebase chưa cho phép đọc hoặc lưu SEO. Hãy publish database.rules.json trong Firebase Console → Realtime Database → Rules.';
  }
  return error?.message || 'Không thể lưu cài đặt SEO.';
};

const SeoSettings = () => {
  const [formData, setFormData] = useState(defaultSeoSettings);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [status, setStatus] = useState('');

  useEffect(() => {
    let active = true;
    loadSeoSettings()
      .then((settings) => {
        if (active) setFormData(settings);
      })
      .catch((loadError) => {
        console.error('Không thể tải cài đặt SEO:', loadError);
        if (active) setError(getSeoSettingsError(loadError));
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, []);

  const updateField = (field, value) => {
    setFormData((current) => ({ ...current, [field]: value }));
    setError('');
    setStatus('');
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    setSaving(true);
    setError('');
    setStatus('');
    try {
      const savedSettings = await saveSeoSettings(formData);
      setFormData(savedSettings);
      setStatus('Đã lưu SEO. Tải lại website để xem metadata mới.');
    } catch (saveError) {
      console.error('Không thể lưu cài đặt SEO:', saveError);
      setError(getSeoSettingsError(saveError));
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="seo-settings-container">
      <div className="seo-settings-page">
        <header className="seo-settings-heading">
          <div>
            <span className="seo-settings-eyebrow">TĂNG KHẢ NĂNG ĐƯỢC TÌM THẤY</span>
            <h2>SEO & Google</h2>
            <p>Quản lý tiêu đề và mô tả trang chủ hiển thị trên Google và khi chia sẻ liên kết.</p>
          </div>
          <span className="seo-settings-heading-icon" aria-hidden="true">⌕</span>
        </header>

        <form className="seo-settings-card" onSubmit={handleSubmit}>
          <div className="seo-settings-card-heading">
            <div>
              <h3>SEO trang chủ</h3>
              <p>Thông tin này được áp dụng cho trang chủ của website NP Food.</p>
            </div>
            <span className="seo-settings-card-badge">TRANG CHỦ</span>
          </div>

          <div className="seo-settings-fields">
            <label htmlFor="seo-site-name">Tên thương hiệu</label>
            <input
              id="seo-site-name"
              type="text"
              value={formData.siteName}
              onChange={(event) => updateField('siteName', event.target.value)}
              maxLength={80}
              required
              disabled={loading || saving}
            />
            <small>{formData.siteName.length}/80 ký tự</small>

            <label htmlFor="seo-home-title">Tiêu đề trên Google</label>
            <input
              id="seo-home-title"
              type="text"
              value={formData.homeTitle}
              onChange={(event) => updateField('homeTitle', event.target.value)}
              maxLength={70}
              required
              disabled={loading || saving}
            />
            <small>{formData.homeTitle.length}/70 ký tự. Nên mô tả đúng nội dung trang.</small>

            <label htmlFor="seo-home-description">Mô tả trang chủ</label>
            <textarea
              id="seo-home-description"
              value={formData.homeDescription}
              onChange={(event) => updateField('homeDescription', event.target.value)}
              maxLength={160}
              rows={3}
              required
              disabled={loading || saving}
            />
            <small>{formData.homeDescription.length}/160 ký tự</small>

            <label htmlFor="seo-share-image">Ảnh khi chia sẻ liên kết</label>
            <input
              id="seo-share-image"
              type="url"
              value={formData.shareImageUrl}
              onChange={(event) => updateField('shareImageUrl', event.target.value)}
              placeholder="https://thucphamnp.com/logo.png"
              disabled={loading || saving}
            />
            <small>Dùng URL ảnh công khai, tốt nhất là ảnh ngang có thương hiệu.</small>
          </div>

          <section className="seo-settings-preview" aria-label="Xem trước kết quả tìm kiếm">
            <span className="seo-settings-preview-label">XEM TRƯỚC KẾT QUẢ TÌM KIẾM</span>
            <p>https://thucphamnp.com</p>
            <h4>{formData.homeTitle || 'Tiêu đề trang chủ'}</h4>
            <div>{formData.homeDescription || 'Mô tả trang chủ sẽ hiển thị tại đây.'}</div>
          </section>

          <footer className="seo-settings-footer">
            {loading && <p role="status">Đang tải cài đặt SEO…</p>}
            {error && <p className="seo-settings-error" role="alert">{error}</p>}
            {status && <p className="seo-settings-success" role="status">{status}</p>}
            <button type="submit" disabled={loading || saving}>
              {saving ? 'Đang lưu…' : 'Lưu cài đặt SEO'}
            </button>
          </footer>
        </form>

        <section className="seo-settings-card seo-settings-google-card">
          <div className="seo-settings-card-heading">
            <div>
              <h3>Lập chỉ mục Google</h3>
              <p>Xác minh website và gửi sitemap trong Google Search Console.</p>
            </div>
            <span className="seo-settings-card-badge">SEARCH CONSOLE</span>
          </div>
          <div className="seo-settings-google-body">
            <p>
              Thẻ xác minh HTML của website được giữ trong mã nguồn. Sau khi deploy website,
              hãy xác minh thuộc tính <strong>https://thucphamnp.com/</strong> rồi gửi sitemap.
            </p>
            <div className="seo-settings-google-actions">
              <a href="https://search.google.com/search-console" target="_blank" rel="noreferrer">
                Mở Google Search Console
              </a>
              <a href="https://thucphamnp.com/sitemap.xml" target="_blank" rel="noreferrer">
                Mở sitemap.xml
              </a>
            </div>
            <small>Cài đặt SEO cần được lưu tại đây; website cần tải lại để nhận metadata mới. Thay đổi không đảm bảo thứ hạng Google.</small>
          </div>
        </section>
      </div>
    </div>
  );
};

export default SeoSettings;
