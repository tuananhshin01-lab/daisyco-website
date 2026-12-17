# Website DAISYCO — bản dựng đầu tiên

Đây là website tĩnh responsive được dựng lại dựa trên nội dung công khai đọc được từ website Wix DAISYCO mà bạn cung cấp.

## Chạy thử trên máy tính
1. Giải nén thư mục.
2. Mở `index.html` bằng Chrome hoặc kéo file vào cửa sổ Chrome.
3. Sửa nội dung trong `index.html`, màu sắc và bố cục trong `styles.css`.

## Đưa lên Cloudflare Pages
1. Tạo tài khoản GitHub và Cloudflare.
2. Tạo repository mới trên GitHub, tải toàn bộ 3 file `index.html`, `styles.css`, `script.js` cùng README lên.
3. Trong Cloudflare chọn Workers & Pages → Create → Pages → Connect to Git.
4. Chọn repository vừa tạo.
5. Framework preset: None; Build command để trống; Build output directory: `/`.
6. Deploy. Cloudflare sẽ cấp một địa chỉ dạng `ten-du-an.pages.dev`.

## Lưu ý quan trọng trước khi dùng chính thức
- Ảnh trong bản mẫu đang dùng ảnh minh họa từ Unsplash, không phải ảnh gốc của nhà máy DAISYCO. Hãy thay bằng ảnh thật do công ty sở hữu.
- Một số nội dung mô tả thiết bị/quy trình được viết ở mức giới thiệu. Cần rà soát để khớp với năng lực và chứng nhận thực tế trước khi công bố.
- Biểu mẫu hiện mới là giao diện. Nó CHƯA lưu dữ liệu hoặc gửi email. Cần kết nối Google Forms/Sheets, Formspree hoặc backend trước khi nhận khách hàng.
- Email `info@daisyco.vn` và địa chỉ được lấy từ website Wix bạn cung cấp. Số hotline chưa được xác minh nên đang để dòng nhắc cập nhật.
- Tên miền riêng là khoản phí riêng; hosting Cloudflare Pages có gói miễn phí. Kiểm tra điều khoản hiện hành của nhà cung cấp trước khi dùng cho hoạt động thương mại.
