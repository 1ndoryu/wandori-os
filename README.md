# Wandori.OS

Escritorio retro minimalista con blog, portfolio, tienda y escaparate de los 4 VST (Réplica, Gramo, Pulso y Separador): **Rust (Axum) + PostgreSQL + Vanilla TypeScript/Vite** en un solo repositorio. El dominio público y la marca salen de `SITE_URL` / `SITE_NAME` (por defecto `https://wandori.os`).

## Fuentes de verdad

| Pregunta | Documento |
| --- | --- |
| ¿Qué está pendiente y qué sigue? | `roadmap.md` |
| ¿Qué documento decide cada aspecto? | `Agente/documentacion/indice-documentacion-2026-07-29.md` |
| ¿Módulos, datos, seguridad y contratos? | `Agente/documentacion/arquitectura/manual-arquitectura-wandorius-2026-07-29.md` |
| ¿Cómo debe verse y comportarse el OS? | `Agente/documentacion/design-system/manual-identidad-visual-os-2026-07-29.md` |
| ¿Cómo se agrega una app al OS? | `Agente/documentacion/arquitectura/guia-agregar-app-2026-07-31.md` |
| ¿Cómo se cargan las apps pesadas? | `Agente/documentacion/arquitectura/adr-carga-apps-pesadas-2026-07-31.md` |
| ¿SSR o prerender? | `Agente/documentacion/arquitectura/decision-ssr-prerender-2026-12-24.md` |
| ¿VST en el OS (WASM + AudioWorklet)? | `Agente/documentacion/arquitectura/integracion-vst-wasm-audioworklet-2026-12-23.md` |
| ¿Riesgo del iframe en los VST? | `Agente/documentacion/seguridad/riesgo-iframe-vst-2026-12-24.md` |
| ¿Sesión y CSRF? | `Agente/documentacion/seguridad/threat-review-sesion-csrf-2026-08-18.md` |

## Stack

| Capa | Herramienta | Para qué |
| --- | --- | --- |
| HTTP | Axum 0.7 + Tokio | Routing, middleware, WebSocket |
| OpenAPI | utoipa + utoipa-swagger-ui (vendorizado) | Schema y Swagger UI (solo en `APP_ENV=dev`) |
| Base de datos | SQLx 0.8 (PostgreSQL) + migraciones | Queries verificadas y schema versionado |
| Auth | Sesión opaca en cookie HttpOnly + CSRF, argon2, TOTP | Sesiones revocables, MFA, recuperación de contraseña |
| Licencias VST | Ed25519 (`ed25519-dalek`), PKCE, leases | Activación de los 4 VST y refresco de licencias |
| Pagos | Stripe (checkout, webhook, portal) | Tienda; sin claves, checkout en modo demo |
| Correo | Resend | Descargas por correo y avisos |
| Frontend | Vanilla TypeScript + Vite, cliente Orval | OS retro y apps, sin framework de UI |
| Calidad | `sentinela` | `cargo check`/`clippy`/`test` y gate de reglas |

## Requisitos

- Rust stable (`rust-toolchain.toml`)
- Node.js 18+ y npm
- PostgreSQL
- `sentinela` en el PATH: en este equipo se compila, prueba y valida **solo vía `sentinela`** (nunca `cargo`/`npm`/`tsc` directos en el portátil)

## Inicio rápido

```bash
cp .env.example .env          # ajustar DATABASE_URL y el resto
psql -U postgres -c "CREATE DATABASE wandorius;"

npm run dev                   # launcher de glory-rs: BD/target por rama + backend + Vite
# o por separado:
npm run dev:back              # sentinela cargo run (PORT, por defecto 3000; .env.example usa 3104)
npm run dev:front             # Vite con HMR en 5173 (proxy a 3000)
```

- Swagger UI solo con `APP_ENV=dev`: `http://localhost:<PORT>/swagger-ui`.
- El backend sirve el SPA compilado desde `FRONTEND_DIST` (`frontend/dist`) con fallback a `index.html`; `cd frontend && npm run build` lo regenera.
- `npm run codegen` regenera el cliente API (`frontend/src/api`) desde OpenAPI con el backend corriendo.

## Variables de entorno (`.env.example`)

- `DATABASE_URL` — PostgreSQL (obligatoria).
- `HOST`, `PORT` — bind del servidor (por defecto `127.0.0.1:3000`).
- `APP_ENV` — `dev` (Swagger, dev-mail, webhook mock) o `production`; sin definir: `dev` en loopback y `production` en el resto.
- `SITE_URL`, `SITE_NAME` — dominio público y marca visible: cambian canonical, OG, sitemap, robots, emails, checkout y UI sin tocar código.
- `UPLOAD_DIR` (`uploads`), `FRONTEND_DIST` (`frontend/dist`), `VST_DIR` (`vst-artifacts`; vacío apaga `/vst/<id>/`).
- `RESEND_API_KEY`, `EMAIL_FROM` — correo transaccional (sin definir, el remitente deriva de `SITE_URL`).
- `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET`, `STRIPE_PRICE_ID`, `STRIPE_MODE=mock` — pagos.
- Claves de licencias VST (misma clave que producción para que los leases ya instalados sigan validando) — ver `.env.example`.

## Estructura

```
Cargo.toml                 # backend: bin glory-backend, lib glory_backend
src/
  main.rs, lib.rs          # arranque y AppState
  config/                  # configuración desde env vars
  errors/                  # errores tipados → HTTP
  handlers/                # capa HTTP (rutas por dominio)
  middleware/              # sesión opaca HttpOnly + CSRF
  models/                  # dominio, DTOs y schemas OpenAPI
  repositories/            # queries SQLx
  services/                # lógica de negocio
migrations/                # migraciones SQLx (up/down)
tests/                     # pruebas de integración Rust
frontend/
  src/
    api/                   # cliente generado (Orval)
    app/, core/, router.ts # arranque del OS y rutas
    features/              # apps del OS (desktop, terminal, navegador, icon-editor, commerce, analytics, settings, notifications, about, mobile, i18n, seo, runtime)
    components/, pages/, styles/
  index.html               # meta, OG y JSON-LD estáticos
  vite.config.ts
glory-rs/                  # submódulo del framework (launcher de dev)
scripts/                   # utilidades locales (dev, db, roadmap, codegen)
Agente/                    # roadmap, planes, documentación, completados
```

## Backend: grupos de rutas (`/api`)

- **Salud y auth:** `/api/health`; `/api/auth/register`, `/login`, `/logout`, `/me`, `/verify-email`, `/password-reset`, `/password-reset/confirm`, `/sessions`, `/sessions/:id`; MFA TOTP en `/api/auth/mfa/totp/{setup,confirm,verify,disable,status}`.
- **Contenido:** `/api/articles` (por slug y alias), `/api/media`, `/api/projects`, `/api/notes`, `/api/settings`, `/api/me/preferences`, `/api/notifications`.
- **Tienda:** `/api/products`, `/api/products/:product_id/checkout`, `/api/me/orders`, `/api/me/downloads`, `/api/downloads/:token`, `/api/webhook/stripe`.
- **Licencias VST:** `/api/auth/plugin/authorize`, `/api/auth/plugin/exchange`, `/api/licenses/refresh`, `/api/devices`, `/api/devices/:id`; claves públicas en `/.well-known/wandorius-keys.json`.
- **Catálogo y releases VST:** `/api/plugins`, `/api/releases/latest`, `/api/plugins/:slug/changelog`, `/api/plugins/downloads/:artifact_id`, `/api/admin/releases` (subida, límite 80 MB).
- **Reportes de los VST:** `POST /api/reports`.
- **Workspace:** `/api/workspace/overlay`, `/api/workspace/release`, `/api/admin/workspace/{control,publish,releases,releases/:version,releases/:version/activate,releases/:version/validate}`.
- **Admin:** artículos, media, productos, proyectos, notificaciones, pedidos (reembolsos), settings y analítica (`/api/admin/analytics/{stats,retention}`).
- **SEO:** `/robots.txt`, `/sitemap.xml` (rutas públicas y slugs escapados).
- **VST embebidos:** `/vst/<id>/` sirve los artefactos de `VST_DIR`.
- **Dev:** `/api/dev/mail` y Swagger UI (solo `APP_ENV=dev`).

## Frontend

- OS retro en Vanilla TypeScript + Vite: escritorio, barra de tareas y ventanas en `features/desktop`; cada app se registra en `features/runtime/apps/app-registration*.ts`.
- Apps: escritorio, terminal, navegador (página 3D de los VST), editor de iconos, tienda, analítica, ajustes, notificaciones, cuenta/licencias y sobre.
- SEO en runtime: `features/seo/meta.ts` (`setSiteJsonLd`, `setVstJsonLd`, `metaForPath`) actualiza canonical, OG y JSON-LD al navegar; `index.html` lleva la meta estática.
- Pruebas: `npm --prefix frontend run test` (vitest) y `npm --prefix frontend run type-check`.

## Calidad

```bash
npm run check        # sentinela cargo check + clippy (backend) y type-check (frontend)
npm test             # sentinela cargo test (con filtro; el completo va con --completa)
sentinela check      # gate de reglas del área
npm run roadmap      # valida roadmap.md
```

- `tests/` cubre privacidad de analítica, soft-delete de artículos, comercio e2e, ciclo editorial, notificaciones, unificación de licencias y publicación del workspace.
- `npm run fmt` / `npm run fmt:check` pasan `sentinela cargo fmt`.

## Notas

- `_archivo/`, `backups/`, `clients/`, `tools/`, `vendor/`, `prerendered/` y `cliente/` son material auxiliar o local (no forman parte del producto).
- El frente de videojuego está archivado en `_archivo/juego/`.
