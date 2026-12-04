const fs = require('node:fs/promises');
const path = require('node:path');

const siteUrl = 'https://thucphamnp.com';
const databaseUrl = process.env.FIREBASE_DATABASE_URL ||
  'https://course-management-e4a28-default-rtdb.firebaseio.com';
const buildDirectory = path.resolve(__dirname, '../build');
const maxImageBytes = 10 * 1024 * 1024;
const staticPaths = [
  '/',
  '/products',
  '/vouchers',
  '/flash-sale',
  '/about',
  '/news',
  '/contact'
];

const escapeHtml = (value) => String(value)
  .replaceAll('&', '&amp;')
  .replaceAll('<', '&lt;')
  .replaceAll('>', '&gt;')
  .replaceAll('"', '&quot;')
  .replaceAll("'", '&#39;');

const escapeXml = (value) => escapeHtml(value);

const toPlainText = (value) => String(value || '')
  .replace(/<(script|style)\b[^>]*>[\s\S]*?<\/\1>/gi, ' ')
  .replace(/<[^>]*>/g, ' ')
  .replace(/&nbsp;/gi, ' ')
  .replace(/&amp;/gi, '&')
  .replace(/&lt;/gi, '<')
  .replace(/&gt;/gi, '>')
  .replace(/&quot;/gi, '"')
  .replace(/&#39;|&apos;/gi, "'")
  .replace(/\s+/g, ' ')
  .trim();

const createSlug = (value) => String(value || '')
  .normalize('NFD')
  .replace(/[\u0300-\u036f]/g, '')
  .replace(/đ/gi, 'd')
  .toLocaleLowerCase()
  .replace(/[^a-z0-9]+/g, '-')
  .replace(/^-+|-+$/g, '')
  .slice(0, 90);

const getProductPathSegment = (product, id) => {
  const slug = createSlug(product.slug || product.name) || 'san-pham';
  const idSuffix = String(id).slice(-6).toLocaleLowerCase();
  return idSuffix ? `${slug}-${idSuffix}` : slug;
};

const getNewsPathSegment = (news, id) => {
  const slug = createSlug(news.slug || news.title) || 'bai-viet';
  const idSuffix = String(id).slice(-6).toLocaleLowerCase();
  return idSuffix ? `${slug}-${idSuffix}` : slug;
};

const exportSeoImages = async (values, id, imageDirectoryName) => {
  const images = [];
  const urlsBySourceIndex = new Map();
  const imageDirectory = path.join(buildDirectory, imageDirectoryName);
  const safeId = String(id).replace(/[^a-zA-Z0-9_-]/g, '-');
  await fs.mkdir(imageDirectory, { recursive: true });

  for (const [index, value] of values.entries()) {
    const image = String(value || '');
    if (/^https?:\/\//i.test(image)) {
      images.push(image);
      urlsBySourceIndex.set(index, image);
      continue;
    }

    const dataUrl = image.match(/^data:(image\/(?:jpeg|png|webp|gif));base64,([a-z0-9+/=\s]+)$/i);
    if (!dataUrl) continue;

    const content = Buffer.from(dataUrl[2], 'base64');
    if (content.length > maxImageBytes) {
      throw new Error(`SEO image ${index + 1} for record ${id} exceeds the 10 MB asset limit.`);
    }

    const extension = dataUrl[1].toLowerCase() === 'image/jpeg'
      ? 'jpg'
      : dataUrl[1].split('/')[1];
    const fileName = `${safeId}-${index + 1}.${extension}`;
    await fs.writeFile(path.join(imageDirectory, fileName), content);
    const publicUrl = `${siteUrl}/${imageDirectoryName}/${fileName}`;
    images.push(publicUrl);
    urlsBySourceIndex.set(index, publicUrl);
  }

  return { images, urlsBySourceIndex };
};

const replaceMetaTag = (html, attribute, name, content) => {
  const pattern = new RegExp(`<meta\\s+${attribute}="${name}"[^>]*>`, 'i');
  const tag = `<meta ${attribute}="${name}" content="${escapeHtml(content)}" />`;
  return pattern.test(html) ? html.replace(pattern, tag) : html.replace('</head>', `  ${tag}\n</head>`);
};

const buildProductHtml = (template, product, id, images) => {
  const pathSegment = getProductPathSegment(product, id);
  const url = `${siteUrl}/products/${pathSegment}`;
  const title = String(product.metaTitle || `${product.name} | NP Food`).slice(0, 70);
  const description = toPlainText(product.metaDescription || product.description).slice(0, 160);
  const price = Number(product.price);

  let html = template.replace(/<title>[\s\S]*?<\/title>/i, `<title>${escapeHtml(title)}</title>`);
  html = replaceMetaTag(html, 'name', 'description', description);
  html = replaceMetaTag(html, 'property', 'og:title', title);
  html = replaceMetaTag(html, 'property', 'og:description', description);
  html = replaceMetaTag(html, 'property', 'og:type', 'product');
  html = replaceMetaTag(html, 'property', 'og:url', url);
  html = replaceMetaTag(html, 'name', 'twitter:title', title);
  html = replaceMetaTag(html, 'name', 'twitter:description', description);

  if (images[0]) {
    html = replaceMetaTag(html, 'property', 'og:image', images[0]);
    html = replaceMetaTag(html, 'name', 'twitter:image', images[0]);
  }

  const canonicalTag = `<link rel="canonical" href="${escapeHtml(url)}" />`;
  html = /<link\s+rel="canonical"[^>]*>/i.test(html)
    ? html.replace(/<link\s+rel="canonical"[^>]*>/i, canonicalTag)
    : html.replace('</head>', `  ${canonicalTag}\n</head>`);

  const productSchema = {
    '@context': 'https://schema.org',
    '@type': 'Product',
    name: product.name,
    description,
    url,
    ...(images.length > 0 ? { image: images } : {}),
    ...(product.sku ? { sku: String(product.sku) } : {}),
    brand: { '@type': 'Brand', name: 'NP Food' },
    ...(product.isPurchasable !== false && Number.isFinite(price) && price > 0 ? {
      offers: {
        '@type': 'Offer',
        url,
        priceCurrency: 'VND',
        price,
        itemCondition: 'https://schema.org/NewCondition',
        availability: Number(product.stock) > 0
          ? 'https://schema.org/InStock'
          : 'https://schema.org/OutOfStock'
      }
    } : {})
  };
  const safeSchema = JSON.stringify(productSchema).replace(/</g, '\\u003c');
  return html.replace('</head>', `  <script type="application/ld+json">${safeSchema}</script>\n</head>`);
};

const buildNewsHtml = (template, news, id, images) => {
  const pathSegment = getNewsPathSegment(news, id);
  const url = `${siteUrl}/news/${pathSegment}`;
  const title = String(news.metaTitle || `${news.title} | NP Food`).slice(0, 70);
  const description = toPlainText(news.metaDescription || news.summary || news.content).slice(0, 160);
  let html = template.replace(/<title>[\s\S]*?<\/title>/i, `<title>${escapeHtml(title)}</title>`);
  html = replaceMetaTag(html, 'name', 'description', description);
  html = replaceMetaTag(html, 'property', 'og:title', title);
  html = replaceMetaTag(html, 'property', 'og:description', description);
  html = replaceMetaTag(html, 'property', 'og:type', 'article');
  html = replaceMetaTag(html, 'property', 'og:url', url);
  html = replaceMetaTag(html, 'name', 'twitter:title', title);
  html = replaceMetaTag(html, 'name', 'twitter:description', description);
  if (images[0]) {
    html = replaceMetaTag(html, 'property', 'og:image', images[0]);
    html = replaceMetaTag(html, 'name', 'twitter:image', images[0]);
  }

  const canonicalTag = `<link rel="canonical" href="${escapeHtml(url)}" />`;
  html = /<link\s+rel="canonical"[^>]*>/i.test(html)
    ? html.replace(/<link\s+rel="canonical"[^>]*>/i, canonicalTag)
    : html.replace('</head>', `  ${canonicalTag}\n</head>`);

  const articleSchema = {
    '@context': 'https://schema.org',
    '@type': 'NewsArticle',
    headline: news.title,
    description,
    url,
    ...(images.length > 0 ? { image: images } : {}),
    datePublished: news.createdAt || undefined,
    dateModified: news.updatedAt || news.createdAt || undefined,
    author: { '@type': 'Person', name: news.author || 'NP Food' },
    publisher: {
      '@type': 'Organization',
      name: 'NP Food',
      logo: { '@type': 'ImageObject', url: `${siteUrl}/logo.png` }
    },
    articleBody: toPlainText(news.content),
    inLanguage: 'vi-VN',
    mainEntityOfPage: { '@type': 'WebPage', '@id': url }
  };
  const safeSchema = JSON.stringify(articleSchema).replace(/</g, '\\u003c');
  return html.replace('</head>', `  <script id="news-article-json-ld" type="application/ld+json">${safeSchema}</script>\n</head>`);
};

const getLastModified = (product) => {
  const timestamp = Date.parse(product.updatedAt || product.createdAt || '');
  return Number.isFinite(timestamp) ? new Date(timestamp).toISOString().slice(0, 10) : '';
};

const buildSitemap = (products, newsItems) => {
  const urls = staticPaths.map((pathname) => `  <url><loc>${siteUrl}${pathname}</loc></url>`);
  products.forEach(([id, product, images]) => {
    const url = `${siteUrl}/products/${getProductPathSegment(product, id)}`;
    const lastModified = getLastModified(product);
    urls.push([
      '  <url>',
      `    <loc>${escapeXml(url)}</loc>`,
      ...(lastModified ? [`    <lastmod>${lastModified}</lastmod>`] : []),
      ...images.map((image) => (
        `    <image:image><image:loc>${escapeXml(image)}</image:loc><image:title>${escapeXml(product.imageAlt || product.name)}</image:title></image:image>`
      )),
      '  </url>'
    ].join('\n'));
  });
  newsItems.forEach(([id, news, images]) => {
    const url = `${siteUrl}/news/${getNewsPathSegment(news, id)}`;
    const lastModified = getLastModified(news);
    urls.push([
      '  <url>',
      `    <loc>${escapeXml(url)}</loc>`,
      ...(lastModified ? [`    <lastmod>${lastModified}</lastmod>`] : []),
      ...images.map((image) => (
        `    <image:image><image:loc>${escapeXml(image)}</image:loc><image:title>${escapeXml(news.imageAlt || news.title)}</image:title></image:image>`
      )),
      '  </url>'
    ].join('\n'));
  });
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:image="http://www.google.com/schemas/sitemap-image/1.1">\n${urls.join('\n')}\n</urlset>\n`;
};

const main = async () => {
  const [productsResponse, salesResponse, newsResponse] = await Promise.all([
    fetch(`${databaseUrl.replace(/\/$/, '')}/products.json`, { signal: AbortSignal.timeout(30000) }),
    fetch(`${databaseUrl.replace(/\/$/, '')}/flashSales.json`, { signal: AbortSignal.timeout(30000) }),
    fetch(`${databaseUrl.replace(/\/$/, '')}/news.json`, { signal: AbortSignal.timeout(30000) })
  ]);
  if (!productsResponse.ok || !salesResponse.ok || !newsResponse.ok) {
    const response = !productsResponse.ok
      ? productsResponse
      : !salesResponse.ok ? salesResponse : newsResponse;
    throw new Error(`Could not load public catalog or news data for SEO generation (HTTP ${response.status}).`);
  }
  const [productData, salesData, newsData] = await Promise.all([
    productsResponse.json(),
    salesResponse.json(),
    newsResponse.json()
  ]);
  const activeProducts = Object.entries(productData || {})
    .filter(([, product]) => (
      product &&
      product.isActive !== false &&
      typeof product.name === 'string' &&
      product.name.trim()
    ));
  const now = Date.now();
  const activeSales = Object.values(salesData || {}).filter((sale) => {
    const startsAt = Date.parse(sale?.startsAt);
    const endsAt = Date.parse(sale?.endsAt);
    return sale?.status === 'published' &&
      sale.isActive === true &&
      Number.isFinite(startsAt) &&
      Number.isFinite(endsAt) &&
      startsAt <= now &&
      now < endsAt;
  });
  const activeProductsById = new Map(activeProducts);
  const salePrices = new Map();
  activeSales.forEach((sale) => {
    Object.entries(sale.products || {}).forEach(([productId, saleProduct]) => {
      const product = activeProductsById.get(productId);
      const salePrice = Number(saleProduct.salePrice);
      if (!product || !Number.isFinite(salePrice) || salePrice <= 0 || salePrice >= Number(product.price)) return;
      if (!salePrices.has(productId) || salePrice < salePrices.get(productId)) {
        salePrices.set(productId, salePrice);
      }
    });
  });
  const products = activeProducts.map(([id, product]) => [
    id,
    salePrices.has(id) ? { ...product, price: salePrices.get(id) } : product
  ]);
  const publishedNews = Object.entries(newsData || {})
    .filter(([, news]) => (
      news &&
      news.published === true &&
      typeof news.title === 'string' &&
      news.title.trim()
    ));

  const template = await fs.readFile(path.join(buildDirectory, 'index.html'), 'utf8');
  const productsWithImages = [];
  for (const [id, product] of products) {
    const values = Array.isArray(product.imageUrls) && product.imageUrls.length > 0
      ? product.imageUrls
      : [product.imageUrl || ''];
    const { images } = await exportSeoImages(values, id, 'product-images');
    productsWithImages.push([id, product, images]);
    const pageDirectory = path.join(buildDirectory, 'products', getProductPathSegment(product, id));
    await fs.mkdir(pageDirectory, { recursive: true });
    await fs.writeFile(path.join(pageDirectory, 'index.html'), buildProductHtml(template, product, id, images));
  }

  const newsWithImages = [];
  for (const [id, news] of publishedNews) {
    const contentImageSources = [...String(news.content || '').matchAll(
      /<img\b[^>]*\bsrc=["']([^"']+)["'][^>]*>/gi
    )].map((match) => match[1]);
    const imageSources = [news.imageUrl || '', ...contentImageSources];
    const { images, urlsBySourceIndex } = await exportSeoImages(imageSources, id, 'news-images');
    let contentImageIndex = 0;
    const content = String(news.content || '').replace(
      /(<img\b[^>]*\bsrc=["'])([^"']+)(["'][^>]*>)/gi,
      (imageTag, prefix, source, suffix) => {
        contentImageIndex += 1;
        const publicUrl = urlsBySourceIndex.get(contentImageIndex);
        return publicUrl ? `${prefix}${escapeHtml(publicUrl)}${suffix}` : imageTag;
      }
    );
    const publishedNewsItem = { ...news, content };
    newsWithImages.push([id, publishedNewsItem, images]);
    const pageDirectory = path.join(buildDirectory, 'news', getNewsPathSegment(news, id));
    await fs.mkdir(pageDirectory, { recursive: true });
    await fs.writeFile(
      path.join(pageDirectory, 'index.html'),
      buildNewsHtml(template, publishedNewsItem, id, images)
    );
  }

  await fs.writeFile(path.join(buildDirectory, 'sitemap.xml'), buildSitemap(productsWithImages, newsWithImages));
  const imageCount = productsWithImages.reduce((total, [, , images]) => total + images.length, 0);
  const newsImageCount = newsWithImages.reduce((total, [, , images]) => total + images.length, 0);
  console.log(
    `Generated SEO pages for ${products.length} active products and ${publishedNews.length} published articles; ` +
    `${imageCount + newsImageCount} crawlable images.`
  );
};

main().catch((error) => {
  console.error('Product SEO generation failed:', error);
  process.exitCode = 1;
});
