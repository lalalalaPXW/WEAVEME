// Adapted from WebARRocksFaceEarrings3DHelper.update_earringVisibility (MIT).
// MediaPipe local yaw is in radians. Keep independent states per ear.
export function earGate(limit=.335,margin=.055){
 let left=true,right=true
 const visible=(prior:boolean,angle:number)=>angle>-(limit+(prior?margin:-margin))
 return (yaw=0)=>{
  left=visible(left,yaw)
  right=visible(right,-yaw)
  return !left?-1:!right?1:0
 }
}
