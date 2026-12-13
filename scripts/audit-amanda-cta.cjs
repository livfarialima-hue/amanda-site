// Run after site:build with a local Chrome and playwright-core on NODE_PATH.
// No server, external tags, outbound beacons, patient data or WhatsApp navigation.
const {chromium} = require("playwright-core");
const fs = require("node:fs"), path = require("node:path"), assert = require("node:assert/strict");
const root = path.resolve("tmp/netlify-deploy");
const origin = "http://127.0.0.1:49899";
const routes = ["/blefaroplastia/", "/conteudos/quanto-custa-blefaroplastia-sao-paulo/"];
const errors = [];
async function verifyTransport(payload, key, id, url) {
  const {saveAttributionJourney,resolveAttributionJourney} = await import('../netlify/functions/lib/attribution-journey-store.mjs');
  const data = new Map();
  const getStoreImpl = () => ({
    get:async k=>data.get(k)?.data,
    getWithMetadata:async k=>data.get(k),
    setJSON:async(k,v,opts={})=>{
      if ((opts.onlyIfNew && data.has(k)) || (opts.onlyIfMatch && opts.onlyIfMatch!==data.get(k)?.etag)) return {modified:false};
      data.set(k,{data:structuredClone(v),etag:String(data.size+1)});
      return {modified:true};
    }
  });
  await saveAttributionJourney(payload,{getStoreImpl});
  const resolved = await resolveAttributionJourney(payload.token,{getStoreImpl,claimantId:'C1_'+'a'.repeat(43)});
  return resolved?.click_ids?.[key]===id && resolved.cta.page_path===url && resolved.first_touch.campaign_code==='G26BLEF';
}
async function check(browser, width, entry, mode, key) {
  const ctx = await browser.newContext({viewport:{width,height:844},hasTouch:width<700,isMobile:width<700,serviceWorkers:"block"});
  const id = "SimuladoTesteAbC1234567890";
  let count = 0;
  try {
    await ctx.route("**/*", route => {
      const u = new URL(route.request().url());
      if (u.origin !== origin || route.request().method() !== "GET") return route.abort();
      const file = path.join(root,u.pathname,u.pathname.endsWith("/")?"index.html":"");
      return file.startsWith(root+path.sep) && fs.existsSync(file) ? route.fulfill({path:file}) : route.abort();
    });
    await ctx.addInitScript(() => {
      window.probes = [];
      navigator.sendBeacon = (_,body) => { window.probes.push(JSON.parse(body)); return true; };
      document.addEventListener("click", e => { if(e.target.closest('a')) e.preventDefault(); },true);
    });
    const p = await ctx.newPage();
    p.setDefaultTimeout(5500);
    p.on("pageerror",e=>errors.push(e.message.slice(0,100)));
    for(const hop of [0,1]) {
      const url = routes[entry ^ hop];
      await p.goto(origin+url+(hop?"":"?utm_source=google&utm_medium=cpc&utm_campaign=G26BLEF&utm_content=123456789012&"+key+"="+id));
      if (!hop && mode!=="unset") await p.locator(mode==="denied"?".reject":".accept").click();
      const rows = await p.evaluate(() => {
        const hits = () => (window.dataLayer||[]).filter(x=>x[0]==="event"&&x[1]==="whatsapp_click").length;
        return [...document.querySelectorAll('a[data-track="whatsapp"]')].map(a=>{
          const n=hits(), b=window.probes.length;
          a.click();
          const u = new URL(a.href), msg=u.searchParams.get("text")||"";
          const payload=window.probes.at(-1);
          return {payload,host:u.hostname, ref:msg.includes("G26BLEF"), events:hits()-n, probes:window.probes.length-b,
            match:!!payload && msg.endsWith("JID: "+payload.token) && (msg.match(/JID:/g)||[]).length===1,
            click:payload?.click_ids, location:payload?.cta?.location, token:payload?.token};
        });
      });
      assert.ok(rows.length);
      assert.equal(new Set(rows.map(r=>r.token)).size,rows.length);
      for (const r of rows) {
        const transport = await verifyTransport(r.payload,key,id,url);
        const ok = transport && /^(wa\.me|api\.whatsapp\.com)$/.test(r.host) && r.ref && r.probes===1 && r.match &&
          r.events===(mode==="granted"?1:0) && r.click?.[key]===id;
        if (!ok) errors.push([width,entry,hop,mode,key,transport,r.location,r.ref,r.probes,r.match,r.events,r.click?.[key]===id]);
        count++;
      }
    }
  } finally {await ctx.close();}
  return count;
}
(async()=>{
  const b = await chromium.launch({executablePath:process.env.CHROME_PATH||"C:/Program Files/Google/Chrome/Application/chrome.exe",headless:true});
  let checked=0;
  try {
    for(const width of [390,1366]) for(const key of ["gclid","gbraid","wbraid"]) {
      const jobs=[0,1].flatMap(entry=>["unset","denied","granted"].map(mode=>check(b,width,entry,mode,key)));
      for(const n of await Promise.all(jobs)) checked+=n;
    }
  } finally {await b.close();}
  console.log({checked,failed:errors.length,sample:errors.slice(0,3)});
  assert.equal(errors.length,0);
})().catch(e=>{console.error(e);process.exitCode=1;});
