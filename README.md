# Góc nhỏ

Một góc nhỏ yên tĩnh cho ngày bận rộn — 12 ứng dụng học tập, tiền bạc và công việc gom trong một trang web tĩnh, lưu dữ liệu ngay trên thiết bị và dùng được ngoại tuyến sau lần tải đầu.

- Bản chạy: <https://goc-nho-ochre.vercel.app/>
- Không tài khoản, không máy chủ, không quảng cáo — mọi dữ liệu nằm trong `localStorage` của trình duyệt.

## 12 ứng dụng

| Nhóm | Ứng dụng | Việc chính |
| --- | --- | --- |
| Học tập | Nhịp Học | Kế hoạch học, phiên tập trung, kỹ thuật Feynman |
| Học tập | Thẻ Nhớ | Thẻ ghi nhớ theo lịch ôn, tạo phiên học từ thẻ đến hạn |
| Học tập | GPA La Bàn | Bảng điểm, mục tiêu GPA, học bổng và kịch bản cải thiện |
| Học tập | Ghi chú | Ghi chú nhiều thẻ, xuất thẻ sai sang Thẻ Nhớ |
| Tiền & đời sống | Sổ Thu Chi | Ghi giao dịch, ngân sách, quỹ và báo cáo tháng |
| Tiền & đời sống | Thực Đơn Tuần | Thực đơn theo tuần, đi chợ và ước tính chi phí |
| Tiền & đời sống | Thói Quen | Theo dõi thói quen theo ngày, chuỗi ngày và bài tập mắt (màn chính tối giản, chi tiết nằm trong “Mục khác”) |
| Công việc | Văn Phòng Hôm Nay | Bảng điều phối việc, lịch họp, phỏng vấn và mục tiêu trong ngày |
| Công việc | Ứng Tuyển | Theo dõi hồ sơ ứng tuyển theo giai đoạn và lịch phỏng vấn |
| Công việc | Biên Bản Họp | Ghi biên bản, chốt quyết định và chuyển đầu việc sang Nhịp Học |
| Công việc | Mục Tiêu Quý | Đặt OKR theo quý và cập nhật tiến độ từng kết quả then chốt |
| Tiện ích | Hộp Tiện Ích | Máy tính, đổi đơn vị, văn bản, đồng hồ và hẹn giờ |

## Ảnh chụp nhanh

Ảnh chụp trực tiếp từ bản chạy, dữ liệu mẫu có sẵn của ứng dụng. Bộ ảnh nằm ở [`docs/screenshots/`](docs/screenshots/).

### Trang chủ

| Hôm nay | Chào lần đầu | Giới thiệu |
| --- | --- | --- |
| ![Trang chủ Góc nhỏ](docs/screenshots/trang-chu.jpg) | ![Khảo sát chào lần đầu](docs/screenshots/chao-lan-dau.jpg) | ![Trang giới thiệu](docs/screenshots/gioi-thieu.jpg) |

### Thói Quen — màn chính tối giản, chi tiết mở khi cần

| Hôm nay | Mục khác | Bản đồ nhiệt | Thêm thói quen |
| --- | --- | --- | --- |
| ![Thói Quen hôm nay](docs/screenshots/thoi-quen.jpg) | ![Menu Mục khác](docs/screenshots/thoi-quen-muc-khac.jpg) | ![Bản đồ nhiệt](docs/screenshots/thoi-quen-ban-do-nhiet.jpg) | ![Thêm thói quen](docs/screenshots/thoi-quen-them.jpg) |

### Trên điện thoại

| Trang chủ | Thói Quen | Mục khác |
| --- | --- | --- |
| <img src="docs/screenshots/trang-chu-di-dong.jpg" width="260" alt="Trang chủ trên điện thoại"> | <img src="docs/screenshots/thoi-quen-di-dong.jpg" width="260" alt="Thói Quen trên điện thoại"> | <img src="docs/screenshots/thoi-quen-muc-khac-di-dong.jpg" width="260" alt="Menu Mục khác trên điện thoại"> |

## Trang chủ làm được gì

Trang chủ được rút gọn theo phản hồi người dùng: ít chữ, đúng việc, chỉ hiện ứng dụng người dùng cần.

- **Chào hỏi lần đầu** — lần đầu mở, trang che toàn màn hình và hỏi 3 câu ngắn: “Bạn là ai?” (Sinh viên, Người đi làm, Vừa học vừa làm), “Bạn muốn Góc nhỏ giúp việc gì?” (chọn tối đa 4 việc) và “Việc nào cần làm trước?”. Bước 4 là trang gợi ý: chỉ các ứng dụng hợp với câu trả lời mới hiện, kèm lý do “Vì bạn chọn…”, và ứng dụng cho việc ưu tiên được xếp lên đầu. Trang chủ chỉ hiện các ứng dụng người dùng giữ lại; muốn thêm thì mở “＋ Thêm ứng dụng” hoặc “Làm lại khảo sát” trong Cài đặt.
- **Hôm nay** — số việc đến hạn hôm nay (việc, thẻ, thói quen), nút “Thử với dữ liệu mẫu”, nhắc sao lưu; bên dưới là chỉ số từng ứng dụng đang chọn (kéo thả sắp xếp).
- **Ứng dụng của bạn** — thẻ mở nhanh cho từng ứng dụng đang chọn. Bảng điều hướng bên trái (và bảng “Chuyển ứng dụng” trong mỗi ứng dụng) cũng chỉ hiện các ứng dụng này.
- **＋ Thêm ứng dụng** — mục gấp liệt kê đủ 12 ứng dụng, bấm “＋ Thêm” / “− Bớt” để chọn, kèm lịch sử vừa mở.
- **Ghi nhanh, nhắc tự động và báo cáo tuần** — mục gấp: tìm kiếm liên ứng dụng, Ghi nhanh, Nhắc tự động, Báo cáo tuần.
- **Sao lưu và dữ liệu** — mục gấp: xuất/nhập JSON theo từng ứng dụng, dung lượng, thùng rác, kiểm tra dữ liệu.
- **Cài đặt giao diện** — mục gấp: nhóm dùng, sáng/tối, rộng/gọn, chế độ riêng tư, widget hiển thị.
- **Giới thiệu & hướng dẫn** (`gioi-thieu.html`) — phần giới thiệu, ba bước bắt đầu và bảng 12 ứng dụng tách riêng, không nằm trên trang chủ; có liên kết ở chân trang.

## Thói Quen theo kiểu FlyNote

Màn chính chỉ có danh sách thói quen hôm nay, nút **☰ Mục khác** và nút **＋** thêm nhanh. Các phần còn lại chỉ hiện khi mở lớp phủ bên phải: Thêm thói quen, Bản đồ nhiệt, Nghỉ mắt 20–20–20, Nhật ký ngày, Tổng kết tuần, Mục tiêu dài hạn, Đang tạm dừng.

- Mỗi thói quen một hàng: tên, dải 7 chấm tuần, nhãn “Đã xong”/“Nghỉ”, nút **Xong** và mũi tên mở rộng (Báo nghỉ, Tạm dừng, ×).
- Bộ đếm “x/y xong” cho hôm nay. Chấm xanh = xong, xanh nhạt = nghỉ, viền trống = chưa làm, nét đứt = không đặt lịch, hôm nay có viền đậm.
- Thói quen đếm số dùng chung nút **Xong**; khi xong ứng dụng ghi đủ số lượng mục tiêu.

## Chạy cục bộ

Đây là trang tĩnh thuần HTML/CSS/JS, không cần bước build:

```powershell
# Từ thư mục gốc kho
python -m http.server 4173
# hoặc
npx serve -l 4173 .
```

Mở <http://localhost:4173/>. Nên dùng một server tĩnh (không mở trực tiếp `file://`) để service worker và đường dẫn tương đối hoạt động đúng.

## Cấu trúc thư mục

```
index.html, gioi-thieu.html          Trang chủ và trang giới thiệu riêng
suite.css, suite.js                 Lớp giao diện dùng chung, lọc bảng chuyển ứng dụng theo lựa chọn
home.js, dashboard.js               Logic trang chủ, tìm kiếm, sao lưu, báo cáo
quick-create.js, shared-trash.js    Tiện ích dùng chung giữa các ứng dụng
register-sw.js, sw.js               Đăng ký và service worker (cache tệp tĩnh)
manifest.webmanifest, icons/        Cài như ứng dụng (PWA)
fonts/, fonts.css                   Be Vietnam Pro & Lora tự lưu trữ
docs/screenshots/                   Ảnh chụp nhanh dùng trong README
<nhip-hoc>/ … <tien-ich>/           Mỗi ứng dụng: index.html, assets/css, assets/js
```

Mỗi ứng dụng tự chứa `core.js` (chuẩn hóa và tính toán thuần, không đụng DOM), `app.js` (giao diện) và `styles.css` riêng.

## Quyền riêng tư & ngoại tuyến

- Dữ liệu chỉ nằm trong `localStorage` của trình duyệt đang dùng; không có yêu cầu mạng nào gửi dữ liệu đi.
- Service worker chỉ cache tệp tĩnh cùng nguồn (HTML, CSS, JS, font, biểu tượng), không bao giờ cache dữ liệu người dùng.
- Khi phát hành phiên bản mới, service worker chờ người dùng bấm **Cập nhật ngay** trong mục Sao lưu & phục hồi.
- Xuất tệp JSON định kỳ nếu bạn muốn giữ bản sao hoặc chuyển sang thiết bị khác.

## Thêm ứng dụng mới

1. Tạo thư mục `<ten-app>/` gồm `index.html`, `assets/css/styles.css`, `assets/js/core.js`, `assets/js/app.js`.
2. Thêm ứng dụng vào `TOOLS` trong `dashboard.js`, vào điều hướng trang chủ và bảng chuyển ứng dụng (`suite.js`/`.suite__panel`).
3. Thêm tệp tĩnh vào `CORE_ASSETS` trong `sw.js` và tăng `CACHE_VERSION`.

## Giấy phép

Mã nguồn dành cho mục đích học tập và sử dụng cá nhân.
