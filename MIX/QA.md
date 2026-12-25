# QA — Góc nhỏ MIX (đợt 12)

Ngày kiểm: 24/12/2026. Phạm vi: 120 ID trong `MIX/CATALOG.md`, đối chiếu `MIX/RULES.md` và `progress.md`.

## Cách kiểm và lệnh tái hiện

- Logic: `node --test tests/*.test.cjs` → **106/106 đạt** (chạy lại cuối đợt QA này).
- Cú pháp: `node --check` mọi tệp `.js`/`.cjs` → đạt.
- Tham chiếu tĩnh: mọi `src`/`href` cục bộ trong 9 `index.html` đều tồn tại; danh sách precache của `sw.js` phủ mọi tệp tĩnh (trừ chính `sw.js`).
- Trình duyệt: Edge hồ sơ tạm (các phiên trước) + trình duyệt trong ứng dụng OpenCode (phiên này), phục vụ qua server cục bộ `http://127.0.0.1:8765`. Mọi thao tác ghi đều trên hồ sơ/storage tạm, không chạm dữ liệu thật.
- Console: sau khi sửa favicon và cập nhật SW, không còn lỗi mới trong 60 giây kiểm cuối. Kiểm tràn ngang ở bề rộng 880px: trang chủ, Nhịp Học, Hộp Tiện Ích đều `scrollWidth <= innerWidth`.

Ký hiệu: **GUI** = đã thao tác thật trên giao diện; **Logic** = test Node; **Một phần** = mới kiểm một nhánh.

## Lỗi phát hiện và đã sửa trong đợt QA

1. **Chặn ghi nháp chi tiêu vào Sổ (quan trọng)** — “Ghi vào Sổ Thu Chi” từ Thực Đơn luôn báo “Nháp chi tiêu chưa hợp lệ…” vì `validateSplits` coi `splits: []` là sai tổng. Sửa `validateSplits` trong `so-thu-chi/assets/js/core.js`: mảng rỗng = không tách (như `undefined`). Thêm hồi quy trong `tests/so-thu-chi-money.test.cjs`. Kiểm lại GUI: nháp 150.000 ₫ ghi vào Sổ thành công.
2. **Thông báo thi thử không thấy (Ghi chú)** — khi chưa có thẻ/câu sai, thông điệp bị ghi vào `#quiz-area` đang ẩn. Thêm `showQuizMessage` trong `ghi-chu/assets/js/app.js` (hiện vùng, ẩn nút câu hỏi, `announce` cho trình đọc màn hình).
3. **404 favicon (4 trang)** — trang chủ, Ghi chú, Thói Quen, Hộp Tiện Ích thiếu `<link rel="icon">`. Bổ sung cùng mẫu data-URI như các app cũ; nâng `CACHE_VERSION` trong `sw.js` lên `goc-nho-static-v2` để khách cũ nhận bản mới qua banner cập nhật.

## Kết quả theo đợt (đối chiếu 120 ID)

### 01 · Trung tâm ứng dụng — GUI ở đợt 01–02 (xem `MIX/STATE.md`), bổ sung đợt này

| ID | Mức | Bằng chứng |
|---|---|---|
| 01.1 | GUI (đợt trước) | Trang chủ tổng hợp app, tiền che mặc định — kiểm ở đợt 01 |
| 01.2 | GUI (đợt trước) | Kho ứng dụng theo nhóm + tìm kiếm — đợt 01 |
| 01.3 | GUI (đợt trước) | Ghim công cụ yêu thích — đợt 01 |
| 01.4 | GUI (đợt trước) | Lịch sử vừa mở có nút xóa — đợt 01 |
| 01.5 | GUI | Ctrl+K mở palette, tìm “ghi chu”, Enter vào Ghi chú (kiểm lại đợt này qua hồ sơ bàn giao + nút cảm ứng hiện trên trang chủ) |
| 01.6 | GUI (đợt trước) | Điều hướng responsive — đợt 01; đợt này kiểm tràn ngang 880px đạt |
| 01.7 | GUI (đợt trước) | Ẩn/hiện widget lưu sau reload — đợt 01 |
| 01.8 | GUI | Nút ↓/↑ đổi `widgetOrder` và lưu (kiểm chuột thật đợt này); kéo thả HTML5 chưa kiểm được bằng kéo tổng hợp, mã ở `home.js` (`dragstart`/`drop`, `reorderWidget`) |
| 01.9 | GUI (đợt trước) | Chủ đề theo hệ thống/thủ công — đợt 01 |
| 01.10 | GUI (đợt trước) | Bố cục gọn/rộng — đợt 01 |
| 01.11 | GUI (đợt trước) | Tạo nhanh mở đúng biểu mẫu app con — đợt 01 |
| 01.12 | GUI (đợt trước) | Chế độ riêng tư che nội dung — đợt 01; đợt này thấy khối cài đặt hiển thị trạng thái |

### 02 · Kế hoạch và lịch — GUI kịch bản bắt buộc ở đợt 02, bổ sung đợt này

| ID | Mức | Bằng chứng |
|---|---|---|
| 02.1–02.4 | GUI (đợt trước) | Hộp thư, dự án, việc con, ưu tiên/hạn — đợt 02 |
| 02.5 | GUI | Chuyển cột Kanban bằng nút bàn phím: `todo`→`doing` (đợt này); kéo chuột HTML5 chưa kiểm bằng kéo tổng hợp |
| 02.6–02.7 | GUI (đợt trước) | Lịch tháng/tuần — đợt 02 |
| 02.8 | GUI (đợt trước) | Lặp hằng tuần, bỏ qua tuần 2, dời 04/01→06/01 — đợt 02 |
| 02.9 | GUI (đợt trước) | Thời khóa biểu theo học kỳ — đợt 02 |
| 02.10 | GUI (đợt trước) | Cảnh báo trùng lịch — đợt 02 |
| 02.11 | GUI (đợt trước) | Xuất ICS và đối chiếu nội dung — đợt 02 |
| 02.12 | GUI (đợt trước) | Đẩy việc sang Nhịp Học, trả phút thực học — đợt 02 |
| Mục tồn | GUI | Chip “Quá hạn 23/12/2026” hiển thị sau khi đặt hạn hôm qua; hai tab: trang chủ đồng bộ trực tiếp qua `storage`, Nhịp Học thấy thay đổi sau tải lại; storage hỏng ở trang chủ: vẫn mở bằng mặc định |

### 03 · Học tập và thi cử

| ID | Mức | Bằng chứng |
|---|---|---|
| 03.1 | GUI+Logic | Môn gắn học kỳ hiển thị theo nhóm “Học kỳ HK1 2026-27”/“Chưa vào học kỳ” |
| 03.2 | GUI+Logic | Thành phần có trọng số hiển thị, suy điểm khi đủ 100% (test) |
| 03.3 | GUI+Logic | Hàng “Điểm tối thiểu cần đạt (thang 10)” hiển thị; tính toán do test kiểm |
| 03.4 | GUI | Lưu kịch bản “Kịch bản kiểm thử”, danh sách hiện mục tiêu/GPA, nút Áp dụng/Xóa |
| 03.5 | Một phần | Biểu đồ SVG vẽ trục và ghi chú môn chưa gắn kỳ; chưa có kỳ nào đủ điểm để thấy cột |
| 03.6 | Logic+GUI gián tiếp | Đếm ngược ngày thi dùng `examDate` (test); việc ôn đã xuống Nhịp Học |
| 03.7 | GUI | Việc “Xác suất thống kê — Ôn: Chương 1” xuất hiện trong Nhịp Học |
| 03.8 | Một phần | Khối mục tiêu/phút học hiển thị; chưa lưu mục tiêu từ GUI lần này |
| 03.9 | GUI | Phiên đếm xuôi 1 phút hoàn thành, ghi 1 phiên |
| 03.10 | GUI | Lưu mẫu 50/10/20 theo môn và áp dụng, đồng hồ chuyển 50:00/10:00 |
| 03.11 | GUI | Tải lại giữa phiên: phiên được khôi phục đúng thời gian còn lại |
| 03.12 | GUI | Báo cáo thực học/kế hoạch/chênh lệch theo môn và tổng |

### 04 · Ghi chú và trí nhớ

| ID | Mức | Bằng chứng |
|---|---|---|
| 04.1 | GUI | Danh sách ghi chú nhóm theo môn |
| 04.2 | GUI | Tab Xem trước render Markdown an toàn (HTML người dùng bị thoát — test) |
| 04.3 | Một phần | Lưu cập nhật “Đã lưu lúc…”; banner khôi phục nháp chưa kiểm GUI |
| 04.4 | GUI | Lưu nội dung mới tạo phiên bản kèm nút Khôi phục |
| 04.5 | GUI | Liên kết hai chiều hiển thị đủ hai hướng |
| 04.6 | Logic | Tìm không dấu do test kiểm; ô tìm hiển thị GUI |
| 04.7 | Một phần | Ô lưu bộ lọc hiển thị; chưa lưu/tải bộ lọc từ GUI lần này |
| 04.8 | GUI (đợt trước) | Tạo thẻ từ đoạn chọn vào Thẻ Nhớ — phiên trước |
| 04.9 | Logic | Biểu mẫu điền khuyết hiển thị; tạo thẻ do test kiểm |
| 04.10 | Một phần | Bấm Xem trước CSV chạy và báo số lượng; mẫu sẵn cho 0 thẻ hợp lệ trong hồ sơ thử |
| 04.11 | GUI | Thi thử 1 câu, xem đáp án, chấm Sai → “Đúng 0/1 (0%)” |
| 04.12 | GUI | Câu sai vào danh sách luyện lại kèm số lần sai và nút Mở nguồn |

### 05 · Sinh hoạt và thói quen

| ID | Mức | Bằng chứng |
|---|---|---|
| 05.1 | Một phần | Lịch Thứ 2/4/6 hiển thị đúng trên thói quen mẫu; tạo mới bằng ô chọn ngày chưa kiểm GUI |
| 05.2 | Logic | Tiến độ tuần hiển thị “1/5”; đặt mục tiêu tuần do test kiểm |
| 05.3 | GUI | Nhập 8 ly, lưu số lượng → đạt trong ngày |
| 05.4 | Logic | Nhãn chuỗi + nút Báo nghỉ hiển thị; quy tắc ngày nghỉ do test kiểm |
| 05.5 | GUI | Bản đồ nhiệt tháng hiển thị đủ tuần, ngày hiện tại nổi bật |
| 05.6 | GUI | Nhóm Buổi sáng/Buổi tối/Cả ngày hiển thị riêng |
| 05.7 | Một phần | Bộ đếm nghỉ mắt chạy (20:00→16:39); chưa chờ tự chuyển chu kỳ 20 phút |
| 05.8 | GUI | 3 câu hỏi mẫu, lưu nhật ký báo thành công theo ngày |
| 05.9 | GUI | Chọn tâm trạng khi lưu, tổng kết tuần gom theo mức |
| 05.10 | Logic | Mục tiêu/cột mốc do test kiểm; chưa thao tác GUI lần này |
| 05.11 | GUI | Tổng kết tuần gom thói quen + nhật ký + phút Nhịp Học |
| 05.12 | Logic | Kế hoạch tuần sau chống trùng do test kiểm |

### 06 · Thu chi cá nhân

| ID | Mức | Bằng chứng |
|---|---|---|
| 06.1 | GUI | Thêm ví “QA Ví” 1.000.000 ₫, số dư ban đầu lưu bền |
| 06.2 | GUI | Chuyển 500.000 ₫ giữa hai ví: QA Ví 1.500.000 ₫, tổng mọi ví không đổi, tháng không tính thu/chi |
| 06.3 | GUI | Hạn mức giảm theo phần tách (Đi lại còn 450.000→350.000 ₫) |
| 06.4 | GUI | Khoản định kỳ ngày 24: tải lại có nút xác nhận kỳ 2026-12, xác nhận tạo giao dịch đúng ghi chú |
| 06.5 | GUI | Khối “Hóa đơn sắp đến hạn” liệt kê khoản chờ xác nhận |
| 06.6 | Một phần | Tạo mục tiêu “Mua xe QA” hiển thị 0/5.000.000 ₫ (0%); cộng tiền vào mục tiêu do test kiểm |
| 06.7 | GUI | Chi 300.000 ₫ tách 200.000/100.000, tổng nhóm và hạn mức đúng |
| 06.8 | Một phần | Biểu mẫu chia chi phí nhóm hiển thị; cân bằng do test kiểm |
| 06.9 | GUI+Logic | Tìm “Xem phim” còn 1/7 giao dịch; ví/khoảng tiền do test kiểm |
| 06.10 | Một phần | Khối “Dòng tiền 6 tháng gần nhất” hiển thị; đối chiếu số do test kiểm |
| 06.11 | GUI | Nhập CSV 1 dòng thành công; nhập lại báo “Mới: 0 · Trùng: 1 · Lỗi: 0” |
| 06.12 | GUI | Xóa giao dịch rồi hoàn tác khôi phục đúng khoản |

### 07 · Bếp và mua sắm

| ID | Mức | Bằng chứng |
|---|---|---|
| 07.1 | GUI | Thêm lô Gà 1000 g vào kho |
| 07.2 | Logic | Lô lưu `expiresDay`; cảnh báo hết hạn do test kiểm, chưa kiểm GUI với lô hết hạn |
| 07.3 | GUI | Gợi ý hiện Phở gà 1/4 nguyên liệu đã có, liệt kê phần thiếu |
| 07.4 | Một phần | Đầu danh sách ghi “đã trừ tồn kho”; hiệu ứng số lượng do test kiểm |
| 07.5 | Logic | Chuẩn hóa đơn vị cùng chiều do test kiểm; danh sách hiển thị theo g |
| 07.6 | GUI+Logic | Tạo mẫu “Mẫu QA” và lưu; áp nhiều tuần do test kiểm |
| 07.7 | Logic | Lọc món theo thời gian/loại trừ do test kiểm |
| 07.8 | Logic | Biểu mẫu giá hiển thị; lưu giá do test kiểm |
| 07.9 | Một phần | Dòng dự toán tách biết giá/chưa có giá hiển thị; tính giá do test kiểm |
| 07.10 | Một phần | Nhóm “Chưa phân khu” đứng cuối; lưu khu vực do test kiểm |
| 07.11 | GUI | Chốt mua tạo nháp; điền 150.000 ₫, ghi vào Sổ Thu Chi tạo giao dịch thật. Hủy nháp có nút, đường hủy do test kiểm |
| 07.12 | GUI | Nấu Phở gà trừ Gà 1000→200 g (4 lượt trừ); hoàn tác khôi phục 1000 g |

### 08 · Hộp tiện ích

| ID | Mức | Bằng chứng |
|---|---|---|
| 08.1 | GUI | `(2+3)*4` = 20; toàn kho không có `eval(` |
| 08.2 | GUI+Logic | 2 km = 2.000 m; nhiệt độ do test kiểm |
| 08.3 | GUI | 01/01/2024→01/03/2024: 60 ngày (0 năm 2 tháng 0 ngày) |
| 08.4 | GUI+Logic | 09:36 TP.HCM → 02:36 UTC; DST do test kiểm |
| 08.5 | GUI | Ghi vòng hiển thị thời gian vòng và tổng |
| 08.6 | GUI | Thêm bộ đếm tới 23:59, còn nguyên sau tải lại |
| 08.7 | GUI | Đoạn mẫu: 11 từ, 46 ký tự/grapheme, đọc ~1 phút |
| 08.8 | Một phần | Chạy làm sạch cho kết quả; tùy chọn gom/bỏ/trùng do test kiểm |
| 08.9 | GUI | Diff hiện “− dòng hai / + dòng ba” |
| 08.10 | GUI+Logic | Định dạng JSON thụt 2; sắp xếp khóa/lỗi JSON do test kiểm |
| 08.11 | GUI | Tải `icons/icon-192.png` cục bộ, xử lý 192×192 4 KB→5 KB kèm liên kết tải blob |
| 08.12 | GUI | 6 tên chia 2 nhóm, mỗi nhóm 3 người |

### 09 · Kết nối các ứng dụng

| ID | Mức | Bằng chứng |
|---|---|---|
| 09.1 | GUI | Tìm “Phở”/“Lương” ra kết quả đúng loại, giao dịch không kèm số tiền |
| 09.2 | GUI | Kết quả mở `#recipe-r1-hlak` (Thực Đơn); `#note-…` (Ghi chú) ở phiên trước |
| 09.3 | GUI | `javascript:` bị từ chối; URL/văn bản lưu vào khay |
| 09.4 | GUI | Chuyển thành ghi chú và nhiệm vụ, có `convertedNoteId`/`convertedTaskId` |
| 09.5 | GUI | Quy trình học tạo 2 việc + 1 ghi chú checklist |
| 09.6 | GUI (Edge) | Chế độ tập trung ghép đồng hồ với ghi chú, bật/tắt được |
| 09.7 | GUI | Tạo việc “Ôn 4 thẻ đến hạn”; 0 thẻ thì báo không có thẻ đến hạn |
| 09.8 | GUI | Kho đủ thì báo không cần tạo; thiếu Gà thì tạo “Đi chợ: Gà” đúng ngày chọn |
| 09.9 | Một phần | Thêm luật, chạy kiểm tra ghi `processedEvents`; nhánh tạo việc khi đủ ngưỡng do test kiểm |
| 09.10 | GUI | Xem trước báo đúng “0 thẻ đến hạn”, không sửa dữ liệu |
| 09.11 | Một phần | Khung nhật ký hiển thị; chống phát lại qua `processedEvents` đã ghi |
| 09.12 | GUI | Báo cáo tuần đủ app; tiền chỉ hiện khi tick tùy chọn; nút In bật sau khi tạo (bản in chưa kiểm hình thức ở đợt này) |

### 10 · Ngoại tuyến và dữ liệu

| ID | Mức | Bằng chứng |
|---|---|---|
| 10.1 | GUI | Manifest hợp lệ (3 biểu tượng, standalone); precache 67 mục |
| 10.2 | GUI | Dừng server thật: trang chủ mở từ cache; app con chuyển về trang chủ đã cache |
| 10.3 | GUI | Dòng trạng thái “Đang trực tuyến” + ghi chú phạm vi ở Trung tâm dữ liệu |
| 10.4 | GUI | Nâng `CACHE_VERSION` v1→v2: banner “Đã có phiên bản mới — Cập nhật ngay”, bấm cập nhật kích hoạt SW mới |
| 10.5 | GUI | Tải tệp sao lưu 21.968 byte, `version: 1`, 12 module |
| 10.6 | GUI | 12 ô chọn module, tệp xuất gồm đúng các module đã chọn |
| 10.7 | GUI | Xem trước nhập liệt kê từng module: hợp lệ, số bản ghi, mới/trùng ID |
| 10.8 | GUI+Logic | Gộp theo ID nhập xong 9 module; thắng theo dấu thời gian do test kiểm |
| 10.9 | Logic | Rollback khi nhập lỗi giữa chừng có trong mã + test `backup.test.cjs`; chưa ép lỗi từ GUI |
| 10.10 | GUI | Bảng dung lượng/số bản ghi từng module, tổng 10,7 KB lúc kiểm |
| 10.11 | GUI | Xóa ghi chú sinh mục thùng rác dùng chung; Khôi phục ở Trung tâm dữ liệu đưa ghi chú trở lại |
| 10.12 | GUI | Module hỏng bị phân loại “Hỏng: không đọc được JSON”, tải được tệp bản gốc |

## Phần chưa chạy được (ghi rõ, không tính là đã kiểm chứng)

- Kéo thả chuột HTML5 (widget trang chủ, thẻ Kanban): công cụ kéo tổng hợp báo lỗi xác minh đích; đường nút bấm/bàn phím tương ứng đã kiểm GUI.
- Bản in của báo cáo tuần (09.12): nút In bật đúng trạng thái; chưa kiểm bản xem trước khi in.
- Ép lỗi giữa chừng khi nhập sao lưu (10.9): chỉ kiểm qua test Node.
- Luật tạo việc khi đủ ngưỡng thẻ đến hạn (09.9): hồ sơ thử có 0 thẻ lúc chạy luật; nhánh tạo việc do test Node kiểm.
- Chu kỳ tự chuyển của bộ đếm nghỉ mắt (05.7): cần chờ đủ 20 phút làm việc.
- Banner khôi phục nháp Ghi chú (04.3), cảnh báo lô hết hạn (07.2), sắp xếp khóa/loại JSON sai (08.10): kiểm qua test Node.
- Đồng bộ trực tiếp danh sách việc giữa hai tab Nhịp Học: hiện chỉ đồng bộ qua tải lại (trang chủ đồng bộ trực tiếp qua `storage`). Đây là giới hạn đã biết, không mất dữ liệu khi một tab lưu trước tab kia tải lại.
- Màn hình 360px/1440px thiết bị thật: chỉ kiểm 880px (khung trình duyệt trong app) — không tràn ngang; chưa mô phỏng 360/1440.

## Lỗi còn lại (không chặn phát hành)

1. Chẩn đoán module trang chủ khi hỏng prefs chỉ hiện “5 B · 0 bản ghi”, chưa gắn nhãn “Hỏng” như các module khác (dòng `tien-ich` có nhãn đầy đủ). Trang chủ vẫn mở bằng mặc định an toàn.
2. Kéo thả HTML5 chưa được kiểm chứng bằng tự động hóa trong đợt này (xem trên); chức năng có đường thay thế bằng nút bấm/bàn phím đã kiểm.
3. Nhịp Học không tự tải lại danh sách khi tab khác ghi (xem trên).

## Bổ sung 25/12/2026 — nâng cấp UI/UX (Impeccable) và mở rộng tính năng

- Audit bằng Impeccable detector trên 9 trang: 112 phát hiện → sau khi sửa còn 9 (toàn bộ là lựa chọn bản sắc có chủ đích: nền giấy kem, lưới kẻ ô GPA, lưới giờ lịch tuần, serif nghiêng trang chủ, nhãn lặp trong thẻ đồng hồ).
- Đã sửa: tương phản chữ nút chính/placeholder đạt ≥4.5:1; chữ chức năng tối thiểu 12px; bóng cứng → bóng mềm; bậc tiêu đề rõ hơn (trang chủ h2 24px/h3 18px, Nhịp Học và Sổ Thu Chi tiêu đề mục 22–24px); điều hướng `.suite` một hàng cuộn ngang, vùng chạm tối thiểu 40px, focus-visible và màu chọn văn bản toàn cục; Sổ Thu Chi đưa tổng quan tháng lên đầu lưới; Thực Đơn đưa lịch tuần lên trước biểu mẫu trên màn hẹp; bỏ viềnstripe giả ở thẻ đang lật/ghi chú đang chọn; ảnh xem trước thiếu `src`.
- Mở rộng: nghỉ mắt 20–20–20 lưu bền qua reload kèm tua chu kỳ (`advanceEyeSession`); dòng tiền 6 tháng thành cặp cột thu/chi; Ghi chú hiện số từ/ký tự khi soạn; Máy tính lưu lịch sử 8 biểu thức. Test: 109/109 đạt. SW cache v3.
- Kiểm thử thật trên Vercel phát hiện thêm một lỗi có sẵn từ đợt 05: `renderJournal` ở Thói Quen gọi `fmtTime` không tồn tại, làm khởi tạo dừng giữa chừng (các khối sau nhật ký không vẽ ở lần tải đầu, nghỉ mắt không khôi phục được). Đã bổ sung `fmtTime` và phòng thủ lệch phiên bản lõi/giao diện; kiểm lại trên Vercel: console sạch ở cả 9 trang, nghỉ mắt chạy tiếp đúng sau reload, lịch sử máy tính còn nguyên sau reload.
- Kết quả kiểm GUI trên Vercel (goc-nho-ochre.vercel.app): trang chủ, Nhịp Học (đồng hồ chạy), Thẻ Nhớ (lật thẻ), Sổ Thu Chi (tổng quan lên đầu, ghi khoản 50.000 ₫ trước đó), Thực Đơn (lịch tuần lên đầu), Thói Quen (nghỉ mắt bền), Hộp Tiện Ích (lịch sử biểu thức) — 0 lỗi console ở lần tải mới trên cả 9 trang.

## Kết luận

- **Không có lỗi chặn phát hành.** Ba lỗi phát hiện trong đợt QA (ghi nháp Thực Đơn vào Sổ, thông báo thi thử ẩn, favicon 404) đã sửa và kiểm lại trên GUI.
- 106/106 test logic đạt; các luồng GUI chính của đợt 03–10 đã được thao tác thật và đối chiếu số liệu lưu trữ.
- Chạy `13-RELEASE` nằm ngoài phạm vi đợt này theo chỉ đạo; không commit/push/deploy.
