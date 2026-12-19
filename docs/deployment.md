# Deployment

## Netlify

Use the repository root as the base directory. Configure `npm run build` as the build command and `dist` as the publish directory. The `netlify.toml` file points functions at `netlify/functions` and rewrites `/api/health` to the health function.

## Vercel

Import the repository root with Framework Preset set to Other. Use `npm run build` and `dist` as the output directory. The `/api/health` function is in `api/health.js`.

## Local preview

Run `npm start` and open `http://localhost:4173`. `GET /api/health` returns a status object describing the local-first data boundary.

## Data boundary

The app stores projects in the user's browser `localStorage`. Deploying the static frontend does not turn browser-local projects into a cloud database. The health endpoint does not receive project data. A multi-user SaaS deployment would require authenticated APIs, persistent storage, authorization, tenant isolation, audit protections and a separate security review.
