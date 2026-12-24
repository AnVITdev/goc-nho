# Tiến độ MIX

## Đợt 01 — Trung tâm ứng dụng
- Nhóm A (đã kiểm chứng): mở rộng `dashboard.js` đủ 5 app qua `normalizeState` + API thật của từng core; Sổ Thu Chi chỉ trả tiền khi `showMoney=true`; thêm registry `TOOLS`, `HOME_PREFS_KEY = goc-nho-home/v1`, `normalizeHomePrefs`.
  - Test: `node --test tests/dashboard.test.cjs` — 19/19 đạt (gồm che tiền, core giả lập, prefs lọc dữ liệu hỏng). Kiểm tra trình duyệt kiểu `vm` cho 2 app đầu vẫn đạt.
- Nhóm B (đã kiểm chứng GUI): trang chủ mới `index.html` + `home.js` + CSS trong `suite.css` — widget 5 app, thư viện nhóm/tìm kiếm, ghim, gần đây, ⌘K, điều hướng, ẩn/sắp xếp widget (nút + kéo), chủ đề, bố cục, tạo nhanh, riêng tư; `quick-create.js` cho 5 app con.
  - Đã kiểm: `node --check` các JS mới đạt; mọi `src/href` cục bộ tồn tại; hồi quy dashboard 19/19. Trên Edge hồ sơ tạm qua HTTP: ẩn widget Sổ Thu Chi còn nguyên sau reload; đổi thứ tự widget bằng nút; tạo thẻ từ trang chủ qua tạo nhanh (mở đúng biểu mẫu, thẻ mới +1), Back về và widget cập nhật sau reload.
  - Chưa kiểm GUI: hai tab đồng bộ `storage`, storage lỗi ở trang chủ, kéo-thả widget (nút thay thế đã kiểm), ⌘K bằng phím (nút mở có sẵn). Không lộ tiền khi ẩn có test Node ở tầng dashboard (mặc định `masked`, không trả số tiền vào kết quả/DOM).

## Đợt 02 — Kế hoạch và lịch
- Nhóm A (đã kiểm chứng): mở rộng `nhip-hoc/assets/js/core.js` — trường kế hoạch trên việc (dự án, việc con, ưu tiên, hạn, lịch có giờ, lặp hằng ngày/tuần, ngoại lệ skipped/moved/done), `projects` trong cùng khóa `nhip-hoc/v1`, hàm thuần `expandOccurrences`, `withOccurrenceException`, `occurrenceConflicts`, `minutesForTaskDay`/`taskMinutes`, `subtaskProgress`, `inboxTasks`, `mondayOf`/`weekDays`, `validateProject`, `toICS` (tiếng Việt, gấp dòng UTF-8).
  - Test: `node --test tests/nhip-planner.test.cjs tests/dashboard.test.cjs` — 28/28 đạt.
- Nhóm B (đã kiểm chứng GUI): giao diện kế hoạch trong Nhịp Học (`index.html`, `app.js`, CSS) — hộp thư, dự án, việc con, kanban, lịch tháng/tuần, thời khóa biểu học kỳ, cảnh báo trùng, xuất ICS, học ngay và trả phút đã học.
  - Đã kiểm trên Edge hồ sơ tạm: tạo môn Thứ 2 hằng tuần 09:00–10:30 đến 11/01/2027; lịch tháng/tuần hiện đúng các lần; bỏ qua tuần 28/12; dời 04/01 → 06/01; xếp việc 09:30–10:00 hiện cảnh báo trùng; Học ngay gắn việc vào đồng hồ, chạy phiên 1 phút, chi tiết ngày hiện “Đã học 1 phút”, widget trang chủ lên 51 phút; xuất ICS đúng 3 sự kiện (đã đọc tệp, xoá tệp tạm); tạo dự án; thêm việc con và đánh dấu 1/1 (100%); Kanban chuyển thẻ sang “Đang làm” bằng nút. Ngoại lệ còn nguyên sau reload.
  - Chưa kiểm GUI: kéo-thả thẻ Kanban (nút chuyển cột đã kiểm), chip quá hạn theo hạn chót (có logic + test core cho trường hạn).

## Đợt 03–10: chưa bắt đầu.
- Bước tiếp: đọc `MIX/03-study.txt` và thực thi đợt 03.
