# EdTech Staging

EdTech staging environment for the course enrolment portal.

## Structure

- `frontend/` - Static course enrolment frontend
- `nginx/edtech.conf.example` - Example Nginx reverse proxy configuration
- `.env.example` - Example environment variables

## Configuration

Copy `.env.example` to `.env` and update the values for the environment. The server reads `.env` on startup; existing system environment variables take precedence.
Node.js 24 or later is required. Enrolments are stored in SQLite at `data/edtech.sqlite` by default; set `DATABASE_PATH` to choose another file. Ensure the application user can write to the database directory.

The Nginx configuration proxies `/api/` requests to the application server on port `3000`.

## Deploy with Nginx

1. Copy `frontend/index.html` to `/var/www/edtech/index.html`.
2. Copy `nginx/edtech.conf.example` to `/etc/nginx/sites-available/edtech`.
3. Enable the site and reload Nginx:

```bash
sudo ln -s /etc/nginx/sites-available/edtech /etc/nginx/sites-enabled/edtech
sudo nginx -t
sudo systemctl reload nginx
```

The example backend upstream is `127.0.0.1:3000`, so Nginx and Node.js must run on the same server.
Keep the SQLite database on persistent storage and include it in your backup plan.

## Run locally

```powershell
npm.cmd start
```

Or use the included Windows launcher:

```powershell
.\start.cmd
```

Open `http://localhost:3000`.

API endpoints:

- `GET /api/health`
- `GET /api/courses`
- `POST /api/enrolments`
- `GET /api/enrolments`
