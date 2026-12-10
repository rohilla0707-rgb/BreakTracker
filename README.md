# Employee Break Management System
Static HTML/CSS/vanilla JS + Supabase (Postgres, Auth, Realtime, Edge Function). All free tier.

## Structure
index.html (login) · employee.html · admin.html · style.css · js/{config,common,employee,admin}.js
sql/schema.sql · supabase/functions/admin-users/index.ts

## 1. Supabase setup
1. Create a project at supabase.com (free).
2. **SQL Editor** → paste and run `sql/schema.sql`.
3. **Authentication → Providers → Email**: turn OFF "Confirm email" and turn OFF "Allow new users to sign up" (admin creates accounts).
4. **Create the first admin**: Authentication → Users → Add user → email `admin@employee.local`, set password, tick Auto Confirm. Then in SQL Editor:
   `update profiles set role='admin', full_name='Administrator' where username='admin';`
5. **Edge Function** (needed for create/edit/delete employees): Edge Functions → Deploy a new function → name it exactly `admin-users` → paste `supabase/functions/admin-users/index.ts` → Deploy. (Or CLI: `supabase functions deploy admin-users`.) The service-role key is injected automatically on the server; never put it in the frontend.
6. Project Settings → API: copy **Project URL** and **anon public** key into `js/config.js`.

Login: usernames map to `username@employee.local` internally; users just type the username.

## 2. GitHub Pages
1. Create a GitHub repo, upload all files (keep the folder layout; `index.html` at root).
2. Settings → Pages → Deploy from branch → `main` / root → Save.
3. Open `https://<user>.github.io/<repo>/`. Optionally add that URL under Supabase → Authentication → URL Configuration.
(Only the anon key is in the code; RLS protects the data.)

## Notes
- Employee writes go through SECURITY DEFINER RPCs (`start_shift`, `set_status`, `end_shift`); employees have no direct write policies.
- Reports are grouped per shift by login date. Break types removed later keep their name on past records.
