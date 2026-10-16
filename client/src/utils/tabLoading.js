// Loading screen written into a freshly opened tab, so it never sits on a blank white page
// while a report is being generated.
export function writeTabLoading(tab, message) {
  if (!tab) return;
  try {
    tab.document.open();
    tab.document.write(`<!doctype html><html><head><meta charset="utf-8"><title>${message}</title>
<style>
html,body{height:100%;margin:0}
body{display:grid;place-items:center;font-family:system-ui,sans-serif;background:#0f172a;color:#e2e8f0}
.box{text-align:center}
.spin{width:54px;height:54px;margin:0 auto 18px;border-radius:50%;border:5px solid rgba(255,255,255,.18);border-top-color:#38bdf8;animation:s .8s linear infinite}
p{margin:0;font-size:16px}
@keyframes s{to{transform:rotate(360deg)}}
</style></head><body><div class="box"><div class="spin" role="status" aria-label="Loading"></div><p>${message}</p></div></body></html>`);
    tab.document.close();
  } catch { /* tab not writable */ }
}
