// Regular auth, setup, persona and PIN guard components. All services are in-memory substitutes.
import assert from 'node:assert/strict';
import { build } from 'esbuild';
import { chromium } from 'playwright';
import postcss from 'postcss';
import tailwind from 'tailwindcss';
import { readFile } from 'node:fs/promises';

const mocks = {
  'next/navigation':'export const usePathname=()=>window.route;export const useRouter=()=>({push:path=>window.go(path)})',
  'next/image':'export const getImageProps=props=>({props});export default "img"',
  'next/link':'export default "a"',
  '@/hooks/use-feature-flag':'export const useFeatureFlag=()=>({enabled:window.flag})',
  '@/lib/analytics':'export const track=()=>{}; export const ANALYTICS_EVENTS={}',
  '@/lib/analytics/attribution':'export const getAttribution=()=>({})',
  '@/firebase':'export const useAuth=()=>({}),useFirestore=()=>({})',
  '@/firebase/auth/use-user':'const user={uid:"fixture"};export const useUser=()=>({user,idTokenResult:{claims:{}}})',
  'firebase/auth':`export const createUserWithEmailAndPassword=async()=>({user:{uid:"fixture",getIdToken:async()=>"offline"}});
    export async function signInWithEmailAndPassword(){if (!window.failed){window.failed=true;throw {code:"auth/invalid-credential"}}}`,
  'firebase/firestore':'export const doc=()=>({}),serverTimestamp=()=>0,setDoc=async()=>{}',
  '@/hooks/use-toast':'export const useToast=()=>({toast:m=>window.notice=m.title})',
  '@/lib/persona-client':'export const syncPersonaCookie=async(_,id)=>{window.persona=id}',
  '@/lib/people/use-people':'export const usePerson=(_,id)=>({person:id===window.child?.id?window.child:null})',
  '@/lib/api':`export const newIdempotencyKey=()=>"fixture";
    export const api={people:{create:async(_,input)=>window.child={...input,id:"sam",photoIds:[]},
      update:async(_,id,patch)=>window.child={...window.child,...patch,id}}}`,
  '@/components/parent/pin-form':'export const PinForm=({onPinVerified})=><button onClick={onPinVerified}>Fixture PIN</button>',
  '@/components/purchases/out-of-credits':'export const useOutOfCreditsToast=()=>()=>false',
  '@/components/parent/child/parts':`export const BirthdayPicker=({id,onChange})=><input id={id} onChange={e=>onChange(e.target.value)}/>;
    export const AboutBox=()=>null,KeepOutPicker=()=>null,LikesPicker=()=>null,NameCheck=()=>null,PronounPicker=()=>null,friendLabel=()=>""`,
  '@/components/parent/child/FriendForm':'export const FriendForm=()=>null',
  '@/components/parent/child/NarratorPicker':'export const NarratorPicker=()=>null',
  '@/components/parent/photo-picker':'export const PhotoPicker=()=>null',
  '@/lib/photo':'export const photoToDataUrl=()=>null',
  '@/lib/tts-config':'export const DEFAULT_TTS_VOICE="test"',
};
const bundle=await build({
  stdin:{resolveDir:process.cwd(),loader:'jsx',contents:`
    import {createRoot} from 'react-dom/client';
    import {PhaseShell} from '@/components/phase0/theme';
    import {AppContextProvider,useAppContext} from '@/hooks/use-app-context';
    import {ParentGuardProvider,useParentGuard} from '@/hooks/use-parent-guard';
    import Signup from '@/app/signup/page';
    import Login from '@/app/login/page';
    import Setup from '@/app/parent/setup/page';
    const root=createRoot(document.querySelector('#root'));
    function Route(){
      const app=useAppContext(),guard=useParentGuard();
      const child=app.activeChildProfile;
      if(window.route==='/signup')return <Signup/>;
      if(window.route==='/login')return <Login/>;
      if(window.route==='/parent/setup')return <Setup/>;
      return <><output>{JSON.stringify([child?.id,child?.autoReadAloud,child?.spokenTurns,guard.isParentGuardValidated])}</output>
        <button onClick={()=>guard.requestParentAccess(()=>window.go('/parent'))}>Return</button></>
    }
    window.go=path=>{
      window.route=path;
      root.render(<AppContextProvider><ParentGuardProvider><PhaseShell><Route/></PhaseShell></ParentGuardProvider></AppContextProvider>);
    }`},
  bundle:true,write:false,outdir:'out',jsx:'automatic',define:{'process.env.NODE_ENV':'"production"'},
  plugins:[{name:'offline',setup(ctx){
    ctx.onResolve({filter:/.*/},({path})=>Object.hasOwn(mocks,path)?{path,namespace:'fixture'}:undefined);
    ctx.onResolve({filter:/^\/phase0\//},({path})=>({path,external:true}));
    ctx.onLoad({filter:/.*/,namespace:'fixture'},({path})=>({resolveDir:process.cwd(),contents:mocks[path],loader:'jsx'}));
  }}]
});
const base=await postcss([tailwind('./tailwind.config.ts')]).process(await readFile('src/app/globals.css','utf8'),{from:undefined});
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined});
try {
  for(const flag of [true,false]){
    const page=await browser.newPage({viewport:{width:390,height:844}});
    const errors=[];
    page.on('pageerror',e=>{errors.push(e.message);console.error(e.message)});
    page.setDefaultTimeout(6000);
    await page.route('**/*',r=>{
      const u=new URL(r.request().url());
      if(u.origin==='http://localhost'){
        if(u.pathname==='/')return r.fulfill({contentType:'text/html',body:'<!doctype html><div id="root"></div>'});
        if(u.pathname==='/api/parent/set-pin')return r.fulfill({json:{ok:true}});
        if(/^\/phase0\/[\w-]+\.webp$/.test(u.pathname))return r.fulfill({path:'public'+u.pathname});
      }
      errors.push(u.pathname);
      return r.abort();
    });
    await page.goto('http://localhost/');
    await page.addStyleTag({content:base.css});
    for(const file of bundle.outputFiles){
      if(file.path.endsWith('.css'))await page.addStyleTag({content:file.text});
      else await page.addScriptTag({content:file.text});
    }
    const click=name=>page.getByRole('button',{name,exact:true}).click();
    const fill=async()=>{
      await page.fill('#email','fixture@example.invalid');
      await page.fill('#password','fictional-password');
    };
    await page.evaluate(flag=>{window.flag=flag;window.go('/signup')},flag);
    await fill();
    await page.fill('#pin','1234');
    await page.fill('#confirmPin','1234');
    await page.locator('button.w-full').last().click();
    await page.fill('#star-name','Sam');
    await page.fill('#star-birthday','2020-01-01');
    await click('Next');
    for(let i=0;i<3;i++)await click('Skip');
    await page.getByLabel('Read to me',{exact:true}).click();
    await page.getByTestId('setup-spoken-turns').click();
    await click('Next');
    await page.getByTestId('setup-hand-over').click();
    await page.getByText('["sam",false,true,false]',{exact:true}).waitFor();
    assert.deepEqual(await page.evaluate(()=>[window.route,window.persona,localStorage.activeChildId]),['/child/sam','sam','sam']);
    await click('Return');
    await click('Fixture PIN');
    await page.getByText('["sam",false,true,true]',{exact:true}).waitFor();
    assert.equal(await page.evaluate(()=>window.route),'/parent');
    console.log('Handover passed',flag);
    await page.evaluate(()=>window.go('/login'));
    await fill();
    await page.click('button[type=submit]');
    await page.waitForFunction(()=>window.notice==='Sign-in failed');
    await page.click('button[type=submit]');
    await page.waitForFunction(()=>window.route==='/');
    assert.deepEqual(errors,[]);
    console.log('Auth passed',flag);
    await page.close();
  }
} finally {await browser.close()}
