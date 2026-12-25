// Shared first-use capture; never store an email in localStorage or send it to analytics.
export const PRINT_KEY = 'bfi.calculatorPrintUnlocked.v1';
export const PATHS = ['/calculators/board-foot/','/calculators/lumber-cost/','/calculators/price-comparison/','/calculators/linear-feet/','/calculators/shiplap/','/calculators/project-estimator/'];
const endpoint = '/api/calculator-print';
export const normalizeEmail = raw => String(raw).trim().toLowerCase();
export const validEmail = email => email.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
let sessionUnlocked = false;
export function browserStorage() { try { return window.localStorage; } catch { return null; } }
export function isUnlocked(storage = browserStorage()) {
  try { return sessionUnlocked || storage?.getItem(PRINT_KEY) === '1'; } catch { return sessionUnlocked; }
}
export function rememberUnlock(storage = browserStorage()) {
  sessionUnlocked = true;
  try { storage?.setItem(PRINT_KEY,'1'); } catch { /* current page still works */ }
}
export async function captureEmail(raw, source, fetcher = globalThis.fetch) {
  const email = normalizeEmail(raw);
  if (!validEmail(email)) throw Error('Enter a valid email address.');
  if (!PATHS.includes(source)) throw Error('Invalid calculator source.');
  const abort = new AbortController(), timeout = setTimeout(() => abort.abort(),10000);
  try {
    const response = await fetcher(endpoint, {
      method:'POST', credentials:'same-origin', headers:{'Content-Type':'application/json'},
      body:JSON.stringify({p_email:email,p_source_page:source}), signal:abort.signal
    });
    if (response.status === 429) { const e = Error('Please wait before trying again.'); e.code = 'rate-limit'; throw e; }
    if (!response.ok || await response.json() !== true) throw Error('Capture not confirmed.');
    return true;
  } finally { clearTimeout(timeout); }
}
export function trackPrint(event, source) {
  try { if (typeof window.gtag === 'function') window.gtag('event',event,{calculator_page:source}); }
  catch { /* analytics must never prevent printing */ }
}
export function makePrintAccess({source, print, capture = captureEmail, storage = browserStorage(), track = trackPrint, demo = false}) {
  let dialog, pending = false, trigger;
  const runPrint = () => { if (print() !== false) track('calculator_print_requested',source); };
  function createDialog() {
    dialog = document.createElement('dialog');
    dialog.className = 'bfi-print-dialog';
    dialog.setAttribute('aria-labelledby','bfi-print-dialog-title');
    dialog.innerHTML = '<form class="bfi-print-form"><h2 id="bfi-print-dialog-title">Your Free Project Estimate</h2><p>Enter your email address to print or save a professional copy of your project estimate. You only need to do this once on this browser.</p><label for="bfi-print-email">Email address</label><input id="bfi-print-email" name="email" type="email" maxlength="254" required autocomplete="email" placeholder="you@example.com"><p class="bfi-print-note">Always free. No account required. Your email is saved for print access only. No estimate is emailed. Marketing updates are optional. <a href="/calculators/#price-alerts">Price alerts</a> are a separate optional sign-up.</p><p class="bfi-print-status" role="alert" aria-live="polite"></p><div class="bfi-print-buttons"><button type="button" class="bfi-print-cancel">Cancel</button><button type="submit" class="bfi-print-submit">Continue to Print / Save</button></div></form>';
    if (demo) {
      dialog.querySelector('.bfi-print-note').textContent = 'Offline demonstration: use a sample email such as demo@example.com. Nothing is saved to any external service.';
    }
    document.body.append(dialog);
    const form = dialog.querySelector('form'), input = form.elements.email, status = dialog.querySelector('.bfi-print-status'), submit = dialog.querySelector('.bfi-print-submit'), cancel = dialog.querySelector('.bfi-print-cancel');
    cancel.addEventListener('click',()=>{ if(!pending) dialog.close(); });
    dialog.addEventListener('cancel',e=>{ if(pending) e.preventDefault(); });
    dialog.addEventListener('close',()=>{ input.value=''; status.textContent=''; trigger?.focus(); });
    form.addEventListener('submit',async e=>{
      e.preventDefault();
      if(pending) return;
      const email = normalizeEmail(input.value);
      if(!validEmail(email)){ status.textContent='Enter a valid email address.'; return; }
      pending=true; submit.disabled=true; cancel.disabled=true; input.readOnly=true; submit.textContent='Preparing estimate…'; status.textContent='';
      let confirmed=false;
      try {
        confirmed=await capture(email,source)===true;
        if (!confirmed) throw Error('Capture not confirmed.');
        rememberUnlock(storage);
        track('calculator_print_unlock_success',source);
      } catch (error) {
        status.textContent=error?.code === 'rate-limit' ? 'Please wait a few minutes before trying again. Your results are still available.' : 'We could not prepare your print estimate. Please try again. Your results are still available.';
        track('calculator_print_unlock_error',source);
      } finally {
        pending=false; submit.disabled=false; cancel.disabled=false; input.readOnly=false; submit.textContent='Continue to Print / Save';
      }
      if (confirmed) { dialog.close(); runPrint(); }
    });
  }
  return {
    request(button) {
      if (pending) return;
      if(isUnlocked(storage)) { runPrint(); return; }
      trigger=button;
      if(!dialog) createDialog();
      if(!dialog.open) {
        dialog.showModal();
        dialog.querySelector('input').focus();
        track('calculator_print_unlock_open',source);
      }
    },
    dispose(){ if(dialog?.open) dialog.close(); dialog?.remove(); }
  };
}
