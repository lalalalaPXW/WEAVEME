declare module 'clipper-lib' {
 type Path={X:number,Y:number}[]
 const lib:{
  ClipperOffset:new (miterLimit:number,arcTolerance:number)=>{
   AddPath(p:Path,join:number,end:number):void
   Execute(out:Path[],delta:number):void
  }
  JoinType:{jtMiter:number}
  EndType:{etClosedPolygon:number}
  PolyType:{ptSubject:number}
  ClipType:{ctUnion:number}
  PolyFillType:{pftNonZero:number}
  Clipper:{new():{AddPaths(paths:Path[],kind:number,closed:boolean):boolean,Execute(op:number,out:Path[],a:number,b:number):boolean},Area(p:Path):number,Orientation(p:Path):boolean}
 }
 export default lib
}
