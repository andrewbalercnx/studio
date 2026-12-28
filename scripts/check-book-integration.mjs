// Mount the production player and PhaseShell with inert service adapters.
// No login, live requests, generation or account changes.
import assert from 'node:assert/strict';
import { build } from 'esbuild';
import { chromium } from 'playwright';
import postcss from 'postcss';
import tailwind from 'tailwindcss';
import { readFile, mkdir } from 'node:fs/promises';

const mocks = {
  '@/hooks/use-stories':'export const useCreationModes=()=>({modes:[{modeId:"guided",name:"Guided",description:"Choose together"}]});export const useCreateStory=()=>({createStory:async input=>{window.started=input;return {storyId:"test"}}})',
  '@/components/entitlements/entitlement-summary':'export const StoriesLeftBadge=()=>null',
  '@/components/onboarding/onboarding-tip-trigger':'export const OnboardingTipTrigger=()=>null',
  '@/hooks/use-library-summary':'export const plural=(n,k)=>n+" "+k+"s";export const useLibrarySummary=()=>({summary:{},forChild:()=>({books:2,stories:0})})',
  'next/navigation':'export const usePathname=()=>window.route,useRouter=()=>({}),useSearchParams=()=>new URLSearchParams()',
  '@/hooks/use-parent-guard':'export const useParentGuard=()=>({isParentGuardValidated:true})',
  '@/hooks/use-hand-over':'export const useHandOver=()=>({})',
  '@/components/shared/DeleteWithUndo':'export const UndoBanner=()=>null',
  '@/components/parent/parent-book-row':'export const ParentBookRow=()=>null',
  '@/lib/people/use-people':'export const useChildren=()=>({items:window.profiles})',
  'next/image':'export const getImageProps=props=>({props});export default "img"',
  'next/link':'export default "a"',
  '@/hooks/use-feature-flag':'export const useFeatureFlag=()=>({enabled:window.flag})',
  '@/lib/analytics':'export const track=()=>{}; export const ANALYTICS_EVENTS={}',
  '@/lib/api':'export class StoryPicApiError extends Error{};export const kidSafeMessage=()=>"Try again";export const api={parent:{home:async()=>({children:window.profiles,waiting:[],books:[],plan:{text:"Family"}})},people:{listCharacters:async()=>["Pip","Sibling","Other","Hidden","Family"].map((id,i)=>({id,displayName:id,ownerUid:i===2?"other":"parent",childId:i===1?"brother":i===4?null:"sam",likeness:{avatar:"/phase0/forest.webp"},origin:i===4?"parent":"story",keep:i===3?"declined":"kept"})),update:async()=>{}}}',
  '@/components/private-picture':'export const PrivatePicture=()=>null',
  '@/components/asks/ask-grown-up':'export const AskGrownUp=()=>null',
  './use-book-catalog':`export const useBookCatalog=()=>({
    forms:[{id:"f1",name:"Picture book",shortDescription:"A picture on every page",layoutHints:{pageCount:12}},{id:"f2",name:"Short story",shortDescription:"A story to read together"}],
    styles:[{id:"s1",title:"Watercolour",sampleImageUrl:"/phase0/forest.webp"},{id:"s2",title:"Pencil",sampleImageUrl:"/phase0/castle.webp"}],familyCount:0})`,
  '@/firebase/auth/use-user':'export const useUser=()=>({user:{uid:"parent"}})',
  '@/hooks/use-app-context':'export const useAppContext=()=>({activeChildProfile:{id:"sam",ownerUid:"parent",displayName:"Sam",likeness:{avatar:"/phase0/forest.webp"}}})',
  '@/hooks/use-toast':'export const useToast=()=>({})',
  './print-proof':'export const PrintProof=()=>null',
  './print-preview':'export const PrintPreview=()=>null',
  './print-preview-button':'export const PrintPreviewButton=()=>null',
  './print-template':'export const PrintTemplate=()=>null',
  '@/hooks/use-books':`
    export const useBooks=()=>({books:[
      {id:'a',title:'The garden',status:'ready',isReady:true,coverUrl:'/phase0/forest.webp'},
      {id:'b',title:'The garden',status:'partial',isReady:true,coverUrl:'/phase0/castle.webp'},
      {id:'c',title:'Lost',status:'failed'},
      {id:'d',title:'A new book',status:'drawing',art:{done:1,total:4}}
    ]});
    export const useBook=id=>({data:{id,storyId:'story',status:window.bookStatus},error:window.bookStatus==='offline'});
    export const useBookPages=()=>({pages:[
      {kind:'cover',pageNumber:0,artUrl:'/phase0/forest.webp'},
      {kind:'story',pageNumber:1,manuscriptPage:1,artUrl:window.bookStatus==='ready'?'/phase0/castle.webp':null}
    ]});
    export const useBookCastSheets=()=>({castSheets:[]});
    export const useManuscript=()=>({data:{title:'The magic garden',status:window.bookStatus==='writing'?'draft':'ready'}});
    export const useManuscriptPages=()=>({pages:[{pageNumber:1,text:'The gate opened.'}]});
    export const useCreateBook=()=>({createBook:async input=>{window.orders.push(input);return {bookId:'made'}}})`,
};
const bundle = await build({
  stdin: { resolveDir: process.cwd(), loader:'jsx', contents:`
    import {createRoot} from 'react-dom/client';
    import {PhaseShell} from '@/components/phase0/theme';
    import {BookChooser} from '@/components/books/book-chooser';
    import ChildBook from '@/app/child/[childId]/book/[bookId]/page';
    const bookParams=Promise.resolve({childId:'sam',bookId:'made'});
    import Shelf from '@/app/child/[childId]/books/page';
    const params=Promise.resolve({childId:'sam'});
    const root=createRoot(document.querySelector('#root'));
    window.shelf=()=>{window.route='/child/sam/books';root.render(<PhaseShell><Shelf params={params}/></PhaseShell>)};
    import {ModeChooser} from '@/components/creation/mode-chooser';
    import Home from '@/app/child/[childId]/page';
    import Picker from '@/app/child/page';
    import Parent from '@/app/parent/page';
    window.profiles=['Sam','Alex','June'].map(id=>({id,displayName:id,likeness:{},age:5,books:2}));
    window.arrive=(path,flag)=>{window.flag=flag;window.route=path;root.render(<PhaseShell><main>{path==='/child'?<Picker/>:<Parent/>}</main></PhaseShell>)};
    window.home=flag=>{window.flag=flag;window.route='/child/sam';root.render(<PhaseShell><Home params={params}/></PhaseShell>)};
    window.choose=flag=>{window.flag=flag;window.route='/child/sam/create';location.hash='friends';root.render(<PhaseShell><ModeChooser childId="sam" child={{id:"sam",ownerUid:"parent",displayName:"Sam"}} homeHref="/child/sam" onCreated={()=>{}}/></PhaseShell>)};
    window.orders=[];
    window.watch=(status)=>{
      window.route='/child/sam/book/made';window.bookStatus=status;
      root.render(<PhaseShell><ChildBook params={bookParams}/></PhaseShell>);
    };
    window.show=(flag)=>{
      window.flag=flag;window.route='/child/sam/create-book/story';
      root.render(<PhaseShell><BookChooser storyId="story" childId="sam" onCreated={id=>window.created=id} onExit={()=>{}}/></PhaseShell>);
    };` },
  alias: {react:'next/dist/compiled/react','react-dom':'next/dist/compiled/react-dom'},
  outdir: 'out', bundle: true, write: false, jsx:'automatic',
  define: {'process.env.NODE_ENV':'"production"'},
  plugins: [{name:'offline',setup(ctx){
    ctx.onResolve({filter:/^@\/components\/books$/},args=>({path:process.cwd()+'/src/components/books/'+(args.importer.includes('/books/page')?'book-card':'book-view')+'.tsx'}));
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
  for(const width of [320,390,1180,768,1024]) {
    const page=await browser.newPage({viewport:{width,height:width===320?640:width===768?1024:width===1024?768:760}});
    page.setDefaultTimeout(5000);
    const errors=[];
    page.on('pageerror',e=>{console.error(e.message);errors.push(e.message)});
    await page.route('**/*',r=>{
      const url=new URL(r.request().url());
      if(url.origin==='http://localhost' && url.pathname==='/')return r.fulfill({contentType:'text/html',body:'<!doctype html><div id="root"></div>'});
      if(url.origin==='http://localhost' && /^\/phase0\/[\w-]+\.(webp|svg)$/.test(url.pathname))return r.fulfill({path:'public'+url.pathname});
      errors.push(url.pathname);
      return r.abort();
    });
    await page.goto('http://localhost/');
    await page.addStyleTag({content:base.css});
    for(const file of bundle.outputFiles) {
      if(file.path.endsWith('.css')) await page.addStyleTag({content:file.text});
      else await page.addScriptTag({content:file.text});
    }

    const check=async name=>{
      await page.waitForTimeout(280);
      assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth-innerWidth),0,name);
      if(output)await page.screenshot({path:output+'/'+width+'-'+name+'.jpg',fullPage:true});
    };
    await page.evaluate(()=>window.show(false));
    await page.getByText('Picture book').waitFor();
    assert.equal(await page.locator('.format-row').count(),0);
    await page.evaluate(()=>window.show(true));
    await page.getByText('12 pages').waitFor();
    await check('formats');
    await page.getByText('Short story').click();
    await page.getByTestId('chosen-form').waitFor();
    assert.equal(await page.getByTestId('chosen-form').textContent(),'Short story');
    await page.getByLabel('Back').click();
    await page.getByText('Picture book').click();
    await page.getByTestId('chosen-form').waitFor();
    assert.equal(await page.getByTestId('chosen-form').textContent(),'Picture book');
    assert.deepEqual(await page.evaluate(()=>window.orders),[]);
    const styles=page.getByTestId('book-style');
    await styles.first().click();
    await styles.last().click();
    await page.getByText('Picture book · Pencil').waitFor();
    assert.deepEqual(await page.evaluate(()=>window.orders),[]);
    await check('styles');
    await page.getByTestId('book-make').evaluate(b=>{b.click(); b.click()});
    await page.waitForFunction(()=>window.created==='made');
    assert.deepEqual(await page.evaluate(()=>window.orders),[{storyId:'story',formId:'f1',styleId:'s2'}]);
    const watch=status=>page.evaluate(s=>window.watch(s),status);
    await watch('writing');
    await page.getByText('Writing the pages…').waitFor();
    await watch('drawing');
    await page.getByText('1 picture done, 1 to go').waitFor();
    assert.equal(await page.getByTestId('book-wait-read-story').getAttribute('href'),'/child/sam/story/story/read');
    await check('progress');
    await watch('failed');
    await page.getByTestId('book-failed').waitFor();
    await watch('offline');
    await page.getByText('Try again').waitFor();
    await watch('drawing');
    await page.getByTestId('book-progress').waitFor();
    assert.equal(await page.evaluate(()=>window.orders.length),1);
    await watch('ready');
    const reveal=page.getByTestId('book-reveal');
    await reveal.getByText('The magic garden').waitFor();
    assert.equal(await reveal.locator('img').getAttribute('src'),'/phase0/forest.webp');
    await check('reveal');
    await page.getByText('Open my book').click();
    await page.getByTestId('book-reader').waitFor();
    await page.getByLabel('Next page').click();
    await page.getByText('The gate opened.').waitFor();
    await check('reader');
    assert.equal(await page.getByLabel('Back to My Books').getAttribute('href'),'/child/sam/books');
    await page.keyboard.press('ArrowLeft');
    await page.getByText('Cover',{exact:true}).waitFor();
    const swipe=dy=>page.getByTestId('page-reader').evaluate((el,dy)=>{
      for(const [event,x,y] of [['touchstart',180,120],['touchend',70,120+dy]]){
        const point=new Touch({identifier:1,target:el,clientX:x,clientY:y});
        el.dispatchEvent(new TouchEvent(event,{bubbles:true,touches:event==='touchstart'?[point]:[],changedTouches:[point]}));
      }
    },dy);
    await swipe(170);
    await page.getByText('Cover',{exact:true}).waitFor();
    await swipe(0);
    await page.getByText('The gate opened.').waitFor();
    await page.evaluate(()=>{
      window.speechSynthesis.speak=msg=>{window.readText=msg.text};
    });
    await page.getByTestId('read-to-me').click();
    await page.waitForFunction(()=>window.readText==='The gate opened.');
    await page.getByTestId('read-to-me').click();
    await page.evaluate(()=>window.show(true));
    await page.getByText('Picture book',{exact:true}).waitFor();
    await watch('ready');
    await page.getByTestId('book-reader').waitFor();
    assert.equal(await reveal.count(),0);
    await page.evaluate(()=>window.shelf());
    await page.getByText('Book 2',{exact:true}).waitFor();
    await check('shelf');
    assert.equal(await page.getByTestId('book-card').nth(1).getAttribute('href'),'/child/sam/book/b');
    assert.equal(await page.getByText('Got stuck').count(),1);
    assert.equal(await page.getByText(/Being made/).count(),1);
    for(const path of ['/child','/parent']){
      await page.evaluate(path=>window.arrive(path,false),path);
      const selector=path==='/child'?'whos-reading-child':'home-children';
      await page.getByTestId(selector).first().waitFor();
      assert.equal(await page.locator('.paper-sky').count(),0);
      await page.evaluate(path=>window.arrive(path,true),path);
      await page.locator('.woodland').waitFor();
      await check(path.slice(1));
    }
    await page.evaluate(()=>window.home(false));
    await page.getByText('New story',{exact:true}).waitFor();
    assert.equal(await page.getByTestId('home-friends').count(),0);
    await page.evaluate(()=>window.home(true));
    await page.getByText('Hi, Sam!').waitFor();
    await page.getByTestId('home-friends').waitFor();
    for (const [id,path] of Object.entries({'home-new-story':'/sam/create','home-friends':'/sam/create#friends','home-my-books':'/sam/books','home-my-stories':'/sam/stories','not-me':''})) {
      assert.equal(await page.getByTestId(id).getAttribute('href'),'/child'+path);
    }
    await check('home');
    const positions=()=>page.evaluate(()=>['.woodland','.story-ferns','.sp-home-art > span','.sp-home-art > img','[data-testid=home-new-story]'].map(sel=>document.querySelector(sel).getBoundingClientRect().x));
    await page.mouse.move(1,200);
    await page.waitForTimeout(500);
    const left=await positions();
    await page.mouse.move(width-1,200);
    await page.waitForTimeout(500);
    const right=await positions();
    const delta=right.map((x,i)=>Math.round(x-left[i]));
    console.log('Pointer travel',width,delta);
    assert(delta[0]<-15 && delta[1]>30 && delta[2]<-6 && delta[3]>10 && delta[4]===0);
    await page.getByText('Pause scenery').click();
    await page.waitForTimeout(100);
    const still=await positions();
    await page.mouse.move(2,200);
    await page.waitForTimeout(350);
    assert.deepEqual(await positions(),still);
    await page.emulateMedia({reducedMotion:'reduce'});
    await page.waitForFunction(()=>document.querySelector('.sp-home-art img').getAnimations().length===0);
    await page.emulateMedia({reducedMotion:'no-preference'});
    await page.evaluate(()=>window.choose(true));
    await page.getByText('Pip',{exact:true}).click();
    assert.equal(await page.locator('#friends [aria-pressed]').count(),2);
    await page.getByText('Family',{exact:true}).waitFor();
    await check('friends');
    await page.getByTestId('mode-card').click();
    assert.deepEqual(await page.evaluate(()=>window.started),{childId:'sam',modeId:'guided',castIds:['Pip']});
    await page.evaluate(()=>window.choose(false));
    await page.locator('#friends').waitFor({state:'detached'});
    await page.getByTestId('mode-card').click();
    assert.deepEqual(await page.evaluate(()=>window.started),{childId:'sam',modeId:'guided'});
    assert.deepEqual(errors,[]);
    console.log('Books passed',width);
    await page.close();
  }
} finally {await browser.close()}
