# Backend

Keep source imports private. Serve reviewed catalog records using the shared fields in docs/catalog.md. Validate inquiry data on the server and configure mail delivery through environment variables.

## Local development

Use Node.js 24 or later. From the repository root, run the following in PowerShell.

```powershell
cd backend
Copy-Item .env.example .env
node tools/demo-catalog.mjs
$env:CATALOG_DIR = '..\demo-data'
node --env-file-if-exists=.env server.mjs
```

Open `http://127.0.0.1:8080/api/products?q=demo001` to check the synthetic catalog. With a private catalog available under the repository's `data/` directory, remove the temporary `CATALOG_DIR` environment variable to use that directory by default. `node --test` runs the API tests against synthetic data. See [API integration](../docs/API.md).

## Import and deployment

Install Pillow with `python -m pip install -r tools/requirements.txt` and run `python tools/import_catalog.py PATH_TO_XLSX PATH_TO_NEW_PRIVATE_DIRECTORY`. Review the generated reports before switching `CATALOG_DIR`. The import records OEM groups, source rows, missing and alternate images, overlapping references and cross-matches from supplemental catalogs. The generated catalog and review reports may contain customer data.

Before deploying, run `pnpm install --frozen-lockfile` and configure SMTP using `.env.example`. Deploy with `NODE_ENV=production`, a durable `STATE_DIR` outside the public file root, and an HTTPS reverse proxy. Set rate limits for the public quote creation and inquiry submission endpoints at the proxy. Port 465 uses implicit TLS and other ports require STARTTLS. [Nodemailer SMTP configuration](https://nodemailer.com/smtp)

Accepted inquiries are saved before delivery. Delivery failures retry with backoff up to 10 attempts. In a local run without SMTP, inquiries are saved with `notification: "disabled"`. A crash after SMTP acceptance may cause another delivery with the same inquiry reference.
