/** Render only search metadata and static, editorial navigation. Product and price SSOT unchanged. */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../', import.meta.url));
const origin = 'https://boardfootindex.com';
const manifest = JSON.parse(fs.readFileSync(path.join(root, 'data/seo-pages.json'), 'utf8'));
const start = '<!-- BFI:SEO-LINKS:START -->';
const end = '<!-- BFI:SEO-LINKS:END -->';
const escape = value => value.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;').replaceAll("'", '&#39;');
const decode = value => value.replaceAll('&amp;', '&').replaceAll('&#39;', "'").replaceAll('&quot;', '"');
const exactlyOne = (html, pattern, replacement, label) => {
  if ([...html.matchAll(pattern)].length !== 1) throw Error('Expected one ' + label);
  return html.replace(pattern, replacement);
};
const pageTypes = ['WebPage', 'CollectionPage'];
const canonical = url => origin + url;
const isPage = node => pageTypes.includes(node['@type']);
function updateSchema(html, route, seo) {
  let pagesFound = 0;
  const name = seo.title.replace(/ \| BoardfootIndex$/, '');
  const visibleCrumb = html.match(/<span aria-current="page">([^<]+)<\/span>/);
  const rendered = html.replace(/(<script\b[^>]*type="application\/ld\+json"[^>]*>)([\s\S]*?)(<\/script>)/g, (whole, open, body, close) => {
    const document = JSON.parse(body);
    let nodes = document['@graph'] || [document];
    if (route === '/' && !nodes.some(isPage)) {
      if (!document['@graph'] || !nodes.some(n => n['@id'] === origin + '/#website')) throw Error('Missing homepage website graph');
      nodes.push({'@type':'WebPage','@id': origin + '/#webpage', url: origin + '/', name, description: seo.description, isPartOf:{'@id':origin+'/#website'}});
    }
    for (const node of nodes) {
      if (!isPage(node)) continue;
      pagesFound++;
      if (node.url !== canonical(route)) throw Error('Unexpected page URL on '+route);
      node.name = name;
      node.description = seo.description;
    }
    let output = document;
    // Add matching structured breadcrumb only for calculator pages with a visible crumb.
    if (route.startsWith('/calculators/') && route !== '/calculators/' && !nodes.some(n => n['@type'] === 'BreadcrumbList')) {
      if (!visibleCrumb || nodes.length !== 1 || !isPage(nodes[0])) throw Error('Unexpected calculator breadcrumb structure '+route);
      const { '@context': context, ...page } = nodes[0];
      const url = canonical(route);
      page['@id'] = url + '#webpage';
      page.breadcrumb = {'@id':url+'#breadcrumb'};
      const crumbs = [['Home','/'], ['Calculators','/calculators/'], [decode(visibleCrumb[1]),route]];
      output = {'@context':context, '@graph':[page, {'@type':'BreadcrumbList','@id':url+'#breadcrumb',itemListElement:crumbs.map(([label, href], i)=>({'@type':'ListItem',position:i+1,name:label,item:canonical(href)}))}]};
    }
    const leading = body.match(/^\s*/)[0], trailing = body.match(/\s*$/)[0];
    const pretty = body.includes('\n');
    const indent = pretty ? (leading.split('\n').at(-1) || '') : '';
    const serialized = pretty ? JSON.stringify(output,null,2).replaceAll('\n','\n'+indent) : JSON.stringify(output);
    return open + leading + serialized + trailing + close;
  });
  if (pagesFound !== 1) throw Error('Expected one page schema on '+route);
  return rendered;
}
function renderLinks(html, related) {
  const block = start + '\n<section class="bfi-related-paths" id="related-resources" aria-labelledby="related-resources-heading">\n' +
    '  <h2 id="related-resources-heading">'+escape(related.heading)+'</h2>\n' +
    '  <p>'+escape(related.copy)+'</p>\n  <ul>\n' +
    related.links.map(link=>'    <li><a href="'+escape(link.href)+'">'+escape(link.label)+'</a></li>').join('\n')+
    '\n  </ul>\n</section>\n'+end;
  const startCount = html.split(start).length-1, endCount = html.split(end).length-1;
  if (startCount || endCount) {
    if (startCount !== 1 || endCount !== 1 || html.indexOf(start) > html.indexOf(end)) throw Error('Invalid SEO link markers');
    return html.slice(0,html.indexOf(start)) + block + html.slice(html.indexOf(end)+end.length);
  }
  if ([...html.matchAll(/<\/main>/g)].length !== 1) throw Error('Expected one main closing tag');
  const mainEnd = html.indexOf('</main>');
  const mainStart = html.indexOf('<main');
  const lead = /<section\b[^>]*\bid="(?:supplier-participation|price-alerts)"[^>]*>/.exec(html.slice(mainStart,mainEnd));
  const insertion = lead ? mainStart+lead.index : mainEnd;
  return html.slice(0,insertion) + block + '\n' + html.slice(insertion);
}
const sitemap = fs.readFileSync(path.join(root,'sitemap.xml'),'utf8');
const routes = [...sitemap.matchAll(/<loc>([^<]+)<\/loc>/g)].map(m=>new URL(m[1]).pathname);
if (routes.length !== Object.keys(manifest).length || new Set(routes).size !== routes.length || routes.some(r=>!manifest[r])) throw Error('SEO manifest and sitemap mismatch');
const errors = [];
for (const [route, seo] of Object.entries(manifest)) {
  const file = path.join(root, route.slice(1),'index.html');
  const original = fs.readFileSync(file,'utf8');
  let html = exactlyOne(original,/<title>[^<]*<\/title>/g,()=>'<title>'+escape(seo.title)+'</title>',route+' title');
  for (const [attribute,value] of [['name="description"',seo.description],['property="og:title"',seo.title],['property="og:description"',seo.description]]) {
    const expression = new RegExp('(<meta\\s+'+attribute+'\\s+content=")[^"]*(")', 'g');
    html = exactlyOne(html,expression,(_,a,b)=>a+escape(value)+b,route+' '+attribute);
  }
  html = updateSchema(html,route,seo);
  html = renderLinks(html,seo.related);
  if (html !== original) {
    if (process.argv.includes('--check')) errors.push(route);
    else fs.writeFileSync(file,html);
  }
}
if (errors.length) { console.error('SEO output out of sync:',errors.join(', ')); process.exitCode=1; }
else console.log('SEO metadata and related links synchronized for '+routes.length+' pages.');
