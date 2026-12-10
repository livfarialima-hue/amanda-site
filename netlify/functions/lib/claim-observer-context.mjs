import {AsyncLocalStorage} from "node:async_hooks";
// Each background invocation owns its own observers and lifetime.
const observers=new AsyncLocalStorage();
export const withClaimObserver=(observer,work)=>observers.run(observer,work);
export function observeGateOutcome(args,result){
  if(result.status==="completed" || result.gateResult==="blocked") {
    try { observers.getStore()?.(args,result); } catch { /* send outcome is final */ }
  }
}
