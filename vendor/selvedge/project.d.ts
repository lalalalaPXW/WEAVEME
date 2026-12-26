type Fabric={id:string,name:string,color:string,density:number,warp:number,weft:number,bend:number,roughness:number,friction:number,metallic:number,damping:number}
export function createProject(kind?:'dress'|'skirt'|'drape'):{
 format:'selvedge',version:1,name:string,fabrics:Fabric[],simulation:{spacing:number},
 patterns:{id:string,name:string,fabric:string,layout:{x:number,y:number},nodes:{x:number,y:number,c?:{x:number,y:number}}[],internal:unknown[],pins:unknown[],allowance:number,arrangement:{x:number,y:number,z:number,rotation:number,side:number,wrap:boolean}}[],
 seams:{id:string,name:string,a:{pattern:string,edge:number},b:{pattern:string,edge:number},enabled:boolean,reverse:boolean,compliance:number}[]
}
export function validateProject<T>(p:T):T
