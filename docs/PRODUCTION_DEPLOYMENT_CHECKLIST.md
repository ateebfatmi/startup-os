# CrewVilla Production Deployment Checklist

This checklist covers the infrastructure steps required for real multi-user startups to collaborate across devices.

## 1. Clerk ↔ Supabase Auth Bridge (Implemented)
- Endpoint: `POST /api/auth/supabase-bridge`
- Required server env vars on Vercel / Next.js:
  - `CLERK_SECRET_KEY`
  - `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY`
  - `NEXT_PUBLIC_SUPABASE_URL`
  - `NEXT_PUBLIC_SUPABASE_ANON_KEY`
  - `SUPABASE_SERVICE_ROLE_KEY`
- Behavior: Automatically provisions/links a Supabase `auth.users` + `profiles` UUID record for each verified Clerk user and sets httpOnly Supabase SSR session cookies so PostgreSQL RLS (`auth.uid()`) works natively.

## 2. Apply All Supabase Migrations
Push all 20 SQL migrations in `supabase/migrations/` to your remote Supabase project:

```bash
npx supabase login
npx supabase link --project-ref <your-supabase-project-ref>
npx supabase db push
```

Verify that `public.open_spatial_whiteboard`, `public.create_workspace`, `public.create_workspace_objective`, `public.channels`, and `public.messages` exist in your remote schema.

## 3. Deploy the Realtime Socket.IO Service (`realtime/`)
Build and run the Docker container in `realtime/Dockerfile` on Railway, Fly.io, Render, or Cloud Run:

```bash
cd realtime
docker build -t crewvilla-realtime .
docker run -p 4001:4001 -e PORT=4001 crewvilla-realtime
```

Set the deployed HTTPS/WSS URL in your Next.js production environment:
```env
NEXT_PUBLIC_REALTIME_URL=https://realtime.yourdomain.com
```

## 4. Configure LiveKit Cloud (Proximity Voice, Video & Screen Share)
Create a project at LiveKit Cloud and set in your Next.js production environment:
```env
NEXT_PUBLIC_LIVEKIT_URL=wss://your-project.livekit.cloud
LIVEKIT_API_KEY=...
LIVEKIT_API_SECRET=...
```

## 5. Verify Production Health
Visit `GET /api/health` and confirm all readiness flags return `true`:
```json
{
  "status": "ok",
  "readiness": {
    "supabase": true,
    "authBridge": true,
    "realtime": true,
    "livekit": true,
    "billing": true
  }
}
```
