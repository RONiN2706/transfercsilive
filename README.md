# TransferCSI

## Setup
1. `npm install`, then `cp .env.example .env` and fill it in.
2. Create an R2 bucket and an API token with object read and write access.
3. Paste `cors.json` into the bucket's CORS settings (add your production origin).
4. Add a lifecycle rule to abort incomplete multipart uploads.
5. `npm run db:push`, then `npm run dev`.

## Design notes
- 8 MiB parts, 3 in parallel, 5 GiB cap. Browsers talk to R2 directly.
- SHA-256 hashes are recorded at upload and checked by the receiver.
- Codes are stored hashed; a new code replaces the old one.
- Revoking stops new URLs. URLs already issued last up to 5 minutes.

## Still to do
File deletion, received-file history view, download resume after reload,
cleanup of stale uploads, shared rate limiter (including per IP), tests.
