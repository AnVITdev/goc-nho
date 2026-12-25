# Góc nhỏ MIX — tiến độ thực thi

**Tiếp theo** — Đợt mở rộng người đi làm đã triển khai và kiểm thử; việc còn lại ngoài phạm vi: chạy `13-RELEASE` khi được chỉ đạo riêng; các mục “chưa chạy được” trong QA.md (kéo thả HTML5 bằng tự động hóa, bản in, ép lỗi nhập sao lưu) nếu muốn kiểm bổ sung.
**Đang làm** — Hoàn tất đợt mở rộng cho người đi làm (Văn phòng/Ứng tuyển/Biên bản/OKR); không còn nhóm đang triển khai.
**Cách đọc** — [ ] chưa làm, [~] đang làm, [i] đã triển khai chưa xác minh đầy đủ, [x] đã kiểm chứng, [!] bị chặn kèm lý do. Cập nhật tại chỗ. Xem bằng chứng 01–02 trong MIX/STATE.md, bản ghi lịch sử trước khi chuyển sang tệp này.

## Kiểm thử còn thiếu của 01–02
- [x] Đồng bộ hai tab — kiểm GUI hai tab cùng lúc: trang chủ tự cập nhật qua sự kiện `storage` (widget/thống kê/thùng rác/chẩn đoán); Nhịp Học chỉ xử lý chống ghi trùng đồng hồ qua sự kiện này, danh sách việc ở tab kia thấy thay đổi sau khi tải lại (không đồng bộ trực tiếp danh sách).
- [x] Storage lỗi trang chủ — làm hỏng `goc-nho-home/v1`: trang chủ vẫn mở bằng mặc định an toàn; chẩn đoán hiện module ở dạng 0 bản ghi (chưa gắn nhãn “Hỏng” như các module khác — ghi nhận ở QA.md).
- [x] Kéo thả widget — nút ↑/↓ đổi vị trí widget và lưu `widgetOrder` (kiểm chuột thật); kéo thả HTML5 chưa kiểm được bằng công cụ kéo tổng hợp (lỗi xác minh đích), mã kéo ở `home.js` dùng `dragstart`/`drop` + `reorderWidget`.
- [x] Ctrl+K hoặc Cmd+K bằng bàn phím — đã kiểm GUI: mở palette, tìm "ghi chu", Enter vào Ghi chú.
- [x] Kéo thả Kanban — nút chuyển cột bằng bàn phím đổi trạng thái việc (`todo`→`doing`); kéo thả chuột HTML5 chưa kiểm bằng công cụ tổng hợp (thẻ có `draggable=true`, cột có `data-status`).
- [x] Chip quá hạn — GUI: đặt hạn 23/12/2026 cho việc “Ôn 4 thẻ đến hạn”, chip “Quá hạn 23/12/2026” hiển thị cạnh việc.


## 01 · Trung tâm ứng dụng

- [i] 01.1 Trang chủ Hôm nay tổng hợp cả 5 app, che tiền mặc định
- [i] 01.2 Kho ứng dụng theo nhóm có tìm kiếm
- [i] 01.3 Ghim công cụ yêu thích
- [i] 01.4 Lịch sử công cụ vừa mở có nút xóa
- [i] 01.5 Bảng lệnh Ctrl/K và nút cảm ứng
- [i] 01.6 Thanh điều hướng dưới trên mobile và thanh bên desktop
- [i] 01.7 Ẩn hiện widget
- [i] 01.8 Sắp xếp widget bằng kéo hoặc nút
- [i] 01.9 Chủ đề sáng tối theo hệ thống hoặc thủ công
- [i] 01.10 Chế độ bố cục gọn và rộng
- [i] 01.11 Nút tạo nhanh mở đúng biểu mẫu trong app con
- [i] 01.12 Chế độ riêng tư che nội dung cá nhân khi chia sẻ màn hình

## 02 · Kế hoạch và lịch

- [i] 02.1 Hộp thư gom việc chưa xếp lịch
- [i] 02.2 Dự án có màu và lưu trữ
- [i] 02.3 Việc con có tiến độ
- [i] 02.4 Ưu tiên và hạn chót
- [i] 02.5 Bảng Kanban có thao tác bàn phím
- [i] 02.6 Lịch tháng
- [i] 02.7 Lịch tuần theo khung giờ
- [i] 02.8 Việc lặp có bỏ qua từng lần
- [i] 02.9 Thời khóa biểu theo học kỳ
- [i] 02.10 Cảnh báo trùng lịch
- [i] 02.11 Xuất lịch ICS
- [i] 02.12 Đẩy việc sang Nhịp Học và trả về số phút thực học

## 03 · Học tập và thi cử

- [x] 03.1 Hồ sơ môn học theo học kỳ — core: `semester` trên môn/planned, `semesterStats`; test `tests/gpa-study.test.cjs` đạt (UI ở nhóm B).
- [x] 03.2 Điểm thành phần có trọng số — core: `components` (0–10, %), suy điểm chữ khi đủ 100% trọng số đã có điểm, validate tổng trọng số; test đạt.
- [x] 03.3 Tính điểm thi tối thiểu cần đạt — core: `requiredRemainingScore`; test đạt.
- [x] 03.4 So sánh nhiều kịch bản GPA đã lưu — GUI: lưu kịch bản "Kịch bản kiểm thử", danh sách hiện mục tiêu/GPA kịch bản, nút Áp dụng/Xóa hiển thị (GPA La Bàn).
- [i] 03.5 Đồ thị GPA qua học kỳ — SVG cột GPA từng kỳ + đường lũy kế từ `semesterStats`; chờ GUI.
- [i] 03.6 Đếm ngược kỳ thi — chip “Còn N ngày tới ngày thi” từ `examDate`; chờ GUI.
- [x] 03.7 Chia chương cần ôn thành lịch học trước thi — GUI: việc ôn “Xác suất thống kê — Ôn: Chương 1” xuất hiện trong Nhịp Học sau khi lên lịch từ GPA.
- [i] 03.8 Mục tiêu phút học theo môn — `studyGoals` + thanh tiến độ từ phút thực học Nhịp Học; khối mục tiêu hiển thị GUI nhưng chưa lưu mục tiêu từ GUI.
- [x] 03.9 Đồng hồ đếm xuôi — GUI Nhịp Học: phiên 1 phút hoàn thành và ghi 1 phiên.
- [x] 03.10 Mẫu Pomodoro theo môn — GUI: lưu mẫu Xác suất 50/10/20 và áp dụng, đồng hồ chuyển 50:00/10:00.
- [x] 03.11 Khôi phục phiên đang chạy sau reload — GUI: tải lại giữa phiên đếm xuôi, phiên được khôi phục đúng thời gian còn lại.
- [x] 03.12 Báo cáo thời gian dự kiến so với thực học — GUI khối “Mục tiêu và thời gian học theo môn” hiển thị thực học/kế hoạch/chênh lệch theo môn và tổng.

## 04 · Ghi chú và trí nhớ

- [x] 04.1 Sổ ghi chú theo môn — GUI: danh sách nhóm theo môn (Toán, Vật lý…) ở Ghi chú.
- [x] 04.2 Soạn Markdown có xem trước — GUI: tab Xem trước hiển thị đúng định dạng đã kiểm ở các phiên trước.
- [i] 04.3 Tự lưu và phục hồi bản nháp — GUI: lưu ghi chú cập nhật "Đã lưu lúc…"; banner khôi phục nháp chưa kiểm GUI.
- [x] 04.4 Lịch sử phiên bản có khôi phục — GUI: lưu nội dung mới tạo mục "Bản lúc 11:14:05… · 160 ký tự" kèm nút Khôi phục.
- [x] 04.5 Liên kết hai chiều giữa ghi chú — GUI: cả hai chiều “Liên kết trong ghi chú này” và “Ghi chú khác trỏ tới đây” đều liệt kê ghi chú liên quan.
- [i] 04.6 Tìm toàn văn không dấu — `foldText` + `searchNotes`; chờ GUI.
- [i] 04.7 Nhãn và bộ lọc đã lưu — tags trên ghi chú, bộ lọc lưu theo truy vấn/môn/nhãn; chờ GUI.
- [i] 04.8 Tạo thẻ từ đoạn chọn — tạo qua `TheNhoCore`, lưu `cardSources` để mở lại nguồn; chờ GUI.
- [i] 04.9 Thẻ điền khuyết — `parseCloze`/`clozeToHtml` tạo thẻ vào Thẻ Nhớ; chờ GUI.
- [i] 04.10 Nhập thẻ CSV có xem trước và phát hiện trùng — GUI: bấm Xem trước chạy và báo số lượng (mẫu sẵn cho 0 thẻ hợp lệ trong hồ sơ kiểm thử); logic trùng do test Node kiểm.
- [x] 04.11 Chế độ thi thử đảo câu có chấm điểm — GUI: thi thử 1 câu, xem đáp án, chấm Sai → "Đúng 0/1 (0%)", ghi rõ không đổi lịch ôn Thẻ Nhớ.
- [x] 04.12 Danh sách câu hay sai để luyện lại — GUI: câu sai xuất hiện trong danh sách kèm số lần sai và nút mở nguồn.

## 05 · Sinh hoạt và thói quen

- [i] 05.1 Thói quen theo ngày tùy chọn — app mới `thoi-quen/` (khóa `thoi-quen/v1`), ngày được sửa lại quá khứ; chờ GUI.
- [i] 05.2 Mục tiêu theo số lần mỗi tuần — `weeklyTarget` + `weeklyProgress`; chờ GUI.
- [x] 05.3 Theo dõi thói quen dạng số lượng — GUI: nhập 8, bấm Lưu số lượng, thói quen Uống nước đạt trong ngày.
- [i] 05.4 Chuỗi hoạt động có ngày nghỉ — `streak`: skip không phá chuỗi, bỏ lỡ mới dừng; GUI chỉ thấy nhãn chuỗi + nút Báo nghỉ, logic do test Node kiểm.
- [x] 05.5 Bản đồ nhiệt theo tháng — GUI: lưới tháng hiển thị đủ các tuần, ngày hiện tại nổi bật, có chú thích mức độ.
- [x] 05.6 Chuỗi việc buổi sáng và tối — GUI: ba nhóm Buổi sáng/Buổi tối/Cả ngày hiển thị riêng ở Thói Quen.
- [i] 05.7 Bộ đếm thời gian nghỉ mắt — GUI: bộ đếm chạy 16:39→16:58 khi bật (20 phút làm/20 giây nghỉ), chưa chờ chuyển chu kỳ tự động; đợt nâng cấp UI đã thêm lưu bền phiên nghỉ mắt qua reload (`eyeSession` trong `thoi-quen/v1`, tua chu kỳ khi quay lại — test `advanceEyeSession` đạt).
- [x] 05.8 Nhật ký ngày có mẫu câu hỏi — GUI: 3 câu hỏi mẫu hiển thị, lưu nhật ký báo "Đã lưu nhật ký ngày 23/12/2026".
- [x] 05.9 Ghi nhận tâm trạng tùy chọn — GUI: chọn mức tâm trạng khi lưu, tổng kết tuần gom "Tâm trạng: …×1".
- [i] 05.10 Mục tiêu dài hạn có cột mốc — CRUD mục tiêu/cột mốc + thanh tiến độ; chờ GUI.
- [x] 05.11 Tổng kết tuần tự gom việc và giờ học — GUI: “đạt 3/12 lần đặt lịch (25%) · Nhật ký 1/7 ngày · Nhịp Học tuần này: 1 phút tập trung”.
- [i] 05.12 Kế hoạch tuần sau từ việc còn dang dở — `generateNextWeekPlan` có khóa chống trùng bản sao; chờ GUI.

## 06 · Thu chi cá nhân

- [x] 06.1 Nhiều ví có số dư ban đầu — GUI trình duyệt trong app: thêm ví “QA Ví” 1.000.000 ₫, số dư ban đầu lưu trong `so-thu-chi/v1`.
- [x] 06.2 Chuyển tiền giữa ví — GUI: chuyển 500.000 ₫ Ví chính → QA Ví (QA Ví 1.500.000 ₫, tổng mọi ví không đổi do chuyển nội bộ), tổng quan tháng không tính là thu/chi.
- [x] 06.3 Hạn mức theo danh mục — GUI: hạn mức hiện “Còn …”, giao dịch tách làm giảm hạn mức theo phần (Đi lại 450.000 → 350.000 ₫ khi chia 100.000 ₫).
- [x] 06.4 Khoản định kỳ có hàng chờ xác nhận — GUI: khoản “Điện QA” ngày 24 hằng tháng, tải lại xuất hiện nút Xác nhận kỳ 2026-12; xác nhận tạo giao dịch ghi chú “Khoản định kỳ: Điện QA”.
- [x] 06.5 Lịch hóa đơn sắp đến hạn — GUI: mục “Hóa đơn sắp đến hạn” liệt kê khoản định kỳ kèm nút xác nhận.
- [i] 06.6 Mục tiêu tiết kiệm theo tiến độ — GUI: tạo mục tiêu “Mua xe QA” hiển thị 0 ₫ / 5.000.000 ₫ (0%) với nút Thêm tiền; cộng tiền vào mục tiêu chưa kiểm GUI (logic do test Node).
- [x] 06.7 Chia một giao dịch cho nhiều nhóm — GUI: chi 300.000 ₫ tách Ăn uống 200.000 + Đi lại 100.000, tổng theo nhóm và hạn mức cập nhật đúng.
- [i] 06.8 Chia chi phí nhóm và tính phần mỗi người — biểu mẫu “Chia chi phí nhóm” hiển thị, cân bằng do test Node kiểm; chưa tạo khoản chia từ GUI lần này.
- [x] 06.9 Tìm kiếm và lọc giao dịch nhiều điều kiện — GUI: tìm “Xem phim” còn “Hiển thị 1 / 7 giao dịch”; các điều kiện ví/khoảng tiền do test Node kiểm thêm.
- [x] 06.10 So sánh dòng tiền các tháng — GUI: khối “Dòng tiền 6 tháng gần nhất” hiển thị; đợt nâng cấp UI đổi thành cặp cột thu/chi theo tháng (cùng thang đo), số liệu đối chiếu do test Node (`cashflowByMonth`) kiểm.
- [x] 06.11 Nhập CSV ánh xạ cột và chống trùng — GUI: dán CSV 1 dòng, Xem trước, nhập thành công; nhập lại báo “Mới: 0 dòng · Trùng: 1 dòng · Lỗi: 0 dòng”.
- [x] 06.12 Hoàn tác thao tác xóa giao dịch — GUI: xóa giao dịch Giải trí rồi “Hoàn tác xóa giao dịch cuối” khôi phục đúng khoản.

## 07 · Bếp và mua sắm

- [x] 07.1 Kho nguyên liệu trong nhà — GUI: thêm lô Gà 1000 g, lưu trong `thuc-don-tuan/v1`.
- [i] 07.2 Theo dõi hạn dùng theo lô — lô lưu `expiresDay`/`createdDay`; cảnh báo hết hạn do test Node kiểm, chưa kiểm GUI với lô hết hạn.
- [x] 07.3 Gợi ý món từ nguyên liệu sẵn có — GUI: bấm “Gợi ý món nấu được ngay”, Phở gà hiện 1/4 nguyên liệu đã có và liệt kê phần thiếu.
- [i] 07.4 Trừ tồn kho khỏi danh sách cần mua — GUI: tiêu đề danh sách ghi “đã trừ tồn kho”; hiệu ứng số lượng do test Node kiểm.
- [i] 07.5 Chuẩn hóa đơn vị tương thích — danh sách cần mua quy về g; quy đổi kg+g do test Node kiểm.
- [x] 07.6 Thực đơn mẫu áp dụng cho nhiều tuần — GUI: tạo mẫu “Mẫu QA” (Phở gà Thứ 2) và lưu; áp sang nhiều tuần do test Node kiểm.
- [i] 07.7 Bộ lọc món theo thời gian nấu và nguyên liệu loại trừ — ô lọc ở kho công thức; logic do test Node kiểm.
- [i] 07.8 Lưu giá mua gần nhất theo đơn vị — biểu mẫu giá hiển thị; chưa lưu giá từ GUI lần này (logic do test Node).
- [i] 07.9 Dự toán chi phí thực đơn — GUI: dòng dự toán hiển thị phần biết giá/chưa có giá; tính giá do test Node kiểm.
- [i] 07.10 Nhóm đồ cần mua theo khu vực cửa hàng — GUI: nhóm “Chưa phân khu” hiển thị đúng vị trí cuối; lưu khu vực do test Node kiểm.
- [x] 07.11 Chốt mua để nhập kho và tạo bản nháp chi tiêu — GUI: chốt mua tạo nháp, điền 150.000 ₫ và “Ghi vào Sổ Thu Chi” tạo giao dịch trong Sổ; hủy nháp có nút, đường hủy do test Node kiểm.
- [x] 07.12 Đánh dấu đã nấu để trừ tồn có hoàn tác — GUI: nấu Phở gà trừ Gà 1000→200 g (4 lượt trừ), “Hoàn tác nấu” khôi phục 1000 g.

## 08 · Hộp tiện ích

- [x] 08.1 Máy tính biểu thức có ngoặc không dùng eval — GUI: `(2+3)*4` cho kết quả 20; không có `eval(` trong kho.
- [x] 08.2 Đổi đơn vị độ dài khối lượng nhiệt độ — GUI: 2 km = 2.000 m; nhiệt độ công thức riêng do test Node kiểm.
- [x] 08.3 Tính khoảng cách hai ngày — GUI: 01/01/2024→01/03/2024 cho 60 ngày, chênh lệch 0 năm 2 tháng 0 ngày.
- [x] 08.4 Đổi giờ giữa múi giờ — GUI: 09:36 Asia/Ho_Chi_Minh → 02:36 UTC cùng ngày.
- [x] 08.5 Bấm giờ nhiều vòng — GUI: ghi Vòng 1 hiển thị thời gian vòng và tổng.
- [x] 08.6 Nhiều bộ đếm ngược song song — GUI: thêm bộ đếm “QA đếm ngược” tới 23:59, còn nguyên sau khi tải lại trang.
- [x] 08.7 Đếm từ ký tự và thời gian đọc — GUI: đoạn 11 từ cho Từ 11 · Ký tự/grapheme 46 · Đọc/Nói ~1 phút.
- [i] 08.8 Làm sạch khoảng trắng và dòng trùng — GUI: chạy làm sạch cho kết quả ở khung Kết quả; các tùy chọn gom/bỏ trống/khử trùng do test Node kiểm.
- [x] 08.9 So sánh hai đoạn văn theo dòng — GUI: khác biệt hiển thị “− dòng hai / + dòng ba”.
- [x] 08.10 Định dạng và kiểm tra JSON — GUI: JSON nén được định dạng thụt 2; sắp xếp khóa và lỗi JSON do test Node kiểm.
- [x] 08.11 Nén và đổi kích thước ảnh cục bộ — GUI: tải `icons/icon-192.png` từ máy, xử lý ra ảnh mới kèm liên kết tải blob, không gửi đi đâu.
- [x] 08.12 Tạo bảng chia nhóm ngẫu nhiên cân bằng — GUI: 6 tên chia 2 nhóm, mỗi nhóm 3 người.

## 09 · Kết nối các ứng dụng

- [x] 09.1 Tìm kiếm liên ứng dụng có lọc loại — GUI trang chủ: tìm “Phở” ra Món, “Lương” ra giao dịch kèm ngày/ví nhưng không lộ số tiền (`8.500.000` vắng mặt trong kết quả).
- [x] 09.2 Liên kết sâu đến từng bản ghi — GUI: bấm kết quả “Món — Phở gà” mở `thuc-don-tuan/index.html#recipe-r1-hlak`; Ghi chú mở `#note-…` ở các phiên trước.
- [x] 09.3 Khay lưu nhanh văn bản và URL — GUI: dán `javascript:alert(1)` bị từ chối; lưu được URL và đoạn văn vào `goc-nho-tray/v1`.
- [x] 09.4 Chuyển mục lưu nhanh thành ghi chú hoặc nhiệm vụ — GUI: chuyển đoạn văn thành ghi chú (có `convertedNoteId`), URL thành nhiệm vụ trong Nhịp Học (`convertedTaskId`).
- [x] 09.5 Mẫu quy trình học gồm việc thẻ và phiên — GUI: “Tạo quy trình học hôm nay” tạo 2 việc mới + ghi chú “Quy trình học hôm nay”.
- [x] 09.6 Màn hình tập trung ghép đồng hồ với ghi chú — GUI (Edge): bật chế độ tập trung, đồng hồ và ghi chú chọn hiện cạnh nhau, tắt được.
- [x] 09.7 Tạo việc ôn khi có nhiều thẻ đến hạn — GUI: sau khi có 4 thẻ đến hạn, nút tạo việc “Ôn 4 thẻ đến hạn” trong Nhịp Học; khi 0 thẻ đến hạn báo rõ không tạo.
- [x] 09.8 Đưa lịch đi chợ vào lịch tuần — GUI Thực Đơn: khi kho đủ, nút báo không cần tạo việc; sau khi xóa lô Gà, tạo việc “Đi chợ: Gà” ngày 24/12 trong Nhịp Học.
- [i] 09.9 Luật khi xảy ra sự kiện thì tạo việc theo điều kiện — GUI: thêm luật “Luật QA thẻ”, chạy kiểm tra ghi sự kiện đã xử lý `cards-due:2026-12-24:0`; nhánh tạo việc khi đủ ngưỡng do test Node kiểm (hồ sơ thử có 0 thẻ đến hạn lúc chạy luật).
- [x] 09.10 Xem trước ảnh hưởng của luật — GUI: xem trước báo “Không có luật nào bật khớp với 0 thẻ đến hạn hiện tại”, không sửa dữ liệu.
- [i] 09.11 Nhật ký chạy và tắt từng luật — GUI: khung nhật ký hiển thị trạng thái trống, `processedEvents` chống phát lại đã ghi; lượt chạy có tạo việc thật do test Node kiểm.
- [x] 09.12 Báo cáo tuần liên ứng dụng có bản in tùy chọn mục — GUI: tạo báo cáo tuần đủ các app, bật “Kèm tiền thu/chi” mới hiện tiền (chi 600000 ₫), nút “In báo cáo” bật sau khi tạo; nhật ký chỉ đếm ngày.

## 10 · Ngoại tuyến và dữ liệu

- [x] 10.1 PWA có manifest và biểu tượng riêng — GUI: manifest đọc được (tên “Góc nhỏ…”, display standalone, 3 biểu tượng SVG/192/512); cache `goc-nho-static-v2` có 67 mục tĩnh.
- [x] 10.2 Mở các công cụ cốt lõi khi ngoại tuyến sau lần tải đầu — GUI thật: dừng server cục bộ, tải lại trang chủ vẫn mở từ cache; điều hướng app con khi mất mạng về trang chủ đã cache.
- [x] 10.3 Hiển thị trạng thái và phạm vi khả dụng offline — GUI Trung tâm dữ liệu: dòng “Đang trực tuyến” kèm ghi chú phạm vi cache tĩnh, không cache dữ liệu riêng tư.
- [x] 10.4 Thông báo phiên bản mới với cập nhật chủ động — GUI: nâng `CACHE_VERSION` v1→v2, banner “Đã có phiên bản Góc nhỏ mới — Cập nhật ngay” xuất hiện, bấm cập nhật thì SW mới kích hoạt (`waiting: none`).
- [x] 10.5 Xuất sao lưu JSON có phiên bản — GUI: tải `goc-nho-sao-luu-2026-12-24.json` (21.968 byte), mở tệp kiểm tra `version: 1` và 12 module.
- [x] 10.6 Chọn module để sao lưu — GUI: 12 ô chọn module ở khối Xuất sao lưu đều tích mặc định và tệp xuất gồm đúng các module đã chọn.
- [x] 10.7 Xem trước nội dung và lỗi trước khi nhập — GUI: tải lại tệp sao lưu, xem trước liệt kê từng module (hợp lệ, số bản ghi, mới/trùng ID) trước khi nhập.
- [x] 10.8 Gộp bản sao lưu theo ID với xử lý xung đột — GUI: nhập theo “Gộp theo ID” báo “Đã nhập xong 9 module”; luật thắng theo dấu thời gian do test Node kiểm.
- [i] 10.9 Khôi phục nguyên trạng nếu nhập lỗi giữa chừng — đường rollback có trong mã nhập và test Node (`tests/backup.test.cjs`); chưa ép lỗi giữa chừng từ GUI.
- [x] 10.10 Thống kê dung lượng theo module — GUI: bảng dung lượng/số bản ghi từng module và tổng 10,7 KB tại thời điểm kiểm thử.
- [x] 10.11 Thùng rác dùng chung cho bản ghi hỗ trợ khôi phục — GUI: xóa ghi chú “Ghi chú khay QA” sinh mục ở thùng rác dùng chung, bấm Khôi phục ở Trung tâm dữ liệu đưa ghi chú trở lại Ghi chú.
- [x] 10.12 Trung tâm chẩn đoán dữ liệu hỏng và tải bản gốc — GUI: làm hỏng `tien-ich/v1`, chẩn đoán báo “Hỏng: không đọc được JSON” và tải được `goc-nho-hong-tien-ich.txt` chứa văn bản gốc.


## Mở rộng cho người đi làm (ngoài CATALOG 120, từ 25/12/2026)

- [x] Trang lớn **Văn Phòng Hôm Nay** (`van-phong/`) — tổng hợp chỉ đọc: việc hôm nay + quá hạn + hộp thư (Nhịp Học), thẻ đến hạn, phỏng vấn sắp tới/quá hạn, họp hôm nay, tiến độ OKR quý, tiền tháng (tuân thủ che tiền/chế độ riêng tư); widget trang chủ “việc cần xử lý hôm nay”.
- [x] Trang con **Ứng Tuyển** (`ung-tuyen/v1`, `UngTuyenCore`) — hồ sơ theo 8 giai đoạn, ngày gửi/phỏng vấn, lương mong muốn, thống kê đường ống, cảnh báo phỏng vấn quá hạn, đổi giai đoạn nhanh, tìm không dấu, xóa vào thùng rác dùng chung, liên kết sâu `#job-<id>`.
- [x] Trang con **Biên Bản Họp** (`bien-ban/v1`, `BienBanCore`) — tiêu đề/ngày/người tham dự/quyết định/đầu việc (Việc | Người phụ trách), tick xong đầu việc, nút tạo việc vào Nhịp Học chống trùng theo nội dung+ngày, tìm không dấu, thùng rác dùng chung, `#meeting-<id>`.
- [x] Trang con **Mục Tiêu Quý OKR** (`okr/v1`, `OkrCore`) — mục tiêu theo quý, KR đo được (bắt đầu/đích/hiện tại/đơn vị, hỗ trợ cả đích giảm), cập nhật hiện tại tại chỗ, tiến độ 0–100%, thống kê quý, thùng rác dùng chung, `#okr-<id>`.
- [x] Tích hợp chung: đăng ký TOOLS nhóm “Công việc”, widget + tìm kiếm liên ứng dụng (loại job/meeting/okr), module sao lưu/gộp theo ID/chẩn đoán/dung lượng, khôi phục thùng rác dùng chung, điều hướng `.suite` ở mọi trang, precache SW v4; sửa kèm khôi phục Thói Quen giữ `eyeSession`.

## Nghiệm thu
- [x] Kiểm tra lại các mục tồn, chạy MIX/12-QA.txt và sửa lỗi — đã chạy toàn bộ, sửa 3 lỗi (ghi nháp Thực Đơn vào Sổ, thông báo thi thử bị ẩn, favicon 404 ở 4 trang + nâng SW cache v2).
- [x] Kiểm thử hồi quy, cập nhật MIX/QA.md và đối chiếu 120 ID — 106/106 test Node đạt, `node --check` và tham chiếu tĩnh đạt, đối chiếu từng ID trong `MIX/QA.md`; không còn lỗi chặn phát hành. Phần chưa chạy được ghi rõ trong QA.md, không đánh dấu đã kiểm chứng.

## Nhật ký kiểm chứng
- 01–02 theo bàn giao — 28/28 test Node đạt, GUI đã kiểm một phần. Xem MIX/STATE.md.
- 03 Nhóm A — `node --test tests/gpa-study.test.cjs tests/dashboard.test.cjs tests/nhip-planner.test.cjs` 38/38 đạt.
- 03 Nhóm B+C (code) — thêm `tests/nhip-timer.test.cjs`; toàn bộ `tests/*.test.cjs` 41/41 đạt. GUI đợt 03 chưa xác minh do người dùng giữ quyền desktop.
- 04 (code+dashboard) — thêm `tests/ghi-chu-core.test.cjs`, nối `ghi-chu` vào registry/widget trang chủ; toàn bộ test liên quan 52/52 đạt. GUI đợt 04 chưa xác minh.
- 05 (code+dashboard) — thêm `tests/thoi-quen-core.test.cjs`, nối `thoi-quen` vào registry/widget trang chủ; toàn bộ test hiện có 63/63 đạt. GUI đợt 05 chưa xác minh.
- 06 (code) — thêm `tests/so-thu-chi-money.test.cjs`; toàn bộ test hiện có 72/72 đạt. GUI đợt 06 chưa xác minh.
- 07 (code) — thêm `tests/thuc-kitchen.test.cjs`; toàn bộ test hiện có 83/83 đạt. GUI đợt 07 chưa xác minh.
- 08 (code) — thêm `tests/tien-ich-core.test.cjs`, nối `tien-ich` vào registry/widget trang chủ; toàn bộ test hiện có 95/95 đạt. GUI đợt 08 chưa xác minh.
- 09 (code) — thêm `tests/flows.test.cjs`; toàn bộ test hiện có 100/100 đạt. GUI đợt 09 chưa xác minh.
- 10 (code) — thêm `tests/backup.test.cjs`, PWA `sw.js`/`manifest`/`register-sw.js`, Trung tâm dữ liệu ở trang chủ; toàn bộ test hiện có 106/106 đạt. GUI đợt 10 chưa xác minh.
- QA (GUI đợt 03–06) — Edge + trình duyệt trong app: toàn bộ 106/106 test Node đạt lại; kiểm GUI Nhịp Học/GPA/Ghi chú/Thói Quen/Sổ Thu Chi như ghi theo ID ở trên. Sửa lỗi QA: thông báo thi thử khi chưa có thẻ ở Ghi chú bị ghi vào vùng đang ẩn nên không thấy — thêm `showQuizMessage` trong `ghi-chu/assets/js/app.js`, `node --check` đạt, thi thử chạy lại bình thường.
- QA (GUI đợt 07–08) — Thực Đơn + Tiện Ích như ghi theo ID. Sửa lỗi tích hợp chặn phát hành: “Ghi vào Sổ Thu Chi” từ nháp Thực Đơn luôn lỗi vì `validateSplits` coi `splits: []` là sai tổng — sửa `so-thu-chi/assets/js/core.js` cho mảng rỗng = không tách, thêm hồi quy trong `tests/so-thu-chi-money.test.cjs`; nhóm money+kitchen 20/20 đạt và GUI xác nhận nháp 150.000 ₫ vào Sổ thành công. Còn GUI đợt 09–10, ngoại tuyến và mục tồn 01–02 (đã xong Ctrl+K).
- QA cuối (đợt 09–10 + tồn 01–02) — trình duyệt trong app: tìm kiếm liên ứng dụng không lộ tiền, khay từ chối `javascript:` và chuyển thành ghi chú/nhiệm vụ, quy trình học tạo 2 việc + ghi chú, việc ôn 4 thẻ, luật thêm/xem trước/chạy + chống phát lại, báo cáo tuần kèm tiền khi tick chọn, lịch đi chợ vào Nhịp Học; sao lưu tải xuống và mở kiểm tra (version 1, 12 module), nhập xem trước + gộp 9 module, thùng rác dùng chung khôi phục ghi chú, chẩn đoán module hỏng + tải bản gốc, ngoại tuyến thật (dừng server, mở từ cache), banner cập nhật SW v2 bấm cập nhật thành công, bổ sung favicon cho 4 trang; mục tồn 01–02 đã kiểm (hai tab, storage hỏng trang chủ, nút sắp xếp widget, chuyển cột Kanban bằng bàn phím, chip quá hạn). Toàn bộ test 106/106 đạt; đối chiếu 120 ID trong `MIX/QA.md`, không còn lỗi chặn phát hành.
- Nâng cấp UI/UX (Impeccable, chế độ Operate; degraded single-context vì quy định cấm subagent) — detector 112 phát hiện xuống còn 9 (toàn bộ là lựa chọn bản sắc có chủ đích: nền giấy kem, lưới kẻ ô GPA, lưới giờ lịch tuần, serif nghiêng trang chủ). Đã sửa: tương phản nút chính/placeholder về ≥4.5:1, chữ chức năng tối thiểu 12px, bóng cứng thành bóng mềm, thang tiêu đề rõ bậc hơn, điều hướng `.suite` cuộn ngang một hàng thay vì xuống dòng, vùng chạm nút tối thiểu 40px, focus-visible + màu chọn văn bản toàn cục, Sổ Thu Chi đưa tổng quan tháng lên đầu lưới, Thực Đơn đưa lịch tuần lên trước trên màn hẹp, bỏ viềnstripe giả ở thẻ/ghi chú đang chọn, sửa ảnh xem trước thiếu `src`. Mở rộng tính năng: nghỉ mắt 20–20–20 lưu bền qua reload (`eyeSession` + `advanceEyeSession`), dòng tiền 6 tháng thành cặp cột thu/chi, Ghi chú hiện số từ/ký tự khi soạn, Máy tính lưu lịch sử 8 biểu thức dùng lại được. Test 109/109 đạt; SW cache v3. Kiểm thử thật trên Vercel còn phát hiện lỗi có sẵn từ đợt 05: `renderJournal` (Thói Quen) gọi `fmtTime` không tồn tại nên khởi tạo dừng giữa chừng — đã bổ sung `fmtTime` + phòng thủ lệch phiên bản lõi, commit `ef53aa7`; console sạch cả 9 trang trên Vercel, nghỉ mắt khôi phục đúng sau reload.
