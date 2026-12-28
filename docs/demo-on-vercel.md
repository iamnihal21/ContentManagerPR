# Demo on Vercel

Shows the portal with sample data and the first real video. No database or API keys, and nothing is generated or posted.

1. Push this project to a private GitHub repository.
2. On vercel.com choose **Add New > Project** and import the repository.
3. Before deploying, add these environment variables:

   | Name | Value |
   | --- | --- |
   | `DEMO_MODE` | `true` |
   | `ACCESS_PASSWORD` | a password you choose, asked before anyone can look |
   | `NEXT_PUBLIC_APP_NAME` | a different name (optional) |

4. Deploy.

Add **no other keys** to this deployment. What a visitor clicks is remembered only in their own browser.

Try it on your computer first: `DEMO_MODE=true npm run dev`.

## Demo and real portal

The same code runs both. Demo mode switches itself off as soon as `NEXT_PUBLIC_SUPABASE_URL` is set.

On Vercel the portal only posts and reports. Videos are made in the claude.ai Project (see `claude-project/`).
