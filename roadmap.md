# Roadmap — Wandori.OS

Escritorio retro minimalista con blog, portfolio y tienda digital (Rust/Axum + PostgreSQL + Vanilla TypeScript/Vite); epic 297A-4 — OS persistente, cuentas, programas y comercio. Se edita en el portátil; se compila, prueba y ejecuta en el VPS 89; producción (Coolify) fuera de alcance hasta instrucción explícita. Índice: `Agente/documentacion/indice-documentacion-2026-07-29.md`; arquitectura: `Agente/documentacion/arquitectura/manual-arquitectura-wandorius-2026-07-29.md`; identidad: `Agente/documentacion/design-system/manual-identidad-visual-os-2026-07-29.md`. Detalle del roadmap anterior: `Agente/completados/roadmap-historico-2026-10-19.md`.

## Siguiente bloque

- [ ] `LAB3D-2026-12-25` — **Mejora fotorrealista del motor 3D de `wandori.us/vst` y VST laboratorio configurable.** Núcleo procedural en `texturas-3d.mjs`, `materiales-3d.mjs`, `caja-3d.mjs`, `controles-3d.mjs`, `lab-3d.mjs` y `configurador-3d.ts`; `sentinela check` 0 en 13 archivos, `tsc --noEmit && vite build` verde y `configurador-3d.test.ts` verde (2026-12-25). Pendiente: validación visual y ajuste de materiales por la usuaria. Rescate completo en `~/.local/share/opencode/files/docs/wandori-os-3d-pruebas-2026-12-25/` y rama `rescate/3d-pruebas-2026-12-25` (commit `32004ddf`); `main` vuelve al 3D anterior. · prioridad: alta · urgencia: inmediata

- [ ] `PANEL3D-2026-12-25` — **Panel temporal compacto de ajuste 3D en el Navegador.** Deslizadores en vivo sobre `setApariencia` (`panel-3d.ts`/`panel-3d.css`, retirable) con presets Brillante/Mate, restablecer y copiar config; 3D retirado de la página a la espera de fondos por instrumento; fondos `synth1nueva.jpg` (Réplica) y `synth2.jpg` (Gramo) en `frontend/public/imagenes/`; navegador con icono de planeta y task renombrado «Task». Pendiente: elegir la config con la usuaria y retirar el panel.

- [ ] `NAV-2026-12-25` — **Navegador en el OS con la página 3D «Todos los VST».** Programa lazy `navegador` (barra atrás/delante/recargar + dirección) con la escena 3D de la antigua portada, dock con selector/nombre/Descargar y pista; `/api/releases/latest` y «Próximamente» si no hay release; icono Mac 1-Bit y `three` de vuelta en `package.json`. Verificado type-check, tests page-meta+sidebar 14/14 y prueba real en claro/oscuro. Close pendiente por hallazgos heredados ajenos. · prioridad: alta · urgencia: normal

- [ ] `ICON-2026-12-23` — **Iconos Mac 1-Bit como único sistema (OS y VST).** Lucide retirado (`d7f9f18c`); la base común `plugin-base/interfaz/src/iconos.tsx` pasa al doble maestro v16/v24 (`PB-ICONOS-MAC`). Hecho cuando el OS y los cuatro VST dibujen solo iconos Mac 1-Bit validados (matriz ASCII + `validarYCompilar`) y se compruebe en claro/oscuro a 16/24/32/48 px. Prioridad: alta · Urgencia: inmediata

> **Unificación 2026-12-24 (supera el renombrado del 2026-12-02):** el repositorio y nombre técnico único es **Wandori.OS** (`github.com/1ndoryu/wandori-os`), mientras que la **marca pública, dominio, SEO y plataforma de cuentas/suscripciones/licencias de plugins es `wandori.us`**. El proyecto anterior `WANDORIUS` pasa a fuente de trasplante y se archivará como `WANDORIUS-legacy` (`Agente/planes/plan-unificacion-wandorius-en-wandori-os-2026-12-24.md`). La clave `wandorius:tema` se conserva.

## Pendientes

- [ ] `UNIF-2026-12-24` — **Unificar `WANDORIUS` (suscripciones Stripe, licencias Ed25519/PKCE, dispositivos, releases y reportes VST) dentro de `WANDORI-OS` bajo marca/URL `wandori.us`.** Plan: `Agente/planes/plan-unificacion-wandorius-en-wandori-os-2026-12-24.md`. F1–F3 implementadas (migración, trasplante Rust con tests 7/7 y unitarios 76/76, `/auth/plugin` y panel de Cuenta verificados; commits `4e06e022`, `a0ca9ce9`, `ebf55da6`); quedan E2E con binario real de `plugin-base` + Stripe Test Mode, marca/SEO de producción F4 (inventario de variables cerrado; backup en la ventana de corte) y renombrado F5; corte prod/DNS/GitHub reservado a la usuaria. Hecho cuando los 4 VST validen PKCE/leases/releases contra `WANDORI-OS` sin duplicar backend. · prioridad: alta · urgencia: alta

- [ ] `UNK-2026-12-24` — **Consola Linux (unkernel) en Wandori.OS con glory-harness dentro.** Plan: `Agente/planes/plan-consola-unkernel-glory-2026-12-24.md`. POC: app Terminal lazy con Alpine en el navegador (guest aarch64, sin servidor), binario glory aarch64-musl dentro y red solo a los proveedores LLM; sin JSPI, aviso limpio y cero descargas. Hecho cuando arranque Alpine, glory responda dentro (help/run medidos) y el veredicto de tiempos quede registrado (si FP/TLS lo inutiliza, se cierra con evidencia y alternativa). Prioridad: media · Urgencia: normal
- [ ] `AUD-2026-12-24` — **Corregir los hallazgos de la auditoría de rendimiento, seguridad, velocidad de carga y SEO.** Plan: `Agente/planes/plan-auditoria-rendimiento-seguridad-seo-2026-12-24.md`. Integrado desde `auditoria-2026-12-24`: `cargo check`, clippy y type-check verdes; tests unitarios del lib verdes. Avance 2026-12-28 (V79/V81): `npm audit` a 0 en `frontend/package-lock.json`; `three`, `@types/three`, `@tiptap/extension-link` y `@tiptap/extension-placeholder` fuera (9 paquetes menos, tipos locales en `escena3d/*.d.ts`, `npm ci` + build en Colab OK en 7,54 s); `index.html` precarga `/fonts/Dosage-Grotesk.woff2`. Pendiente: `commerce_e2e`/`editorial_cycle` y resto del gate, aplicar migraciones 20261224x, prueba de identidad `SITE_URL`/`SITE_NAME`, `profile.jpg` real, arranque sin diferir sidebar/notificaciones, preload de JS/CSS por ruta, notas legacy/rate limits admin, tracker/ventanas, licencia de Dosage Grotesk. · prioridad: alta · urgencia: normal

- [ ] `GRAMO-2026-12-24` — **Gramo como programa en Wandori.OS con la plantilla VST validada por Réplica.** Reutilizar `vst-host.ts` y plugin-base (transporte web + `build-web`) sin código nuevo salvo el registro lazy; prioridad entre Gramo y exportación WAV en worker pendiente con la usuaria. Hecho cuando abra desde Aplicaciones, conecte tras el gesto, suene, cierre sin fugas y se vea bien en claro y oscuro. · prioridad: media · urgencia: normal
- [ ] `SEP-2026-12-24` — **Separador como programa en Wandori.OS.** Interfaz embebida con puente web honesto (sin servidor de separación: avisa y no inventa trabajos); la separación real llega con un endpoint del backend (F3 del plan, decisión de la usuaria). Hecho cuando abra desde la carpeta VST, con `/separador`, en claro y oscuro, elegir/calidad recordados y aviso visible al separar. · prioridad: media · urgencia: normal

- [ ] `TASK-2026-12-24` — **task como programa en Wandori.OS.** Iframe a su frontend real (dev 3191 por flag, producción `task.wandori.us` pendiente de autorización). Hecho cuando abra desde el escritorio con marco del OS, `/task`, y la sesión de task funcione dentro de la ventana en el taller. · prioridad: media · urgencia: normal

- [ ] `TEST-2026-12-24` — **Ejecutar `el_tono_enciende_su_banda` en verde (replica-sonido).** Hoy no corre: Colab no recibe `versiones/` ni `ref/modelos/` (`include_str!`) y `sentinela test` en la 66 topa con clippy heredado (ver `16CA-1`); ruta nueva cubierta por la aserción del espectro en el test de la ABI. Hecho cuando pase en la 66 o en el pool con los fixtures. · prioridad: baja · urgencia: baja

- [ ] `16CA-1` — **Bajar a cero los hallazgos de `sentinela check --all`.** Estado 2026-12-28: **34 hallazgos en 481 archivos** (V81 reportó 35 por 1 ajeno nuevo en `panel-3d.ts:73`); detalle por vuelta e histórico en `plugin-base/Agente/completados/historico-bucle-v1-v70-2026-12-28.md`. Plan: `../Agente/planes/plan-hallazgos-productos-2026-12-16.md` (ola 4). Hecho cuando `sentinela check --all` dé 0 y lo tocado pase compilación/type-check y pruebas. · prioridad: media · urgencia: normal

## Bloqueos

- WIP de iconos 1-bit, registros VST (Pulso), `vst-host.ts` y terminal sin commitear desde 2026-12-25/26: apartado en la rama `rescate/iconos-wip-2026-12-27` (commit `cef60127`) para desbloquear el corte F4; integrar o descartar desde esa rama.

- Close pendiente de `VIS-2026-12-28` y `TERM-ICON-2026-12-28` (cerradas en código y fecha; commits `acfae9b0`, `99af9c4c`; evidencia en `Agente/completados/tareas-2026-12-28.md`) y de `TERM-VIS-2026-12-29` y `TERM-CACHE-2026-12-29` (commit `f9b40578`; evidencia en `Agente/completados/tareas-2026-12-29.md`): `sentinela close` rechazaba por WIP ajeno y el submódulo `glory-rs` sucio; WIP antiguo de `glory-rs` (2026-08-30) rescatado en la rama `rescate/wip-2026-08-30` del submódulo y parche en `C:/tmp/rescate-wt-2026-12-28/`; árbol del submódulo limpio. Reintentar el close.

- Compilación de tests de integración rota antes de TERM-ICON: `tests/article_soft_delete.rs` construye `AppState` sin `stripe_publishable_key` (campo de 15a616aa); `cargo test` no compila ese objetivo aunque los unitarios de librería pasan. Actualizar ese fixture al campo vigente.

- Bloqueo `297A-15` — **comercio con credenciales reales.** Checkout/refund contra Stripe live y webhook firmado en staging requieren credenciales humanas; la migración de `/uploads` legacy a storage privado queda fuera de alcance (mock fail-closed y E2E cerrados el 18-ago).

- **Decisiones de producto (2026-08-12).** Registro público con verificación por email (Resend) + token de un solo uso; conflictos de preferencias/overlay: merge + LWW por campo en colisión real con aviso no bloqueante; MFA TOTP (RFC 6238), passkey/WebAuthn como mejora posterior; correo Resend solo en producción (mock en local); Configuración es el panel de control (fondo, fuentes y escala con default/restauración, config por usuario con la del admin por defecto).

## Planes activos

- `Agente/planes/plan-consola-unkernel-glory-2026-12-24.md` — Consola unkernel + glory-harness (UNK-2026-12-24, F0–F2 verificadas el 2026-12-24; siguiente F3).

- `Agente/planes/plan-unificacion-wandorius-en-wandori-os-2026-12-24.md` — `UNIF-2026-12-24` — unificación de suscripciones, licencias VST y marca `wandori.us` en `WANDORI-OS` (retiro de `WANDORIUS-legacy`).
- `Agente/planes/plan-vst-gramo-programa-2026-12-24.md` — `GRAMO-2026-12-24` — traer Gramo a Wandori.OS como programa (VST WASM + AudioWorklet), calcando la plantilla validada por Réplica. (en ejecución 2026-12-24: crate gramo-wasm + worklet creados, tests en verde).
- `Agente/planes/plan-vst-separador-programa-2026-12-24.md` — `SEP-2026-12-24` — traer Separador a Wandori.OS como programa (interfaz embebida; separación real pendiente de endpoint).
- `Agente/planes/plan-task-programa-2026-12-24.md` — `TASK-2026-12-24` — embeber task en Wandori.OS como programa (iframe a su frontend real).
- `Agente/planes/plan-auditoria-rendimiento-seguridad-seo-2026-12-24.md` — `AUD-2026-12-24` — corregir los hallazgos de la auditoría de rendimiento, seguridad, velocidad de carga y SEO; incluye marca/dominio configurables por variable (`SITE_URL`/`SITE_NAME`). (integrado 2026-12-24; verificacion con-BD, migraciones y lockfile pendientes).
- `Agente/planes/plan-analytics-privacidad-2026-08-01.md` — `plan-analytics-privacidad-2026-08-01` — analítica privada y con consentimiento. (revisado 2026-12-23: sigue activo).
- `Agente/planes/plan-auth-verificado-2026-08-01.md` — `plan-auth-verificado-2026-08-01` — autenticación verificada (registro, MFA TOTP). (revisado 2026-12-23: sigue activo).
- `Agente/planes/plan-comercio-seguro-2026-08-01.md` — `plan-comercio-seguro-2026-08-01` — comercio seguro. (revisado 2026-12-23: sigue activo).
- `Agente/planes/plan-componentizacion-ui-2026-07-30.md` — `plan-componentizacion-ui-2026-07-30` — componentización de la UI del frontend. — revisado 2026-12-23: backlog diferido, sigue activo por decisión de la usuaria.
- `Agente/planes/plan-contratos-interaccion-comandos-medicion-2026-07-29.md` — `plan-contratos-interaccion-comandos-medicion-2026-07-29` — contratos de interacción, comandos y medición del OS. (revisado 2026-12-23: sigue activo).
- `Agente/planes/plan-deep-links-ventanas-2026-07-31.md` — `plan-deep-links-ventanas-2026-07-31` — URLs canónicas, deep links y foco del OS. (revisado 2026-12-23: sigue activo).
- `Agente/planes/plan-escritorio-persistente-cuentas-admin-apps-2026-07-29.md` — `plan-escritorio-persistente-cuentas-admin-apps-2026-07-29` — plan maestro del OS persistente. (revisado 2026-12-23: sigue activo).
- `Agente/planes/plan-experiencia-movil-launcher-2026-07-29.md` — `plan-experiencia-movil-launcher-2026-07-29` — experiencia móvil tipo launcher. (revisado 2026-12-23: sigue activo).
- `Agente/planes/plan-gobernanza-workspace-2026-08-02.md` — `plan-gobernanza-workspace-2026-08-02` — releases, publicación y coherencia del workspace. (revisado 2026-12-23: sigue activo).
- `Agente/planes/plan-notificaciones-2026-08-01.md` — `plan-notificaciones-2026-08-01` — notificaciones. (revisado 2026-12-23: sigue activo).
- `Agente/planes/plan-programas-editoriales-2026-07-31.md` — `297A-14` — programas editoriales. (revisado 2026-12-23: sigue activo).

- `../Agente/planes/plan-hallazgos-productos-2026-12-16.md` — `16CA-1` — bajar a cero los hallazgos del gate; ola 4.
