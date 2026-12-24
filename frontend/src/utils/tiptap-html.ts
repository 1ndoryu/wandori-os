/* Conversor TipTap JSON -> HTML (sin editor): lo comparten la pagina de
 * articulo y el lector del OS. Todo consumo pasa por appendSanitizedHtml. */

export function tiptapToHtml(content: Record<string, unknown>): string {
  if (!content || typeof content !== 'object') return '';
  const doc = content as { type?: string; content?: Array<Record<string, unknown>> };
  if (!doc.content) return '';

  function renderNode(node: Record<string, unknown>): string {
    const type = node.type as string;
    const attrs = (node.attrs || {}) as Record<string, string>;
    const children = (node.content || []) as Array<Record<string, unknown>>;
    const marks = (node.marks || []) as Array<Record<string, unknown>>;
    const text = node.text as string | undefined;

    if (type === 'text' && text !== undefined) {
      let html = text;
      for (const mark of marks) {
        if (mark.type === 'bold') html = `<strong>${html}</strong>`;
        if (mark.type === 'italic') html = `<em>${html}</em>`;
        if (mark.type === 'code') html = `<code>${html}</code>`;
        if (mark.type === 'link') {
          const href = (mark.attrs as Record<string, string>)?.href || '#';
          html = `<a href="${href}" target="_blank" rel="noopener noreferrer">${html}</a>`;
        }
      }
      return html;
    }

    const inner = children.map(renderNode).join('');
    switch (type) {
      case 'paragraph': return `<p>${inner}</p>`;
      case 'heading': return `<h${attrs.level || '2'}>${inner}</h${attrs.level || '2'}>`;
      case 'bulletList': return `<ul>${inner}</ul>`;
      case 'orderedList': return `<ol>${inner}</ol>`;
      case 'listItem': return `<li>${inner}</li>`;
      case 'blockquote': return `<blockquote>${inner}</blockquote>`;
      case 'codeBlock': return `<pre><code>${inner}</code></pre>`;
      case 'horizontalRule': return '<hr>';
      case 'hardBreak': return '<br>';
      case 'image': return `<img src="${attrs.src}" alt="${attrs.alt || ''}" loading="lazy" />`;
      default: return inner;
    }
  }
  return doc.content.map(renderNode).join('');
}
