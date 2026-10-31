export type DetailLight='ready'|'pending'|'error'|'inactive';
export function localDetailLight(pending:number,error:string,archived:boolean):DetailLight{return error?'error':pending?'pending':archived?'inactive':'ready';}
export function syncDetailLight(remote?:{authenticated:boolean;busy:boolean;pendingCount:number;lastError:string|null}|null):DetailLight{
 return remote?.lastError?'error':!remote?.authenticated?'inactive':remote.busy||remote.pendingCount>0?'pending':'ready';
}
