import {catalog,draft,type Recipe} from './sewingEngine'

self.onmessage=({data}:MessageEvent<Recipe|null>)=>{
 try{self.postMessage({result:data?draft(data):catalog()})}
 catch(e){self.postMessage({error:(e as Error).message})}
}
