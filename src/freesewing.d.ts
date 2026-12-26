declare module '@freesewing/collection' {
 type Point={x:number,y:number}
 export type Op={type:'move'|'line'|'curve'|'close',to:Point,cp1:Point,cp2:Point}
 export type Path={hidden:boolean,ops:Op[],attributes:{list:{class?:string[]}}}
 type Option={pct?:number,mm?:number,count?:number,bool?:boolean,list?:string[],dflt?:string,min:number,max:number,menu?:string}
 interface Pattern {parts:Array<Record<string,{hidden:boolean,points:Record<string,Point>,paths:Record<string,Path>}>>,draft():Pattern,render():string}
 interface Design{
  new (settings:object):Pattern
  patternConfig:{measurements:string[],options:Record<string,Option>}
  designConfig:{data:{name:string,code:string,design:string}}
 }
 export const designs:Record<string,Design>
}
declare module '@freesewing/models' {
 export const cisFemaleAdult:Record<number,Record<string,number>>
 export const cisMaleAdult:Record<number,Record<string,number>>
}
declare module '*?worker&inline' {
 const W:{new():Worker}
 export default W
}
