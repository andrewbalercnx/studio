// Mount the production player and PhaseShell with inert service adapters.
// No login, live requests, generation or account changes.
import assert from 'node:assert/strict';
import { build } from 'esbuild';
import { chromium } from 'playwright';
import postcss from 'postcss';
import tailwind from 'tailwindcss';
import { readFile, mkdir } from 'node:fs/promises';

const mocks = {
  'next/navigation': 'export const usePathname=()=>"/child/sam/create/story"',
  'next/link': 'export default "a"',
  'next/image': 'export const getImageProps=props=>({props})',
  '@/hooks/use-feature-flag': 'export const useFeatureFlag=()=>({enabled:window.flag})',
  '@/firebase': 'export const useFirestore=()=>null',
  'firebase/firestore': 'export const doc=()=>null',
  '@/lib/firestore-hooks': 'export const useDocument=()=>({data:{displayName:"Pip",description:"A little bird who loves to sing.",likeness:{avatar:"/phase0/sing.webp"}}})',
  '@/hooks/use-choice-animation': 'export const useChoiceAnimation=()=>({optionStyle:()=>undefined,run:async()=>{}})',
  '@/hooks/use-turn-voice': 'export const useTurnVoice=()=>({say:key=>window.heard.push(key),stop:()=>{}});export const wordStarts=()=>[]',
  '@/hooks/use-background-music': 'export const useBackgroundMusic=()=>{}',
  '@/components/phase0/use-companions': 'export const useCompanions=()=>window.cast??["/phase0/sing.webp","/phase0/tap.webp"]',
  '@/components/asks/ask-grown-up': 'export const AskGrownUp=()=>null',
  '@/lib/analytics': 'export const track=()=>{};export const ANALYTICS_EVENTS={}',
  '@/lib/api': `export class StoryPicApiError extends Error {}
    export const kidSafeMessage=()=>"Try again";
    export const api={speak:async()=>{throw Error('Offline')},stories:{music:async()=>({}),get:async()=>({story:{newFriends:window.friends||[]}})},people:{keepFriend:async(id,keep)=>window.kept.push([id,keep]),waitingAnimations:async()=>({playing:{url:window.animation}})}}`,
  '@/hooks/use-stories': `export const useStoryDoc=()=>({data:{childId:'sam',status:window.statusValue,modeId:'guided'}});
    export const useStoryTurns=()=>({turns:window.turns});
    export const useSendTurn=()=>({send:async(index,input)=>{window.sent.push({index,input});return true}})`,
};
const bundle = await build({
  stdin: { resolveDir: process.cwd(), loader:'jsx', contents:`
    import {createRoot} from 'react-dom/client';
    import {PhaseShell} from '@/components/phase0/theme';
    import {StoryPlay} from '@/components/creation/story-play';
    const root=createRoot(document.querySelector('#root'));
    window.sent=[];window.heard=[];
    window.render=(flag,turns,status='creating')=>{
      Object.assign(window,{flag,turns,statusValue:status});
      root.render(<PhaseShell><main><StoryPlay storyId={window.id||"test"} key={window.mount} child={{id:"sam",displayName:"Sam",likeness:{avatar:"/phase0/sing.webp"}}}
        homeHref="/child/sam" onComplete={id=>{window.completed=id;window.calls=(window.calls||0)+1}}/></main></PhaseShell>);
    }` },
  outdir: 'out', bundle: true, write: false, jsx:'automatic',
  define: {'process.env.NODE_ENV':'"production"'},
  plugins: [{name:'offline',setup(ctx){
    ctx.onResolve({filter:/.*/}, ({path}) => Object.hasOwn(mocks,path) ? {path,namespace:'fixture'} : undefined);
    ctx.onResolve({filter:/^\/phase0\//},({path})=>({path,external:true}));
    ctx.onLoad({filter:/.*/,namespace:'fixture'},({path})=>({contents:mocks[path]}));
  }}]
});
const base = await postcss([tailwind('./tailwind.config.ts')]).process(await readFile('src/app/globals.css','utf8'),{from:undefined});
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH || undefined});
const output=process.env.STORY_SHOTS;
if(output) await mkdir(output,{recursive:true});
try {
  const clip=process.env.STORY_PERF_CLIP;
  const compare=clip && process.env.STORY_COMPARE_MOTION==='1';
  const runs=compare
    ? [true,false,false,true,true,false,false,true,true,false].map(old=>({width:390,flag:true,old}))
    : clip?[false,true,true,false,false,true].map(flag=>({width:390,flag})):[390,1180,320,768,1024].map(width=>({width}));
  for(const {width,flag,old} of runs) {
    const page=await browser.newPage({viewport:{width,height:width===320?640:width===768?1024:width===1024?768:760}});
    page.setDefaultTimeout(5000);
    const errors=[];
    page.on('pageerror',e=>errors.push(e.message));
    await page.route('**/*',async r=>{
      const url=new URL(r.request().url());
      if(url.origin==='http://localhost' && url.pathname==='/')return r.fulfill({contentType:'text/html',body:'<!doctype html><div id="root"></div>'});
      if(clip && url.href==='http://localhost/dance.webm')return r.fulfill({path:clip});
      if(clip && url.pathname.endsWith('.webp'))await new Promise(done=>setTimeout(done,800));
      if(url.origin==='http://localhost' && /^\/phase0\/[\w-]+\.webp$/.test(url.pathname))return r.fulfill({path:'public'+url.pathname});
      errors.push(url.pathname);
      return r.abort();
    });
    const start=performance.now();
    await page.goto('http://localhost/');
    if(clip)await page.evaluate(()=>window.animation='/dance.webm');
    await page.addStyleTag({content:base.css});
    for(const file of bundle.outputFiles) {
      if(file.path.endsWith('.css')) await page.addStyleTag({content:file.text});
      else await page.addScriptTag({content:file.text});
    }
    const render=(flag,turns,status)=>page.evaluate(args=>window.render(...args),[flag,turns,status]);
    const check=async name=>{
      await page.waitForTimeout(280);
      assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth-innerWidth),0,name);
      if(output)await page.screenshot({path:output+'/'+width+'-'+name+'.jpg',fullPage:true});
    };
    const first={index:0,kind:'prompt',role:'ai',promptDisplay:'Where shall we go?',options:[{display:'A castle',id:'a'},{display:'The forest',id:'b'}],expects:'choice',progress:{step:1,of:3},narration:{optionUrls:{}}};
    const option=page.getByTestId('story-option').first();
    if(clip){
      // Recreate the previous transforms in the test page only.
      if(old) await page.addStyleTag({content:`
        [data-scene] .sp-play .sp-question { animation: sp-enter .22s ease-out !important; }
        .sp-play [data-testid="story-option-card"]:has([aria-pressed="true"]) { --tw-translate-y: -.5rem !important; }
      `});
      await render(flag,[first]);
      await option.waitFor();
      const ready=Math.round(performance.now()-start);
      await option.click();
      await page.getByTestId('story-option-choose').waitFor();
      const selected=Math.round(performance.now()-start);
      const confirmed=performance.now();
      await page.getByTestId('story-option-choose').click();
      await page.getByTestId('story-thinking').waitFor();
      await page.waitForFunction(()=>document.querySelector('video')?.currentTime>0);
      console.log(JSON.stringify({flag,old,ready,selected,delta:selected-ready,dance:Math.round(performance.now()-confirmed)}));
      assert.deepEqual(errors,[]);
      await page.close();
      continue;
    }
    await render(false,[first]);
    await option.click();
    assert.equal(await page.locator('.paper-sky').count(),0);
    await check('original');
    await render(true,[first]);
    await page.locator('.sp-play').waitFor();
    await page.getByTestId('story-option-choose').waitFor();
    assert.deepEqual(await page.evaluate(()=>window.sent),[]);

    await check('selected');
    assert.equal(await option.evaluate(el=>new DOMMatrix(getComputedStyle(el.parentElement).transform).m42),0);
    assert.deepEqual(await page.evaluate(()=>window.heard), ['prompt','a']);
    if (width >= 390) assert(await page.evaluate(()=>document.documentElement.scrollHeight <= innerHeight));
    assert.equal(await page.locator('.paper-sky').getAttribute('data-setting'), null);
    await page.mouse.move(width-2, 400);
    await page.waitForFunction(()=>Number(document.querySelector('.sp-play').style.getPropertyValue('--view-x')) > 0);
    await page.getByText('Pause scenery').click();
    await page.waitForFunction(()=>!document.querySelector('.sp-play').style.getPropertyValue('--view-x'));
    await page.getByText('Resume scenery').click();
    await page.getByTestId('story-option-choose').click();
    await page.getByTestId('story-thinking').waitFor();
    await check('waiting');
    const answer={index:1,kind:'input',role:'child',inputDisplay:'A castle'};
    const next={...first,index:2,progress:{step:2,of:3},introducedCast:['pip'],promptDisplay:'Who will help Pip?',narration:null,acceptsText:false,options:[{id:'owl',display:'An owl'},{id:'rabbit',display:'A rabbit'},{id:'dragon',display:'A dragon'}]};
    await render(true,[first,answer,next]);
    await page.locator('[data-setting=castle]').waitFor();
    await page.getByTestId('character-introduction').waitFor();
    await check('meet');
    await page.getByTestId('character-introduction-continue').click();
    await page.getByText('Who will help Pip?').waitFor();
    await check('choices');
    await option.click();
    await page.getByTestId('story-thinking').waitFor();
    await render(true,[answer,{...next,index:4,introducedCast:[],expects:'castPick',options:[{id:'sam',display:'Sam'},{id:'pip',display:'Pip'}]}]);
    await page.getByText('Pip',{exact:true}).click();
    await check('cast');
    await page.getByText("Let's go!").click();
    await page.getByTestId('story-thinking').waitFor();
    const idea={...first,index:6,expects:'text',options:null,promptDisplay:'What happens next?'};
    await render(true,[answer,idea]);
    await page.getByLabel('Your idea').fill('Fly away');
    await render(false,[answer,idea]);
    await page.locator('.bg-cream textarea').waitFor();
    assert.equal(await page.getByLabel('Your idea').inputValue(),'Fly away');
    await page.getByText('Send my idea').click();
    await page.getByTestId('story-thinking').waitFor();
    assert.deepEqual(await page.evaluate(()=>window.sent),[
      {index:0,input:{kind:'choice',optionId:'a'}},{index:2,input:{kind:'choice',optionId:'owl'}},
      {index:4,input:{kind:'castPick',castIds:['sam','pip']}},{index:6,input:{kind:'text',text:'Fly away'}}
    ]);
    await page.emulateMedia({reducedMotion:'reduce'});
    await render(true,[answer],'finishing');
    await page.getByTestId('story-thinking').waitFor();
    await page.locator('.sp-play').waitFor();
    assert.equal(await page.getByText('Pause scenery').isVisible(),false);
    assert.equal(await page.locator('.paper-sky .plane').first().evaluate(el=>getComputedStyle(el).animationName),'none');
    await render(true,[answer],'failed');
    await page.getByText('Try Again').waitFor();
    assert.equal(await page.evaluate(()=>window.sent.length),4);
    if (width!==320) await page.emulateMedia({reducedMotion:'no-preference'});
    const history = width===320 ? [answer] : [first,answer,next,{...answer,index:3,inputDisplay:'An owl'}];
    await render(true,history,'complete');
    await page.getByText('You did it, Sam!').waitFor();
    await check('ending');
    assert.equal(await page.locator('.ending-cast .sp-dance > img').count(),2);
    if (width===320) assert.equal(await page.locator('.ending-cast video').count(),0);
    await page.getByText('My choices',{exact:true}).click();
    await page.getByText('A castle',{exact:true}).waitFor();
    await check('recap');
    if(width!==320) {
      await page.getByText('Next',{exact:true}).click();
      await page.getByText('An owl',{exact:true}).waitFor();
      await page.getByText('Previous',{exact:true}).click();
      await page.getByText('Next',{exact:true}).click();
    }
    await page.getByRole('button',{name:'Continue',exact:true}).click();
    await page.waitForFunction(()=>window.completed==='test');
    await page.evaluate(()=>{window.mount='reload';window.render(true,window.turns,'complete')});
    await page.waitForFunction(()=>window.calls===2);
    assert.equal(await page.getByTestId('story-ending').count(),0);
    // Skip the recap and answer both friend decisions before the handoff.
    await page.evaluate(()=>{
      window.kept=[];window.mount='friends';window.id='new-story';
      window.friends=[{id:'pip',displayName:'Pip'},{id:'owl',displayName:'Owl'}];
      window.render(true,window.turns,'complete');
    });
    await page.getByTestId('story-ending').waitFor();
    await page.getByRole('button',{name:'Continue',exact:true}).click();
    await page.getByLabel('Keep Pip',{exact:true}).click();
    assert.equal(await page.evaluate(()=>window.calls),2);
    await page.getByLabel('Wave goodbye to Owl',{exact:true}).click();
    await page.waitForFunction(()=>window.completed==='new-story');
    assert.deepEqual(await page.evaluate(()=>window.kept),[['pip',true],['owl',false]]);
    assert.equal(await page.evaluate(()=>window.calls),3);
    await page.evaluate(()=>{
      window.friends=[];window.mount='classic';window.id='classic';
      window.render(false,[],'complete');
    });
    await page.waitForFunction(()=>window.completed==='classic');
    assert.equal(await page.getByTestId('story-ending').count(),0);
    assert.equal(await page.evaluate(()=>window.calls),4);
    for(const place of ['moon','cave','castle','forest']) {
      await page.evaluate(id=>{window.mount=id;window.id=id},place);
      await render(true,[first,{...answer,inputDisplay:'Go to the '+place},{...answer,index:3,inputDisplay:'Castle or forest'}, {...first,index:4}]);
      await page.locator('[data-setting='+place+'] .story-landmark img').waitFor();
      await page.waitForFunction(()=>document.querySelector('.story-landmark img')?.naturalWidth>0);
      await check(place);
      if(width<768 || (width===768 && page.viewportSize().height>width)){
        const vista=page.locator('.painted-distance img');
        await page.waitForFunction(()=>document.querySelector('.painted-distance img')?.naturalWidth>0);
        const rect=await vista.boundingBox();
        const top=(await page.locator('header').boundingBox()).y;
        assert(top>=80 && rect.y<=0 && rect.y+rect.height>=top,place);
        const last=await page.getByTestId('story-option').last().boundingBox();
        assert(last.y+last.height<=page.viewportSize().height,place);
      }
      assert.notEqual(await page.locator('.sp-question').evaluate(el=>getComputedStyle(el).animationName),'sp-enter');
    }
    for(const [id,cast,visible] of [['solo',[],0],['pair',['/phase0/tap.webp'],1],['broken',['data:image/png;base64,AAAA','/phase0/sing.webp'],1],['group',['/phase0/tap.webp','/phase0/sing.webp'],2]]) {
      await page.evaluate(({id,cast})=>{
        window.mount=id;window.id=id;window.cast=cast;
        window.render(true,[],'complete');
      },{id,cast});
      await page.getByTestId('story-ending').waitFor();
      await check(id);
      const faces=page.locator('.sp-dance > img:visible');
      assert.equal(await faces.count(),visible);
      const hero=await page.locator('.sp-centre').boundingBox();
      for(const face of await faces.all()) {
        const box=await face.boundingBox();
        assert(box.x+box.width<=hero.x+1 || box.x>=hero.x+hero.width-1);
      }
    }
    assert.deepEqual(errors,[]);
    console.log('StoryPlay passed',width);
    await page.close();
  }
} finally {await browser.close()}
