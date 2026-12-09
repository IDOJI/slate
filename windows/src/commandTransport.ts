export type PendingCommand={method:string;args:Record<string,unknown>};
const uncertain=(e:unknown)=>/응답이 지연|UNKNOWN_RESPONSE|timed?\s*out/i.test(String(e));
/** Save the exact request before sending. A lost reply must never generate a new ID. */
export function createCommandTransport(storage:{read:()=>PendingCommand|null;write:(value:PendingCommand|null)=>void},send:<T>(method:string,args:unknown)=>Promise<T>){
 let pending=storage.read();
 const publish=(value:PendingCommand|null)=>{storage.write(value);pending=value;};
 async function settle<T>():Promise<T>{
  const current=pending;if(!current)throw Error('확인할 요청이 없습니다.');
  for(let attempt=0;attempt<2;attempt++){
   try{const result=await send<T>(current.method,current.args);publish(null);return result;}
   catch(error){if(uncertain(error)){if(attempt===0)continue;throw Error('처리 결과를 확인 중입니다. 다시 확인한 뒤 다음 변경을 진행하세요.');}publish(null);throw error;}
  }
  throw Error('처리 결과를 확인 중입니다.');
 }
 return {get pending(){return pending;},execute<T>(method:string,args:Record<string,unknown>):Promise<T>{if(pending)return Promise.reject(Error('처리 결과를 먼저 확인해 주세요.'));publish({method,args});return settle<T>();},resume:<T>()=>settle<T>()};
}
