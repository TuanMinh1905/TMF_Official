# TMF Official — Agent Rules

## Du an
TMF (TuanMinh Fashion) — Website thuong mai dien tu thoi trang unisex phong cach Seoul Earth.
Monorepo voi npm workspaces: `packages/client` (React) va `packages/server` (Express).

## Truoc khi bat dau moi task

### Auto Pull GitHub
- Luon chay `git pull` de keo code moi nhat tu GitHub ve truoc khi bat dau bat ky task nao.
- Neu dang co thay doi chua commit hoac xay ra conflict khi pull, bao lai user truoc khi xu ly — KHONG tu y xoa hay ghi de thay doi dang co.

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
- AI dien san 5–10 tu khoa cot loi o cot `Keyword` **VA tu ghi san ban tom tat sieu ngan (1 cau co dong, de quet mat trong 2–3 giay, khong lan man)** o cot `Tom tat / Cach to hieu` de nguoi hoc doc nhanh ngay, sau do muon chinh lai theo ngon ngu rieng luc nao thi chinh.
- Muc `## Ghi chu nhanh cua to` giu trong (`- `) de nguoi hoc tu ghi them neu muon.
- **CAM TUYET DOI:** Khi file Keyword da ton tai va nguoi hoc da tu chinh sua, AI khong bao gio tu y ghi de, sua, hoac xoa phan nguoi hoc da sua. Khi cap nhat Detail co them khai niem moi, chi them dong moi o cuoi bang hoac hoi user truoc.
- Template chuan:

```markdown
# <Tieu de> — My Keywords

> **Bản chi tiết (AI Note):** [Xem bản Detail đầy đủ](./detail/<TenFile>.md)

<!-- AI điền sẵn tóm tắt ngắn để đọc nhanh; cậu tự do chỉnh sửa lại theo cách hiểu riêng. AI không tự ý ghi đè phần cậu đã sửa. -->

| Keyword | Tóm tắt / Cách tớ hiểu |
| --- | --- |
| <Keyword 1> | <1 câu tóm tắt siêu ngắn, đúng trọng tâm> |
| <Keyword 2> | <1 câu tóm tắt siêu ngắn, đúng trọng tâm> |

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

