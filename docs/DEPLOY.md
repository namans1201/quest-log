# Putting QuestLog online for free

You need free accounts on **Supabase** (database and login), **Google Cloud** (the "Sign in with Google" key) and **Vercel** (hosting). No card is needed. Allow about 30 minutes, once. Menu names can shift a little over time.

Never put the Google client secret or your email in this repo, an issue or a chat. They only go where the steps say.

## 1. Create the database (Supabase)
1. At [supabase.com](https://supabase.com), create a project on the **Free** plan. Pick the region closest to you. Save the database password somewhere safe; the app doesn't need it.
2. Open **SQL Editor**, paste in all of [`supabase/schema.sql`](../supabase/schema.sql), and click **Run**.
3. In a new query, make yourself the admin. Use the Google address you will sign in with:
   ```sql
   select private.make_admin('you@example.com', 'Your name');
   ```
   This also creates your own player. Nobody else can sign in yet.
4. Open **Settings > API Keys** and copy the **publishable** key (`sb_publishable_…`). Copy the project URL too (`https://<project>.supabase.co`, shown under **Connect**). You don't need the secret key.

## 2. Create the Google sign-in key
1. At [console.cloud.google.com](https://console.cloud.google.com), create a project, then open **Google Auth Platform**.
2. **Branding:** app name `QuestLog` and your email. Leave the logo empty, because a logo can trigger a review.
3. **Audience:** choose **External**, then **Publish app**. If it stays in "Testing", only people you list there can sign in.
4. **Data Access:** keep it to `openid`, email and profile. These don't need a Google review.
5. **Clients > Create client > Web application.** Under **Authorized redirect URIs**, add the callback URL shown in Supabase under **Authentication > Sign In / Providers > Google**. It looks like `https://<project>.supabase.co/auth/v1/callback`.
6. Copy the **Client ID** and **Client secret**.

## 3. Turn on Google in Supabase
1. **Authentication > Sign In / Providers > Google:** enable it, paste the Client ID and Client secret, and save.
2. On the same page, turn the **Email** provider **off**. QuestLog only accepts Google logins, so it isn't needed.

## 4. Deploy (Vercel)
1. At [vercel.com](https://vercel.com), choose **Add New > Project** and import the GitHub repo. Keep the detected Next.js settings.
2. Add these **Environment Variables**, then deploy:

   | Name | Value |
   |---|---|
   | `SUPABASE_URL` | the project URL from step 1 |
   | `SUPABASE_PUBLISHABLE_KEY` | the publishable key from step 1 |
   | `CRON_SECRET` | a long random value, e.g. from `openssl rand -hex 24` |

3. Note your address, e.g. `https://your-app.vercel.app`.

## 5. Tell Supabase your address
**Authentication > URL Configuration:**
- **Site URL:** `https://your-app.vercel.app`
- **Redirect URLs:** add `https://your-app.vercel.app/auth/callback` and `http://localhost:3000/auth/callback`

If sign-in ever drops you on the wrong page, this list is the first thing to check.

## 6. First sign-in
1. Open your site and sign in with the address from step 1. You should see your own player and a **Manage players** button.
2. In **Manage players**, add each person with their name, character and Google email. They can sign in straight away. One player can have several emails.
3. Removing an email cuts off that person's access on their next request. Deleting a player also deletes their history.

## Running it on your own computer
`npm install`, then `npm run dev`. With no settings it runs in local mode: no sign-in, and everything stays in that browser. To use the real database, copy `.env.example` to `.env.local` and fill in the two Supabase values. That is your live data, so be careful.

## Good to know
- **Pausing:** Supabase pauses free projects after about a week with very little activity. `vercel.json` schedules a small daily query to prevent that. If it ever pauses, press **Restore** in the Supabase dashboard.
- **Backups:** the Free plan doesn't include automatic database backups. Use **Backup > Export** on the admin page now and then.
- **Preview deployments:** sign-in works on your main address and localhost only, not on Vercel's temporary preview links.
- **Personal use:** Vercel's free Hobby plan is for non-commercial projects.
- **Database updates:** if a later version changes `supabase/schema.sql`, run the whole file again. It keeps your data.
