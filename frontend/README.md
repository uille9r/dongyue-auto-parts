# Frontend

Run `npm ci` and `npm run dev` from this directory. Run `npm run build` to create the deployment bundle.

## Backend configuration

Set these Vite variables locally or in the deployment build environment.

| Variable | Example | Purpose |
| --- | --- | --- |
| `VITE_CATALOG_URL` | `http://127.0.0.1:8080/api/products` | Load the backend catalog. Local preview can also use a JSON array. |
| `VITE_INQUIRY_URL` | `http://127.0.0.1:8080/api/inquiries` | Submit inquiries. Leaving this unset enables preview mode. |
| `VITE_HOME_IMAGE_BASE` | `/home` | Optional override. The workshop, company and trade show photos are included in public/home by default. |

Set the backend's `CORS_ORIGINS` to include the frontend origin when serving the apps on different origins. Keep mail credentials on the backend. For local previews, set `DONGYUE_PREVIEW_DIR` to the local asset directory outside this repository. Use only images cleared for publication in production.
