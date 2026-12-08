# Cloudinary and MongoDB catalog deployment

This setup moves delivery for the existing **Design Studio and Brand Workspace catalog** to Cloudinary. MongoDB stores each logical catalog path, checksum, Cloudinary identity, and secure delivery URL. Existing records can keep their `/labwearos/...` paths. The app resolves those paths through the catalog API, including old mockups, fit and construction diagrams, fabric and trim cards, and example products.

## Inventory

The December 8, 2026 dry run found **529 image files**, totaling **250,698,786 bytes**, and found all 529 image paths referenced by the frontend in the bundle.

| Catalog area | Files |
| --- | ---: |
| Garment templates | 50 |
| Example products | 16 |
| Construction | 280 |
| Fabrics | 61 |
| Fits | 84 |
| Packaging | 2 |
| Trims | 36 |

The import scope is the images already served under `frontend/public/labwearos/`. User uploads, private studio drafts, generated designs, payment assets, and application branding follow their existing storage paths. Keep the scope limited to catalog images you are authorized to publish; the imported catalog is served through public delivery URLs.

On December 8, 2026, the MongoDB index and Cloudinary delivery URLs were verified for all 529 images. A local Chromium session decoded all 529 originals and loaded catalog cards from both Design Studio and Brand Workspace.

## Catalog metadata

Design Studio and Brand Workspace fetch the catalog at runtime from `GET /api/catalog-media/metadata`. MongoDB stores the published metadata alongside the media index. Git-based frontend deployments use this endpoint automatically.

In the local catalog export workspace, keep these inputs in `frontend/src/data/`:

| Files | Contents |
| --- | --- |
| `labwearos-import.json` | Garment styles and example product references. |
| `labwearos-construction.js`, `labwearos-library.json`, `labwearos-materials.json` | Updated construction, category, and material records. Use the versions from the catalog export workspace. |
| `labwearos-details.json`, `labwearos-fabric-options.json`, `labwearos-material-compatibility.json` | Additional library details, fabric colors, and picker assignments. |

The files supply card names, categories, technical details, and logical image paths. Publish the snapshot after importing its images. Run these commands from the catalog export workspace using the database and Cloudinary cloud configured for the deployed API.

```sh
npm run catalog:metadata
npm run catalog:metadata -- --apply
```

The first command inventories the snapshot locally. The second verifies every referenced image has a Cloudinary URL in MongoDB before publishing. It replaces the previous snapshot for that Cloudinary cloud in one MongoDB operation. Local development with the full files available uses those files directly.

## Backend environment

| Variable | Purpose |
| --- | --- |
| `MONGODB_URI` | The database used by the deployed Sayrab backend. The importer and API need the same database. |
| `CLOUDINARY_CLOUD_NAME` | The product environment used by the uploader and catalog delivery API. |
| `CLOUDINARY_API_KEY` and `CLOUDINARY_API_SECRET` | Server-side upload credentials for the import command. The browser receives only delivery URLs. |
| `CLOUDINARY_CATALOG_PREFIX` | Optional public ID prefix. The default is `sayrab/catalog`. |
| `VITE_API_URL` | Frontend build setting for the deployed backend API base, including `/api` when the frontend and backend have different origins. |

The importer loads `backend/.env` for cloud operations. Process environment variables take precedence. Use the deployment secret store for the credentials and the correct backend origin in `CLIENT_URL` for CORS.

## Import and release

Run these commands from the catalog export workspace, where the original images are available.

```sh
npm run catalog:media
```

The default run inventories and hashes the local files without connecting to MongoDB or Cloudinary. It exits with an error if a library image reference is missing. To save the list of canonical paths and checksums, use `--manifest=path-to-a-new-file.json`.

```sh
npm run catalog:media -- --apply --limit=5
npm run catalog:media -- --apply --concurrency=4
npm run catalog:media -- --verify
```

The first apply command is a small pilot. The full apply imports the remaining catalog, with up to four uploads at a time. Repeating it skips matching MongoDB records. A file's ID includes its path hash and content hash, so different content gets a new immutable Cloudinary asset. When an upload succeeds but the database write fails, a retry uses the same Cloudinary ID and registers its delivery URL. The command retains older assets for existing references. The verify command reads MongoDB and checks the delivery URL for every local image. A successful verify is the gate for omitting the bundled catalog.

The backend serves the mapping at **`GET /api/catalog-media`**. Library thumbnails use a smaller Cloudinary delivery transform when available, then try the original CDN image. Local builds with catalog images on disk can fall back to those copies. Render references and downloads use the original image URL with the same fallback. [Cloudinary Upload API](https://cloudinary.com/documentation/image_upload_api_reference)

### Optional smaller frontend build

After catalog verification and a deployed-API smoke test, set `SAYRAB_CLOUD_CATALOG_ONLY=true` in the frontend **build** environment and run the standard production build. This keeps app shell files in the output and omits the catalog directory from the deployment bundle. The source files remain available for imports and normal local builds. The smaller build depends on the deployed catalog API and Cloudinary to display its catalog.

```powershell
$env:SAYRAB_CLOUD_CATALOG_ONLY = 'true'
npm.cmd --prefix frontend run build
Remove-Item Env:SAYRAB_CLOUD_CATALOG_ONLY
```

Use the normal bundled build when migrating gradually or when the cloud catalog is unavailable.
