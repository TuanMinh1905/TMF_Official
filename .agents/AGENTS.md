# TMF Official — Agent Rules

## Du an
TMF (TuanMinh Fashion) — Website thuong mai dien tu thoi trang unisex phong cach Seoul Earth.
Monorepo voi npm workspaces: `packages/client` (React) va `packages/server` (Express).

## Sau moi task quan trong, thuc hien 4 viec:

### 1. Auto Push GitHub
- Commit message bang tieng Viet, KHONG icon/emoji
- Quy trinh: `git add .` → `git commit -m "mo ta tieng Viet"` → `git push`
- Vi du dung: `Hoan thanh giao dien trang chu`
- Vi du sai: `🎨 feat: homepage` ← KHONG lam the nay

### 2. Update Summary
- File: `docs/SUMMARY.md`
- Mo ta tong quan he thong, module da hoan thanh, tech stack
- Muc dich: conversation khac doc file nay se hieu ro he thong

### 3. Nut Quy tac tren Web
- Component `RuleButton` tren moi Section/Tab
- Click hien modal giai thich: muc dich, cach su dung, du lieu
- Hien thi tren giao dien web, KHONG phai file rieng
- Cap nhat khi co thay doi logic/chuc nang

### 4. Update Code Rules
- File: `docs/CODE_RULES.md`
- Quy tac dat ten, code style, convention
- Muc dich: task sau tuan thu, khong lam loan he thong

## Quy tac bat buoc: Ghi Note 2 ban (Keyword + Detail)

**Trigger:** Bat cu khi nao user yeu cau tao / ghi / bo sung Note, tai lieu hoc tap, hoac bao cao loi (mac dinh dat tai `docs/notes/N_TenChuDe.md` danh so tang dan tu file hien co neu user khong chi dinh thu muc; hoac trong `docs/Issues_Target/`, `docs/Issue_Solution/`), AI **BAT BUOC** tao dong thoi **2 file rieng** duoi day — KHONG BAO GIO chi tao 1 file dai duy nhat.

### File 1 — Ban Keyword (`<dir>/<TenFile>.md`)
- AI dien san 5–10 tu khoa cot loi o cot `Keyword`.
- **LUON DE TRONG** cot `Cach to hieu` va muc `Ghi chu nhanh cua to` de nguoi hoc tu viet bang ngon ngu cua minh.
- **CAM TUYET DOI:** Khong bao gio ghi de, sua, hoac xoa noi dung nguoi hoc da tu viet trong file Keyword. Khi cap nhat Detail co them khai niem moi, chi them dong trong moi o cuoi bang hoac hoi user truoc.
- Template chuan:

```markdown
# <Tieu de> — My Keywords

> **Bản chi tiết (AI Note):** [Xem bản Detail đầy đủ](./detail/<TenFile>.md)

<!-- Phần ghi chú cá nhân. Chỉ người học tự điền và chỉnh sửa. AI không tự ý ghi đè file này. -->

| Keyword | Cách tớ hiểu |
| --- | --- |
| <Keyword 1> |  |
| <Keyword 2> |  |

## Ghi chú nhanh của tớ

- 
```

### File 2 — Ban Detail (`<dir>/detail/<TenFile>.md`)
- Ngay duoi dong tieu de `# <Tieu de>` bat buoc co link quay lai ban Keyword:

```markdown
> **Bản tóm tắt nhanh (Keyword cá nhân):** [Quay lại bản Keyword](../<TenFile>.md)
```

- Ghi day du 100% chi tiet (giai thich, code, so do, lenh chay, raw output), khong cat bo noi dung, khong boc the `<details>`.
- Luu y tang them 1 bac `../` cho moi link tuong doi tro ra file/code nam ngoai thu muc `detail/`.

### Ngoai le & Dong bo
- Cac file he thong / dieu huong giu nguyen 1 file: `docs/SUMMARY.md`, `docs/CODE_RULES.md`, `docs/RUN_PROJECT.md`, `README.md`.
- Sau khi tao Note moi, cap nhat danh sach tai lieu trong `docs/SUMMARY.md`.

## Quy tac code

### Frontend
- React 18 + Vite + Tailwind CSS + Zustand
- Component: PascalCase (VD: `ProductCard.jsx`)
- Store: camelCase + hau to Store (VD: `cartStore.js`)
- Dung Tailwind classes, KHONG CSS modules
- Color palette: `ink`, `accent`, `paper`, `muted`, `hero` (xem `tailwind.config.js`)

### Backend
- Node.js + Express + Mongoose, ES Modules (`import/export`)
- Model: PascalCase (VD: `Product.js`)
- Route/Controller: camelCase (VD: `productRoutes.js`)
- API prefix: `/api/`
- Response format: `{ success: true/false, data/message }`

### Database
- MongoDB + Redis chay qua Docker Compose
- dotenv config load tu `../../.env`

