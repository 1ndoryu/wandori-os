import { defineConfig } from 'orval';

const openApiTarget = process.env.OPENAPI_INPUT ?? 'http://localhost:3000/api-docs/openapi.json';
const mutator = {
  path: './src/api/generated-fetch.ts',
  name: 'customFetcher',
};
/* Vanilla TS usa el cliente fetch compartido; tags-split evita un
 * generated.ts monolítico y permite regenerar por dominio. */
const output = {
  target: './src/api/generated/index.ts',
  client: 'fetch',
  mode: 'tags-split',
  override: { mutator },
};
/* El servidor sigue siendo el origen por defecto; CI/codegen local puede
 * usar el export estático para no arrancar BD ni dejar procesos vivos. */
const glory = {
  input: { target: openApiTarget },
  output,
};

export default defineConfig({ glory });
