# EnterpriseFlow Cloud Deployment Guide

## Recommended Production Topology

- **Backend & Celery Workers**: Render / Railway / AWS ECS / DigitalOcean App Platform
- **Frontend SPA**: Vercel / Cloudflare Pages / Nginx container
- **Primary Database**: Managed PostgreSQL 16 (Render PostgreSQL, RDS, Neon, or Supabase)
- **Cache & Broker**: Managed Redis 7 (Upstash, ElastiCache, or Render Key Value)

## Production Environment Checklist

Before deploying, set strong values for:

1. `APP_ENV=production`
2. `DEBUG=false`
3. `SECRET_KEY`: Generate with `python -c "import secrets; print(secrets.token_hex(32))"`
4. `DATABASE_URL=postgresql+psycopg2://<user>:<password>@<host>:5432/<db>?sslmode=require`
5. `REDIS_URL=rediss://...`
6. `CELERY_BROKER_URL` & `CELERY_RESULT_BACKEND`
7. `CELERY_TASK_ALWAYS_EAGER=false`
8. `CORS_ORIGINS=["https://app.yourdomain.com"]`
9. `FRONTEND_URL=https://app.yourdomain.com`
10. `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASSWORD`, `SMTP_FROM_EMAIL`

## Deploying on Render (Example)

1. Provision a **PostgreSQL** database and a **Redis** instance.
2. Create a **Web Service** from `enterpriseflow/backend`:
   - Build Command: `pip install -r requirements.txt`
   - Start Command: `alembic upgrade head && uvicorn app.main:app --host 0.0.0.0 --port $PORT`
3. Create a **Background Worker** from `enterpriseflow/backend`:
   - Start Command: `celery -A app.tasks.celery_app.celery_app worker --loglevel=info`
4. Deploy `enterpriseflow/frontend` as a **Static Site**:
   - Build Command: `npm install && npm run build`
   - Publish Directory: `dist`
   - Environment Variable: `VITE_API_BASE_URL=https://your-backend.onrender.com/api/v1`
