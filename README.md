# Exam Hall — Deploy Guide (Vercel + PostgreSQL)

Complete production build for **Exam Hall**, wired directly to your `api/[name].js` PostgreSQL serverless backend.

## Included Features
- **Branded Loading Screen** on initial boot + sleek overlays during API requests
- **Student Portal** — register (auto-assigned Roll Number + 8-char Recovery Code), sign in, reset password, change password, view exam history & rank
- **Live Exams Dashboard** — shows open exams with optional Exam Code protection and Retake button
- **Scrollable Exam Runner** — all questions together on one page, single & multi-select support, Question Navigator palette, live countdown timer, auto-save to PostgreSQL, mark-for-review flags, auto-submit on timeout
- **Light / Dark Mode** toggle saved in `localStorage`
- **Admin Console** (`POST /api/login` using `ADMIN_PASSWORD`)
  - Create/rename/delete named **Question Banks**
  - Add single questions or **Bulk Import** `.txt` files (`*` marks correct answers, supports multi-select)
  - Create/archive **Exams**, select **multiple Question Banks**, set **Questions per Attempt**, timer, marks, negative marking, pass %, exam code, **Shuffle Questions**, **Shuffle Options**, and **Allow Answer Review**
  - **Smart Retake** on backend (`api/[name].js`): previously answered-correct questions are excluded, unresolved incorrect/skipped questions are always included first, and remaining slots are filled with shuffled unseen questions from the selected bank(s)
  - **Students**: Terminate / Reinstate accounts, reset student passwords
  - **Results**: View scores, allow retake per attempt, export CSV
  - **Backup**: Full JSON database export

## How to Publish on Vercel (5 minutes)

1. Push this folder to a **GitHub** repository (or deploy directly with Vercel CLI: `vercel`).
2. Import the repository in [Vercel](https://vercel.com/new) (framework auto-detected as **Vite**).
3. Add a PostgreSQL database (Vercel Postgres / Neon / Supabase) so `DATABASE_URL` or `POSTGRES_URL` is configured.
4. Go to **Project Settings → Environment Variables** and add:
   - `DATABASE_URL` — your PostgreSQL connection string
   - `ADMIN_PASSWORD` — strong password (minimum **8 characters**)
5. Deploy (or redeploy after adding env vars). The `docs` table is created automatically on the first request.

## Local Development

```bash
npm install
vercel dev
```
