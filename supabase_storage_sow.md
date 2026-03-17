# SOW storage (Supabase)

"Bucket not found" means the `sow` bucket does not exist yet. Create it as follows.

## 1. Create the bucket

1. Open your project in **Supabase Dashboard**: https://supabase.com/dashboard
2. In the left sidebar click **Storage**.
3. Click **New bucket**.
4. **Name:** `sow` (must be exactly this).
5. Leave **Public bucket** OFF (private).
6. Click **Create bucket**.

## 2. Add policies (so the app can upload and download)

1. In Storage, click the **sow** bucket.
2. Open the **Policies** tab (or "New policy").
3. Add a policy that allows all operations for development:

   - Click **New policy** → **For full customization** (or use a template).
   - **Policy name:** e.g. `Allow SOW read/write`
   - **Allowed operation(s):** check **SELECT** (list/download), **INSERT** (upload), and optionally **DELETE**.
   - **Target roles:** `anon` (and `authenticated` if you use auth).
   - **USING expression:** `true`
   - **WITH CHECK expression (for INSERT):** `true`
   - Save.

Alternatively, in **SQL Editor** you can run:

```sql
-- Allow read (list + download)
create policy "SOW read"
on storage.objects for select
using (bucket_id = 'sow');

-- Allow upload
create policy "SOW upload"
on storage.objects for insert
with check (bucket_id = 'sow');

-- Optional: allow delete
create policy "SOW delete"
on storage.objects for delete
using (bucket_id = 'sow');
```

4. Save and wait a few seconds. Try **Upload SOW** again in the Financials tab.
