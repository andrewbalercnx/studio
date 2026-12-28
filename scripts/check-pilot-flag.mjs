// Exercise the real client hook without Firebase credentials or network access.
import assert from 'node:assert/strict';
import { build } from 'esbuild';
import { chromium } from 'playwright';

const bundle = await build({
  stdin: { resolveDir: process.cwd(), loader: 'jsx', contents: `
    import {createRoot} from 'react-dom/client';
    import {useFeatureFlag} from '@/hooks/use-feature-flag';
    const root=createRoot(document.querySelector('#root'));
    function Probe() {
      const {enabled,loading}=useFeatureFlag('storypic_phase0');
      window.samples.push({enabled,loading});
      return <output>{loading?'pending':enabled?'illustrated':'classic'}</output>;
    }
    window.switchUser=(uid,fail=false)=>{
      window.samples=[];
      window.identity=uid?{uid,getIdToken:async()=>{if(fail) throw Error('offline');return uid}}:null;
      root.render(<Probe/>);
    };
  ` },
  bundle: true, write: false, jsx: 'automatic',
  define: { 'process.env.NODE_ENV': '"production"' },
  plugins: [{ name: 'offline', setup(ctx) {
    ctx.onResolve({filter:/^@\/firebase\/auth\/use-user$/},()=>({path:'auth',namespace:'fixture'}));
    ctx.onLoad({filter:/.*/,namespace:'fixture'},()=>({contents:'export const useUser=()=>({user:window.identity,loading:false})'}));
  }}],
});
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined});
try {
  const page=await browser.newPage();
  page.setDefaultTimeout(5000);
  const unexpected=[];
  await page.route('**/*',route=>{
    const req=route.request();
    if(req.url()==='http://localhost/') return route.fulfill({contentType:'text/html',body:'<div id="root"></div>'});
    if(req.url()==='http://localhost/api/flags' && req.method()==='GET'){
      const auth=req.headers().authorization;
      if(auth==='Bearer unavailable')return route.fulfill({status:503});
      return route.fulfill({json:{ok:true,flags:{storypic_phase0:auth==='Bearer pilot'}}});
    }
    unexpected.push(req.url());
    return route.abort();
  });
  await page.goto('http://localhost/');
  await page.addScriptTag({content:bundle.outputFiles[0].text});
  for(const [uid,fail] of [[null],['pilot',true],['pilot'],['other'],['pilot'],[null],['unavailable']]){
    const active=uid==='pilot' && !fail;
    await page.evaluate(args=>window.switchUser(...args),[uid,fail]);
    await page.waitForFunction(expected=>window.samples.length && !window.samples.at(-1).loading &&
      document.querySelector('output').textContent===expected,active?'illustrated':'classic');
    if(!active)assert.equal(await page.evaluate(()=>window.samples.some(s=>s.enabled)),false);
  }
  assert.deepEqual(unexpected,[]);
  console.log('Pilot flag passed anonymous, missing token, restored token, account switch, logout and service failure');
} finally { await browser.close(); }
