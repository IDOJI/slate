type Envelope={id:number;result?:unknown;error?:string;event?:string};
declare global { interface Window {
  chrome?:{webview?:{postMessage:(message:unknown)=>void;addEventListener:(type:string,listener:(event:MessageEvent<Envelope>)=>void)=>void}};
  webkit?:{messageHandlers?:{slate?:{postMessage:(message:unknown)=>Promise<Envelope>}}};
  __SLATE_TEST_BRIDGE__?:<T>(method:string,args?:unknown)=>Promise<T>
}}
let nextId=0;
const requests=new Map<number,{resolve:(result:any)=>void;reject:(error:Error)=>void;timer:ReturnType<typeof setTimeout>}>();
function receive(data:Envelope){
  if(data.event==='app.closing'){window.dispatchEvent(new Event('slate-closing'));return;}
  const {id,result,error}=data;
  const pending=requests.get(id);if(!pending)return;
  clearTimeout(pending.timer);requests.delete(id);
  if(error)pending.reject(new Error(error));else pending.resolve(result);
}
if(typeof window!=='undefined') window.chrome?.webview?.addEventListener('message',event=>receive(event.data));
export function bridge<T>(method:string,args:unknown={}):Promise<T>{
  if(typeof window!=='undefined'&&window.__SLATE_TEST_BRIDGE__)return window.__SLATE_TEST_BRIDGE__<T>(method,args);
  const windows=typeof window!=='undefined'?window.chrome?.webview:undefined;
  const mac=typeof window!=='undefined'?window.webkit?.messageHandlers?.slate:undefined;
  if(!windows&&!mac)return Promise.reject(new Error('Slate 앱에서 열어 주세요. 브라우저 미리보기에는 로컬 데이터베이스가 연결되지 않습니다.'));
  return new Promise((resolve,reject)=>{
    const id=++nextId;
    const timer=setTimeout(()=>{requests.delete(id);reject(new Error(method.startsWith('google.')?'Google Calendar 응답이 지연되고 있습니다. 연결 상태를 확인하고 다시 시도해 주세요.':'저장 응답이 지연되고 있습니다. 작업 내용을 확인하고 다시 시도해 주세요.'));},method.startsWith('google.')?120000:30000);
    requests.set(id,{resolve,reject,timer});
    if(windows)windows.postMessage({id,method,args});
    else mac!.postMessage({id,method,args}).then(receive).catch(error=>receive({id,error:error instanceof Error?error.message:String(error)}));
  });
}
