import { useState, useEffect } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { getPublishedNews } from '../services/dataService';
import { getNewsContentText, sanitizeNewsContent } from '../utils/newsContent';
import { getNewsPathSegment, getNewsSeoImageUrls } from '../utils/newsSeo';
import '../css/News.css';

const setNewsMeta = (attribute, name, content) => {
  let element = document.querySelector(`meta[${attribute}="${name}"]`);
  if (!element) {
    element = document.createElement('meta');
    element.setAttribute(attribute, name);
    document.head.appendChild(element);
  }
  element.setAttribute('content', content);
};

const NewsDetail = () => {
  const { newsSlug } = useParams();
  const navigate = useNavigate();
  const [news, setNews] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    const fetchNewsDetail = async () => {
      setLoading(true);
      setNews(null);
      try {
        const newsItems = await getPublishedNews();
        const newsData = newsItems.find((item) => (
          item.id === newsSlug ||
          getNewsPathSegment(item) === newsSlug ||
          item.slug === newsSlug
        ));
        if (active) setNews(newsData || null);
      } catch (error) {
        console.error('Không thể tải bài viết:', error);
      } finally {
        if (active) setLoading(false);
      }
    };

    fetchNewsDetail();
    return () => { active = false; };
  }, [newsSlug]);

  useEffect(() => {
    if (!news) return undefined;
    const title = news.metaTitle || `${news.title || 'Tin tức'} | NP Food`;
    const description = String(news.metaDescription || news.summary || getNewsContentText(news.content))
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, 160);
    document.title = title;
    setNewsMeta('name', 'description', description);
    setNewsMeta('property', 'og:title', title);
    setNewsMeta('property', 'og:description', description);
    setNewsMeta('property', 'og:type', 'article');
    setNewsMeta('property', 'og:url', `https://thucphamnp.com/news/${getNewsPathSegment(news)}`);
    setNewsMeta('name', 'twitter:card', 'summary_large_image');
    setNewsMeta('name', 'twitter:title', title);
    setNewsMeta('name', 'twitter:description', description);
    const images = getNewsSeoImageUrls(news);
    if (images[0]) {
      setNewsMeta('property', 'og:image', images[0]);
      setNewsMeta('name', 'twitter:image', images[0]);
    }

    const schemaId = 'news-article-json-ld';
    const existingScript = document.getElementById(schemaId);
    const articleUrl = `${window.location.origin}${window.location.pathname}`;
    if (existingScript) {
      const existingSchema = JSON.parse(existingScript.textContent || '{}');
      if (existingSchema.url === articleUrl) return undefined;
      existingScript.remove();
    }

    const script = document.createElement('script');
    script.id = schemaId;
    script.type = 'application/ld+json';
    script.textContent = JSON.stringify({
      '@context': 'https://schema.org',
      '@type': 'NewsArticle',
      headline: news.title,
      description,
      url: articleUrl,
      image: images,
      datePublished: news.createdAt || undefined,
      dateModified: news.updatedAt || news.createdAt || undefined,
      author: { '@type': 'Person', name: news.author || 'NP Food' },
      publisher: {
        '@type': 'Organization',
        name: 'NP Food',
        logo: { '@type': 'ImageObject', url: 'https://thucphamnp.com/logo.png' }
      },
      articleBody: getNewsContentText(news.content),
      inLanguage: 'vi-VN',
      mainEntityOfPage: { '@type': 'WebPage', '@id': articleUrl }
    }).replace(/</g, '\\u003c');
    document.head.appendChild(script);
    return undefined;
  }, [news]);

  const handleBack = () => {
    navigate('/news');
  };

  if (loading) {
    return <div className="loading">Đang tải...</div>;
  }

  if (!news) {
    return (
      <div className="news-page">
        <div className="container">
          <button onClick={handleBack} className="back-button">
            ← Quay lại
          </button>
          <div className="empty-state">
            Không tìm thấy tin tức.
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="news-page">
      <div className="container">
        <button onClick={handleBack} className="back-button">
          ← Quay lại
        </button>
        <article className="news-detail">
          {news.imageUrl && (
            <img src={news.imageUrl} alt={news.imageAlt || news.title} className="news-detail-image" />
          )}
          <h1 className="news-detail-title">{news.title}</h1>
          <div className="news-detail-meta">
            <span className="news-author">✍️ {news.author}</span>
            <span className="news-date">
              📅 {new Date(news.createdAt).toLocaleDateString('vi-VN')}
            </span>
          </div>
          {news.summary && (
            <p className="news-detail-summary">{news.summary}</p>
          )}
          <div
            className="news-detail-content"
            dangerouslySetInnerHTML={{ __html: sanitizeNewsContent(news.content) }}
          />
        </article>
      </div>
    </div>
  );
};

export default NewsDetail;
