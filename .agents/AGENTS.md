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

## Quy tac ghi Note 2 ban (Keyword + Detail)
- Moi tai lieu ghi chu / hoc tap / bao cao loi trong `docs/notes/`, `docs/Issues_Target/`, `docs/Issue_Solution/` tach thanh **2 file rieng**:
  - `<dir>/<TenFile>.md`: **Ban Keyword** ngan gon (bang `Keyword | Cach to hieu` + muc ghi chu nhanh + link `./detail/<TenFile>.md`). Chi nguoi hoc tu dien va sua noi dung ca nhan; AI KHONG ghi de hoac xoa phan Keyword da viet.
  - `<dir>/detail/<TenFile>.md`: **Ban Detail** day du do AI ghi (giu nguyen 100% chi tiet, code, so do, output + link quay lai `../<TenFile>.md` o dau file). Khi viet tai lieu moi, AI tao ca ban Detail va khung ban Keyword trong (chua dien cot `Cach to hieu`).
- Cac file he thong/dieu huong (`docs/SUMMARY.md`, `docs/CODE_RULES.md`, `docs/RUN_PROJECT.md`, `README.md`) giu nguyen 1 file.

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

