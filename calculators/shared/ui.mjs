import {board,compare,linear,shiplap} from './math.mjs';
import {makePrintAccess} from './print-access.mjs';
const money=n=>n===null?'Not entered':n.toLocaleString('en-US',{style:'currency',currency:'USD'});
const num=n=>n===null?'Not entered':n.toLocaleString('en-US',{maximumFractionDigits:3});
const f={board:v=>{const a=board(v);return [['Board feet per piece',num(a.bf)+' BF'],['Total board feet',num(a.totalBf)+' BF'],['Total length',num(a.totalLf)+' ft'],['Estimated material cost',money(a.totalCost)]]},cost:v=>{const a=board(v);return [['Total material cost',money(a.totalCost)],['Cost per board',money(a.perPiece)],['Total board feet',num(a.totalBf)+' BF'],['Total linear feet',num(a.totalLf)+' ft']]},compare:v=>{const a=compare(v);return [['Quote A total',money(a.totalA)],['Quote B total',money(a.totalB)],['Quote A per board foot',money(a.perBfA)],['Quote B per board foot',money(a.perBfB)],['Lower material cost',a.cheaper],['Difference',money(a.savings)]]},linear:v=>{const a=linear(v);return [['Total linear feet',num(a.lf)+' ft'],['Surface area',a.sqft===null?'Not entered':num(a.sqft)+' sq ft'],['Estimated cost',money(a.cost)]]},shiplap:v=>{const a=shiplap(v);return [['Net wall area',num(a.net)+' sq ft'],['Full wall rows',num(a.rows)],['Length incl. extra material',num(a.withWaste)+' ft'],['Estimated boards to buy',num(a.boards)],['Estimated material cost',money(a.cost)]]}};

export function initCalculator({source=location.pathname, capture, storage, track, demo=false, printFn=()=>window.print()}={}) {
  const el=document.querySelector('#calculator-form'), button=document.querySelector('#print-calculation');
  const error=document.querySelector('#calc-error'), result=document.querySelector('#calc-output');
  let metrics=null;
  function update(){
    try {
      const values=Object.fromEntries(new FormData(el)); metrics=f[el.dataset.calc](values);
      result.replaceChildren(...metrics.map(([k,v])=>{
        const x=document.createElement('div'),dt=document.createElement('dt'),dd=document.createElement('dd');
        dt.textContent=k; dd.textContent=v; x.append(dt,dd); return x;
      }));
      error.textContent=''; button.disabled=false;
    } catch(e){ metrics=null; result.replaceChildren(); error.textContent=e.message; button.disabled=true; }
  }
  const sheet=document.createElement('section');
  sheet.className='bfi-print-sheet'; sheet.hidden=true; document.body.append(sheet);
  function text(tag,value,parent) {const node=document.createElement(tag); node.textContent=value; parent.append(node); return node;}
  function pairs(title,entries) {
    text('h2',title,sheet);
    const table=document.createElement('table'), tbody=document.createElement('tbody'); table.append(tbody); sheet.append(table);
    for (const [k,v] of entries) { const tr=document.createElement('tr'); const th=text('th',k,tr); th.scope='row'; text('td',v,tr); tbody.append(tr); }
  }
  function printEstimate(){
    update(); if(!metrics) return false;
    sheet.replaceChildren();
    const logo=document.createElement('img'); logo.src=document.querySelector('.bfi-logo-img')?.src || '/logo-horizontal.png'; logo.alt='BoardfootIndex.com'; sheet.append(logo);
    text('h1',document.querySelector('main h1').textContent+' — Material Estimate',sheet);
    text('p','Prepared: '+new Date().toLocaleDateString('en-US')+' • BoardfootIndex.com',sheet).className='bfi-print-meta';
    // Preserve labels, units and selected options exactly as the buyer sees them.
    const entries=[...el.querySelectorAll('.calc-field')].map(field=>{
      const control=field.querySelector('input,select');
      return [field.querySelector('label').textContent, control.tagName==='SELECT' ? control.selectedOptions[0].textContent : control.value.trim()||'Not entered'];
    });
    pairs('Project measurements & pricing',entries);
    pairs('Estimated results',metrics);
    text('h2','Calculation notes',sheet);
    for(const p of document.querySelectorAll('#calculation-method > p:not(.calc-source)')) text('p',p.textContent,sheet);
    text('p','Planning estimate only. Confirm dimensions, pricing, stock, taxes and delivery with your supplier before ordering.',sheet);
    text('p','Find suppliers: boardfootindex.com/georgia/',sheet);
    sheet.hidden=false; document.body.classList.add('bfi-printing-estimate');
    const cleanup=()=>{sheet.hidden=true;document.body.classList.remove('bfi-printing-estimate');};
    window.addEventListener('afterprint',cleanup,{once:true});
    try { printFn(); } catch(e) {cleanup();window.removeEventListener('afterprint',cleanup);throw e;}
    if(demo){cleanup();window.removeEventListener('afterprint',cleanup);}
    return true;
  }
  const access=makePrintAccess({source,print:printEstimate,capture,storage,track,demo});
  el.addEventListener('submit',e=>{e.preventDefault();update()});
  el.addEventListener('input',update);
  el.addEventListener('reset',()=>setTimeout(update,0));
  button.addEventListener('click',()=>{update(); if(metrics)access.request(button)});
  update();
  return {dispose(){access.dispose();sheet.remove();document.body.classList.remove('bfi-printing-estimate');}};
}
