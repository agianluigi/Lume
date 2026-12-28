import { createHmac,createHash } from 'node:crypto';
import type { Config } from './types';
export class OKX {
  private key:string; private secret:string; private passphrase:string;
  identity:string;
  constructor(private config:Config) {
    if(!['demo','live'].includes(config.mode)) throw new Error('Modalità conto esterno richiesta');
    const prefix=config.mode==='demo'?'OKX_DEMO_':'OKX_';
    this.key=process.env[prefix+'API_KEY']??'';this.secret=process.env[prefix+'SECRET']??'';this.passphrase=process.env[prefix+'PASSPHRASE']??'';
    if(!this.key||!this.secret||!this.passphrase) throw new Error('Credenziali '+config.mode+' mancanti: configurare .env localmente');
    this.identity=createHash('sha256').update(this.key).digest('hex').slice(0,16);
  }
  async request(method:'GET'|'POST',path:string,body?:unknown) {
    const timestamp=new Date().toISOString(), data=body?JSON.stringify(body):'';
    const headers:Record<string,string>={'Content-Type':'application/json','OK-ACCESS-KEY':this.key,'OK-ACCESS-PASSPHRASE':this.passphrase,'OK-ACCESS-TIMESTAMP':timestamp,'OK-ACCESS-SIGN':createHmac('sha256',this.secret).update(timestamp+method+path+data).digest('base64')};
    if(this.config.mode==='demo') headers['x-simulated-trading']='1';
    let response:Response;
    try { response=await fetch(this.config.host+path,{method,headers,body:body?data:undefined,signal:AbortSignal.timeout(15000)}); }
    catch {throw new Error('OKX rete/timeout: esito da riconciliare');}
    if(!response.ok) throw new Error('OKX HTTP '+response.status);
    const result=await response.json() as any;
    if(result.code!=='0') throw new Error('OKX codice '+String(result.code).replace(/[^0-9]/g,''));
    return result.data;
  }
  balance() {return this.request('GET','/api/v5/account/balance');}
  account() {return this.request('GET','/api/v5/account/config');}
  openOrders() {return this.request('GET','/api/v5/trade/orders-pending?instType=SPOT');}
  order(instId:string,id:string) {return this.request('GET','/api/v5/trade/order?instId='+encodeURIComponent(instId)+'&clOrdId='+id);}
  place(body:unknown) {return this.request('POST','/api/v5/trade/order',body);}
  stop(body:unknown) {return this.request('POST','/api/v5/trade/order-algo',body);}
  stopDetails(id:string) {return this.request('GET','/api/v5/trade/order-algo?algoClOrdId='+encodeURIComponent(id));}
  cancelStop(instId:string,algoId:string) {return this.request('POST','/api/v5/trade/cancel-algos',[{instId,algoId}]);}
  orderById(instId:string,id:string) {return this.request('GET','/api/v5/trade/order?instId='+encodeURIComponent(instId)+'&ordId='+encodeURIComponent(id));}
}
