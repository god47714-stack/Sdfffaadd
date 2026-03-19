# WinBhai – Telegram Bot Admin Panel

Admin panel for managing a Telegram bot. Database powered by **Supabase (Lovable Cloud)**.

## Architecture

| Component | Tech | Hosting |
|-----------|------|---------|
| **Admin Panel** | React + Vite + Tailwind | Lovable or VPS (static files) |
| **Database** | Supabase (Lovable Cloud) | Managed — no self-hosting |
| **Telegram Bot** | Node.js + node-telegram-bot-api | VPS (PM2) |

> **No backend server needed!** Frontend talks directly to Supabase. Bot also connects to Supabase.

---

## What Changed

- ❌ Removed `backend/` Express server — not needed
- ❌ Removed PostgreSQL self-hosting — Supabase handles it
- ❌ Removed JWT auth — uses Supabase Auth
- ✅ `src/lib/api.ts` — uses Supabase JS client directly
- ✅ `src/contexts/AuthContext.tsx` — uses Supabase Auth
- ✅ `bot/bot.js` — uses `@supabase/supabase-js` instead of `pg`

---

## Setup

### Step 1: Create Admin User

1. Open Lovable project → Cloud → Backend → Authentication → Users
2. Click **Add User** → enter email + password → check **Auto Confirm** → Create

### Step 2: Deploy Admin Panel to VPS

```bash
git clone https://github.com/YOUR_USER/YOUR_REPO.git
cd YOUR_REPO
npm install
npm run build
```

Nginx config:
```nginx
server {
    listen 80;
    server_name admin.win91bot.online;
    root /var/www/winbhai/dist;
    index index.html;
    location / { try_files $uri $uri/ /index.html; }
}
```

```bash
sudo certbot --nginx -d admin.win91bot.online
```

### Step 3: Run Bot on VPS

```bash
cd bot
npm install
cp .env.example .env
nano .env   # fill BOT_TOKEN, SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY
node bot.js  # test
pm2 start bot.js --name winbhai-bot
pm2 save && pm2 startup
```

### Bot `.env` values

| Variable | Value |
|----------|-------|
| `BOT_TOKEN` | From @BotFather |
| `SUPABASE_URL` | `https://oqaobaevluvfjyoivagp.supabase.co` |
| `SUPABASE_SERVICE_ROLE_KEY` | From Lovable → Cloud → Backend → API settings |

---

## Update After Changes

```bash
cd /var/www/winbhai && git pull
npm install && npm run build
cd bot && npm install && pm2 restart winbhai-bot
```
