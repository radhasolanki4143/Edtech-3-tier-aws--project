# EdTech Staging

EdTech staging environment for the course enrolment portal.

## Structure

- `frontend/` - Static course enrolment frontend
- `nginx/edtech.conf.example` - Example Nginx reverse proxy configuration
- `.env.example` - Example environment variables

## Configuration

Copy `.env.example` to `.env` and update the values for the environment.

The Nginx configuration proxies `/api/` requests to the application server on port `3000`.

## Run locally

```powershell
.\start.cmd
```

Open `http://localhost:3000`.

API endpoints:

- `GET /api/health`
- `GET /api/courses`
- `POST /api/enrolments`
- `GET /api/enrolments`
