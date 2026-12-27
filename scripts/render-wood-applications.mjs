/* Static wood-application buying guides. Editorial content and SEO metadata only.
   Current supplier records, product offers and calculations are linked, never copied. */
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
const root=fileURLToPath(new URL('../',import.meta.url));
const read=p=>fs.readFileSync(path.join(root,p),'utf8');
const guides=JSON.parse(read('data/wood-applications.json'));
const seo=JSON.parse(read('data/seo-pages.json'));
const base='/projects/', origin='https://boardfootindex.com';
const E=s=>String(s).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;').replaceAll("'",'&#39;');
const text=s=>E(s);
const link=(l,cls='')=>'<a'+(cls?' class="'+cls+'"':'')+' href="'+E(l.href)+'">'+E(l.label)+'</a>';
const source=read('resources/index.html');
const fragment=re=>{const m=source.match(re);if(!m)throw Error('Shared Resources template missing '+re);return m[0]};
const analytics=fragment(/<!-- Google tag \(gtag.js\) -->[\s\S]+?<\/script>\s*<script>[\s\S]+?<\/script>/);
const font=fragment(/<link rel="preconnect" href="https:\/\/fonts.googleapis.com"[^>]*>\s*<link rel="preconnect" href="https:\/\/fonts.gstatic.com"[^>]*>\s*<link href="https:\/\/fonts.googleapis.com\/css2[^>]*>/);
const header=fragment(/<header class="bfi-site-header"[\s\S]+?<\/header>/).replace('class="bfi-nav-btn active" aria-current="page"','class="bfi-nav-btn active"');
const footer=fragment(/<footer class="bfi-site-footer"[\s\S]+?<\/footer>/).replace('<li><a href="/resources/">Buyer Resources</a></li>','<li><a href="/resources/">Buyer Resources</a></li>\n            <li><a href="/projects/">Wood Applications &amp; Buying Guides</a></li>');
const route=slug=>base+slug+'/';
const photo=(guide,cls='')=>'<div class="bfi-project-photo bfi-project-photo-'+guide.photo+(cls?' '+cls:'')+'" role="img" aria-label="'+E(guide.alt)+'"></div>';
function related(r){
 const v=seo[r].related;
 return '<!-- BFI:SEO-LINKS:START -->\n<section class="bfi-related-paths" id="related-resources" aria-labelledby="related-resources-heading">\n  <h2 id="related-resources-heading">'+E(v.heading)+'</h2>\n  <p>'+E(v.copy)+'</p>\n  <ul>\n'+v.links.map(l=>'    <li>'+link(l)+'</li>').join('\n')+'\n  </ul>\n</section>\n<!-- BFI:SEO-LINKS:END -->';
}
function page(r,name,body,slug){
 const {title,description}=seo[r],url=origin+r;
 const crumbs=[['Home','/'],['Resources','/resources/'],['Wood Applications',base],...(slug?[[name,r]]:[])];
 const breadcrumb=crumbs.map(([label,href],i)=>i===crumbs.length-1?'<span aria-current="page">'+E(label)+'</span>':'<a href="'+E(href)+'">'+E(label)+'</a>').join(' &rsaquo; ');
 const schema={'@context':'https://schema.org','@graph':[{'@type':slug?'WebPage':'CollectionPage','@id':url+'#webpage',url,name:title.replace(/ \| BoardfootIndex$/,''),description,breadcrumb:{'@id':url+'#breadcrumb'}},{'@type':'BreadcrumbList','@id':url+'#breadcrumb',itemListElement:crumbs.map(([label,href],i)=>({'@type':'ListItem',position:i+1,name:label,item:origin+href}))}]};
 return `<!DOCTYPE html>
<html lang="en">
<head>
  ${analytics}
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${E(title)}</title>
  <meta name="description" content="${E(description)}" />
  <link rel="canonical" href="${E(url)}" />
  <link rel="icon" type="image/png" href="/logo-icon.png" />
  <link rel="apple-touch-icon" href="/apple-touch-icon.png" />
  <meta property="og:type" content="website" />
  <meta property="og:url" content="${E(url)}" />
  <meta property="og:title" content="${E(title)}" />
  <meta property="og:description" content="${E(description)}" />
  <script type="application/ld+json">${JSON.stringify(schema)}</script>
  ${font}
  <link rel="stylesheet" href="/assets/bfi-design-system.css" />
  <link rel="stylesheet" href="/assets/bfi-info-pages.css" />
  <link rel="stylesheet" href="/projects/style.css" />
</head>
<body class="bfi-info-page bfi-project-page">
  ${header}
  <section class="bfi-page-banner">
    <div class="container">
      <div class="bfi-page-banner-inner">
        <div class="bfi-banner-line">
          <h1>${E(name)}</h1>
          <div class="breadcrumb" aria-label="Breadcrumb">${breadcrumb}</div>
        </div>
        <p>${E(slug?guides[slug].summary:'Choose the right material, estimate what to buy and find Georgia suppliers for your wood application.')}</p>
      </div>
    </div>
  </section>
  <main class="container">
${body}
${related(r)}
  </main>
  ${footer}
</body>
</html>
`;
}
function renderHub(){
 const cards=Object.entries(guides).map(([slug,g])=>`      <a class="bfi-project-card" href="${route(slug)}" aria-label="${E(g.name)} buying guide">
        ${photo(g)}
        <div class="bfi-project-card-body"><h2>${E(g.name)}</h2><p>${E(g.summary)}</p><span class="bfi-project-card-action">View Buying Guide <span aria-hidden="true">→</span></span></div>
      </a>`).join('\n');
 return page(base,'Wood Applications & Buying Guides',`    <section aria-label="Choose a wood application">
      <div class="bfi-project-grid">
${cards}
      </div>
    </section>`);
}
function renderGuide(slug,g){
 const body=`    <a class="bfi-project-back" href="${base}">← All Wood Applications &amp; Buying Guides</a>
    <section class="bfi-project-intro" aria-labelledby="buyer-intro">
      ${photo(g,'bfi-project-intro-photo')}
      <div class="bfi-project-intro-copy">
        <h2 id="buyer-intro">Choosing the right wood</h2>
        <p>${E(g.intro)}</p>
        <div class="bfi-info-links">${link(g.tools[0],'btn btn-primary')} ${link({href:'#suppliers',label:'Find supplier options'},'btn btn-outline')}</div>
        <p class="bfi-project-photo-note">Illustrative project image; not an actual supplier listing.</p>
      </div>
    </section>
    <nav class="bfi-project-jump" aria-label="Buying guide sections">
      <a href="#materials">Wood options</a><a href="#what-to-check">What to check</a><a href="#estimate">Estimate quantities</a><a href="#prices">Compare prices</a><a href="#suppliers">Find suppliers</a>
    </nav>
    <section class="bfi-project-section" id="materials" aria-labelledby="materials-heading">
      <h2 id="materials-heading">Wood and material options</h2>
      <div class="bfi-material-grid">
        ${g.materials.map(([label,detail,check])=>'<article class="bfi-material"><h3>'+E(label)+'</h3><p>'+E(detail)+'</p><p class="bfi-material-check"><strong>What to check:</strong> '+E(check)+'</p></article>').join('\n        ')}
      </div>
    </section>
    <section class="bfi-project-section" id="what-to-check" aria-labelledby="check-heading">
      <h2 id="check-heading">What to confirm before buying</h2>
      <ul class="bfi-project-checks">${g.checks.map(x=>'<li>'+E(x)+'</li>').join('')}</ul>
      <p class="bfi-project-caution"><strong>Important:</strong> ${E(g.caution)}</p>
    </section>
    <section class="bfi-project-section" id="estimate" aria-labelledby="estimate-heading">
      <h2 id="estimate-heading">${E(g.estimate.heading)}</h2>
      <div class="bfi-project-estimate">
        <div><p class="bfi-example-inputs">${E(g.estimate.inputs)}</p><ol>${g.estimate.steps.map(s=>'<li>'+E(s)+'</li>').join('')}</ol><p class="bfi-project-small">${E(g.estimate.note)}</p></div>
        <div class="bfi-project-toolbox"><h3>Free estimating tools</h3>${g.tools.map(l=>link(l,'btn btn-primary')).join('\n')}</div>
      </div>
    </section>
    <section class="bfi-project-section" id="prices" aria-labelledby="prices-heading">
      <h2 id="prices-heading">Compare prices and quotes</h2>
      <div class="bfi-project-surface"><p>${E(g.pricing)}</p><div class="bfi-info-links">${link({href:'/products/',label:'Browse current wood product listings'},'btn btn-primary')} ${link({href:'/calculators/price-comparison/',label:'Compare supplier quotes'},'btn btn-outline')}</div></div>
    </section>
    <section class="bfi-project-section" id="suppliers" aria-labelledby="suppliers-heading">
      <h2 id="suppliers-heading">Where to buy in Georgia</h2>
      <p class="bfi-project-section-copy">Start with these relevant directory listings. Contact suppliers to verify the exact item, grade, stock and current pricing. These are starting points, not a complete inventory or a recommendation of one supplier over another.</p>
      <div class="bfi-project-suppliers">${g.suppliers.map(s=>'<article class="bfi-project-supplier"><div><h3>'+E(s.label)+'</h3><p>'+E(s.note)+'</p></div>'+link({href:s.href,label:'View supplier listing'},'btn btn-primary')+'</article>').join('\n')}</div>
      <div class="bfi-info-links bfi-all-suppliers">${link({href:'/georgia/',label:'Browse all Georgia suppliers'},'btn btn-outline')} ${link({href:'/georgia/#price-alerts',label:'Free lumber price alerts'},'btn btn-outline')}</div>
    </section>
    <section class="bfi-project-references" aria-label="Buying guide references">
      <h2>Material references</h2>
      <ul>${g.sources.map(s=>'<li>'+link(s)+'</li>').join('')}<li><a href="/resources/">BoardfootIndex lumber sizes, grades and price units</a></li></ul>
    </section>`;
 return page(route(slug),g.name,body,slug);
}
const outputs={[base]:renderHub(),...Object.fromEntries(Object.entries(guides).map(([slug,g])=>[route(slug),renderGuide(slug,g)]))};
const errors=[];
for(const [r,html] of Object.entries(outputs)){
 const filename=path.join(root,r.slice(1),'index.html');
 const prior=fs.existsSync(filename)?fs.readFileSync(filename,'utf8'):'';
 if(html!==prior){if(process.argv.includes('--check')) errors.push(r); else {fs.mkdirSync(path.dirname(filename),{recursive:true});fs.writeFileSync(filename,html)}}
}
if(errors.length){console.error('Wood guides out of sync: '+errors.join(', '));process.exitCode=1}
else console.log('Wood application guides synchronized: '+Object.keys(outputs).length+' pages.');
