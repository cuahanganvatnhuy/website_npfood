# NP Food — Website cửa hàng

Website bán hàng React kết nối Firebase Realtime Database, dùng chung dữ liệu với `admin-panel`.

## Chạy tại máy

```bash
npm install
npm start
```

Mở [http://localhost:3000](http://localhost:3000).

## SEO sản phẩm

`npm run build` tải sản phẩm đang hoạt động và bài viết đã xuất bản từ Firebase, tạo trang HTML có metadata cùng Product/NewsArticle JSON-LD, xuất ảnh Data URL thành ảnh tĩnh có thể crawl và cập nhật `build/sitemap.xml`. Vì vậy môi trường build cần truy cập được Firebase Realtime Database. Sau khi thêm, sửa hoặc ẩn sản phẩm/bài viết, cần build và deploy lại để sitemap và các trang SEO tĩnh được cập nhật.

## Luồng mua hàng

- Website hiển thị banner, danh mục có sản phẩm và sản phẩm đang hoạt động từ Firebase.
- Giỏ hàng được lưu trên trình duyệt; trang thanh toán kiểm tra lại tình trạng và giá sản phẩm trước khi gửi đơn.
- Đơn mới được lưu vào nhánh `orders` với trạng thái `pending` và phương thức thanh toán khi nhận hàng.
- Quản trị viên xem và cập nhật trạng thái đơn trong admin panel.
- Form liên hệ gửi tin nhắn vào nhánh `contactMessages`.

Sản phẩm và danh mục được quản lý từ admin panel. Website chỉ hiển thị danh mục đang được sản phẩm sử dụng, tránh lộ các danh mục cũ không liên quan.
