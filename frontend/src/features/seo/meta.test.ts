import { beforeEach, describe, expect, it } from 'vitest';
import { removeJsonLd, setSiteJsonLd, setVstJsonLd } from './meta';

function jsonLd(): Record<string, unknown>[] {
  return Array.from(document.querySelectorAll('script[type="application/ld+json"]')).map(
    (el) => JSON.parse(el.textContent ?? '{}') as Record<string, unknown>,
  );
}

describe('JSON-LD de marca y VST', () => {
  beforeEach(() => {
    document.head.innerHTML = '';
    window.__SITE__ = { url: 'https://ejemplo.test', name: 'MarcaTest' };
  });

  it('setSiteJsonLd emite WebSite + Organization en @graph', () => {
    setSiteJsonLd();
    const [data] = jsonLd();
    const graph = data['@graph'] as Array<Record<string, unknown>>;
    expect(graph.map((n) => n['@type'])).toEqual(['WebSite', 'Organization']);
    expect(graph[0].name).toBe('MarcaTest');
    expect(graph[0].url).toBe('https://ejemplo.test/');
    expect(graph[1].name).toBe('MarcaTest');
    expect(graph[1].url).toBe('https://ejemplo.test/');
    expect(graph[1].sameAs).toContain('https://github.com/1ndoryu');
  });

  it('setVstJsonLd emite SoftwareApplication con la URL canónica del VST', () => {
    setVstJsonLd('pulso');
    const [data] = jsonLd();
    expect(data['@type']).toBe('SoftwareApplication');
    expect(data.name).toBe('Pulso');
    expect(data.url).toBe('https://ejemplo.test/pulso');
    expect(data.applicationCategory).toBe('MusicApplication');
    expect(data.operatingSystem).toBe('Windows');
  });

  it('setVstJsonLd ignora rutas que no son VST y no pisa el JSON-LD actual', () => {
    setSiteJsonLd();
    setVstJsonLd('about');
    const [data] = jsonLd();
    expect(data['@graph']).toBeDefined();
  });

  it('removeJsonLd limpia los scripts', () => {
    setVstJsonLd('gramo');
    removeJsonLd();
    expect(jsonLd()).toHaveLength(0);
  });
});
