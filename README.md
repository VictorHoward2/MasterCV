# MasterCV (HTML/CSS + JSON)

Nguồn dữ liệu duy nhất là `data/master-cv.json`. Script `scripts/build.mjs` (Node.js thuần, không cần `npm install`) sẽ:
1. Build ra `index.html` tự chứa CSS — mở mượt trên **điện thoại** (responsive, không cần zoom), **máy tính**, hỗ trợ **Dark Mode** theo hệ thống và đăng thẳng lên **GitHub Pages**.
2. Xuất ra file PDF chuẩn **A4 / ATS** (nền trắng sắc nét, copy text mượt) tại `dist/` bằng Chrome/Edge headless.

## Cấu trúc thư mục

```text
MasterCV/
├── data/
│   └── master-cv.json     # Dữ liệu Master CV duy nhất (chỉnh sửa ở đây)
├── templates/
│   └── styles.css         # Giao diện Responsive + Dark Mode + Print A4
├── scripts/
│   └── build.mjs          # Build index.html + xuất PDF + chụp ảnh preview
├── dist/
│   └── CV_*.pdf           # File PDF nộp đơn
└── index.html             # Trang web tĩnh (GitHub Pages)
```

## Cách sử dụng

Build lại HTML và xuất PDF:

```powershell
node scripts/build.mjs
```

Build kèm ảnh chụp kiểm tra Desktop & Mobile:

```powershell
node scripts/build.mjs --screenshots
```

Tạo một bản CV riêng cho từng JD (ví dụ lưu tại `data/variants/backend.json`):

```powershell
node scripts/build.mjs --input data/variants/backend.json --html-out dist/backend.html --pdf-out dist/CV_Backend.pdf
```

## Xem trên điện thoại & máy tính (GitHub Pages)

1. Tạo một repo trên GitHub và push thư mục này lên nhánh `main`.
2. Vào **Settings → Pages → Build and deployment → Deploy from a branch**, chọn `main` / `/ (root)`.
3. Sau ~1 phút bạn sẽ có link `https://<username>.github.io/<repo>/` xem mượt trên cả điện thoại lẫn máy tính, kèm nút **Tải PDF**.
4. File PDF trong `dist/` cũng xem/tải trực tiếp được qua app GitHub hoặc đồng bộ lên Google Drive.
