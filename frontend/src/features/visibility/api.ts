/* wandori.os - API del modo visibilidad (VIS-2026-12-28). */

import { generatedFetcher, unwrapGeneratedResponse, type GeneratedResponse } from '../../api/client';
import type { CatalogoVisibilidad, OcultasPublicas, ScopeSitio } from './registro';

async function pedir<T>(ruta: string, opciones: RequestInit = {}): Promise<T> {
  const respuesta = await generatedFetcher<GeneratedResponse<T>>(ruta, opciones);
  return unwrapGeneratedResponse<T>(respuesta, [200]);
}

function jsonPatch(cuerpo: unknown): RequestInit {
  return {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(cuerpo),
  };
}

export async function getOcultas(): Promise<OcultasPublicas> {
  return pedir<OcultasPublicas>('/api/visibility');
}

export async function getCatalogoAdmin(): Promise<CatalogoVisibilidad> {
  return pedir<CatalogoVisibilidad>('/api/admin/visibility');
}

export interface RespuestaCambioSitio {
  readonly scope: string;
  readonly key: string;
  readonly is_public: boolean;
  readonly estado: string;
}

export async function patchSiteVisibilidad(
  scope: ScopeSitio,
  key: string,
  isPublic: boolean,
): Promise<RespuestaCambioSitio> {
  return pedir<RespuestaCambioSitio>(
    '/api/admin/visibility',
    jsonPatch({ scope, key, is_public: isPublic }),
  );
}

export interface PluginAdmin {
  readonly slug: string;
  readonly name: string;
  readonly tagline_en: string;
  readonly tagline_es: string;
  readonly status: string;
  readonly latest_version: string | null;
  readonly published_at: string | null;
  readonly vst3_class_id?: string;
}

export async function getAdminPlugins(): Promise<readonly PluginAdmin[]> {
  const respuesta = await pedir<{ plugins: PluginAdmin[] }>('/api/admin/plugins');
  return respuesta.plugins ?? [];
}

export async function patchPluginStatus(
  slug: string,
  status: 'available' | 'coming_soon' | 'hidden',
): Promise<void> {
  await pedir<unknown>(
    '/api/admin/plugins/' + encodeURIComponent(slug) + '/status',
    jsonPatch({ status }),
  );
}

export async function patchMediaVisibility(id: string, isPublic: boolean): Promise<void> {
  await pedir<unknown>(
    '/api/admin/media/' + encodeURIComponent(id) + '/visibility',
    jsonPatch({ public: isPublic }),
  );
}
