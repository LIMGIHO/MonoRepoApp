# privacy-pages

Static privacy pages for multiple apps in this monorepo.

## Structure

- `public/index.html`: landing page
- `public/health-dog/index.html`: app-specific privacy page
- `public/comment-filter/index.html`: app-specific privacy page
- `public/picture-diary/index.html`: app-specific privacy page
- `public/action-dog/index.html`: app-specific privacy page
- `scripts/build.mjs`: copies `public/` into `dist/`

## Build

```bash
pnpm --filter @apps/privacy-pages build
```

## Deployment

GitHub Actions workflow `.github/workflows/privacy-pages-deploy.yml` builds this app and pushes `dist/` to `LIMGIHO/healthdog-privacy`.

Required secret:

- `HEALTHDOG_PRIVACY_PAGES_TOKEN`: Personal Access Token with `repo` scope for pushing to target repository.
