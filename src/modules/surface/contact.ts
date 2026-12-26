// A moving point and three moving triangle corners define a cubic signed
// volume. Bracket a sign change in the current step, then test the actual
// contact location. Projecting only the final position misses oblique hits.
function crossingWeights(start:Float32Array,end:Float32Array,p:number,a:number,b:number,c:number,old:number){
 let low=0,high=1
 for(let step=0;step<=14;step++){
  const u=(low+high)*.5,v=1-u
  const x=start[a]*v+end[a]*u,y=start[a+1]*v+end[a+1]*u,z=start[a+2]*v+end[a+2]*u
  const ux=start[b]*v+end[b]*u-x,uy=start[b+1]*v+end[b+1]*u-y,uz=start[b+2]*v+end[b+2]*u-z
  const vx=start[c]*v+end[c]*u-x,vy=start[c+1]*v+end[c+1]*u-y,vz=start[c+2]*v+end[c+2]*u-z
  const ax=start[p]*v+end[p]*u-x,ay=start[p+1]*v+end[p+1]*u-y,az=start[p+2]*v+end[p+2]*u-z
  const nx=uy*vz-uz*vy,ny=uz*vx-ux*vz,nz=ux*vy-uy*vx
  const volume=nx*ax+ny*ay+nz*az
  if(!volume||step===14){
   const det=nx*nx+ny*ny+nz*nz
   if(det<1e-16)return
   const s=ax*ux+ay*uy+az*uz,q=ax*vx+ay*vy+az*vz,uv=ux*vx+uy*vy+uz*vz
   return [((vx*vx+vy*vy+vz*vz)*s-uv*q)/det,((ux*ux+uy*uy+uz*uz)*q-uv*s)/det]
  }
  if(volume*old>0)low=u
  else high=u
 }
}

// Narrow-phase particle contacts. Do not separate adjacent vertices or
// endpoints identified by seam constraints, even at multi-panel corners.
export function clothContacts(position:Float32Array,mass:Float32Array,tri:number[],seams:[number,number][],previous?:Float32Array){
 const count=mass.length
 const parent=Int32Array.from({length:count},(_,i)=>i)
 function root(i:number):number{
  while(i!==parent[i]){parent[i]=parent[parent[i]];i=parent[i]}
  return i
 }
 for(const [a,b] of seams)parent[root(a)]=root(b)
 const id=parent.map((_,i)=>root(i))
 const neighbors=new Set<number>()
 const key=(i:number,j:number)=>Math.min(i,j)*count+Math.max(i,j)
 for(let i=0;i<tri.length;i++){
  const j=i%3===2?i-2:i+1
  neighbors.add(key(id[tri[i]],id[tri[j]]))
 }
 const head=new Int32Array(32768),next=new Int32Array(count)
 const hash=(x:number,y:number,z:number)=>(x*73856093^y*19349663^z*83492791)&32767
 const size=.012,cell=size*2
 // A point can pass through the middle of a triangle without ever
 // approaching its vertices. Rebuild the hash after particle separation.
 const seen=new Int32Array(count)
 const pitch=.055,invPitch=1/pitch
 function faces(){
  head.fill(-1);seen.fill(-1)
  let hits=0
  // Relative motion bounds cancel a common translation of the entire garment.
  let minX=Infinity,minY=Infinity,minZ=Infinity,maxX=-Infinity,maxY=-Infinity,maxZ=-Infinity
  for(let i=0;i<count;i++){
   const a=i*3,h=hash(Math.floor(position[a]*invPitch),Math.floor(position[a+1]*invPitch),Math.floor(position[a+2]*invPitch))
   next[i]=head[h];head[h]=i
   if(previous){
    const dx=position[a]-previous[a],dy=position[a+1]-previous[a+1],dz=position[a+2]-previous[a+2]
    minX=Math.min(minX,dx);maxX=Math.max(maxX,dx)
    minY=Math.min(minY,dy);maxY=Math.max(maxY,dy)
    minZ=Math.min(minZ,dz);maxZ=Math.max(maxZ,dz)
   }
  }
  const sx=Math.max(size,maxX-minX),sy=Math.max(size,maxY-minY),sz=Math.max(size,maxZ-minZ)
  const pad=Math.hypot(sx,sy,sz)
  for(let f=0;f<tri.length;f+=3){
   const i=tri[f],j=tri[f+1],k=tri[f+2],a=3*i,b=3*j,c=3*k
   const x=position[a],y=position[a+1],z=position[a+2]
   const ux=position[b]-x,uy=position[b+1]-y,uz=position[b+2]-z
   const vx=position[c]-x,vy=position[c+1]-y,vz=position[c+2]-z
   const nx=uy*vz-uz*vy,ny=uz*vx-ux*vz,nz=ux*vy-uy*vx
   const det=nx*nx+ny*ny+nz*nz
   if(det<1e-16)continue
   const norm=1/Math.sqrt(det),uu=ux*ux+uy*uy+uz*uz,uv=ux*vx+uy*vy+uz*vz,vv=vx*vx+vy*vy+vz*vz
   const x0=x+Math.min(0,ux,vx)-sx,x1=x+Math.max(0,ux,vx)+sx
   const y0=y+Math.min(0,uy,vy)-sy,y1=y+Math.max(0,uy,vy)+sy
   const z0=z+Math.min(0,uz,vz)-sz,z1=z+Math.max(0,uz,vz)+sz
   const prior=previous??position
   const du=prior[b]-prior[a],dv=prior[b+1]-prior[a+1],dw=prior[b+2]-prior[a+2]
   const ex=prior[c]-prior[a],ey=prior[c+1]-prior[a+1],ez=prior[c+2]-prior[a+2]
   const ix=dv*ez-dw*ey,iy=dw*ex-du*ez,iz=du*ey-dv*ex
   const initialNorm=1/Math.max(1e-8,Math.sqrt(ix*ix+iy*iy+iz*iz))
   const l=Math.floor(x0*invPitch),r=Math.floor(x1*invPitch),d=Math.floor(y0*invPitch),u=Math.floor(y1*invPitch)
   const near=Math.floor(z0*invPitch),far=Math.floor(z1*invPitch)
   // A badly stretched panel should never require a cubic grid traversal.
   const scan=(r-l+1)*(u-d+1)*(far-near+1)>count
   for(let h=l;h<=(scan?l:r);h++)for(let o=d;o<=(scan?d:u);o++)for(let w=near;w<=(scan?near:far);w++){
    for(let t=scan?0:head[hash(h,o,w)];t>=0&&t<count;t=scan?t+1:next[t]){
     if(seen[t]===f||id[t]===id[i]||id[t]===id[j]||id[t]===id[k])continue
     seen[t]=f
     const p=3*t,px=position[p],py=position[p+1],pz=position[p+2]
     if(px<x0||px>x1||py<y0||py>y1||pz<z0||pz>z1)continue
     const ax=px-x,ay=py-y,az=pz-z,dist=(nx*ax+ny*ay+nz*az)*norm
     if(Math.abs(dist)>pad)continue
     const old=previous?(ix*(prior[p]-prior[a])+iy*(prior[p+1]-prior[a+1])+iz*(prior[p+2]-prior[a+2]))*initialNorm:dist
     const crossed=old*dist<0&&Math.abs(old)>1e-6
     if(!crossed&&Math.abs(dist)>=size)continue
     if(neighbors.has(key(id[t],id[i]))||neighbors.has(key(id[t],id[j]))||neighbors.has(key(id[t],id[k])))continue
     let B:number,C:number
     if(crossed){
      const hit=crossingWeights(prior,position,p,a,b,c,old)
      if(!hit)continue
      B=hit[0];C=hit[1]
     }else{
      const s=ax*ux+ay*uy+az*uz,q=ax*vx+ay*vy+az*vz
      B=(vv*s-uv*q)/det;C=(uu*q-uv*s)/det
     }
     const A=1-B-C
     if(A<0||B<0||C<0)continue
     const sign=Math.sign(Math.abs(old)>1e-6?old:dist)||1
     const total=mass[t]+A*A*mass[i]+B*B*mass[j]+C*C*mass[k]
     if(total<1e-8)continue
     const force=(sign*size-dist)*norm/total
     const move=(p:number,factor:number)=>{
      const delta=force*factor
      position[p]+=nx*delta;position[p+1]+=ny*delta;position[p+2]+=nz*delta
     }
     move(p,mass[t]);move(a,-A*mass[i]);move(b,-B*mass[j]);move(c,-C*mass[k])
     hits++
    }
   }
  }
  return hits
 }
 return ()=>{
  head.fill(-1)
  let contacts=0
  for(let i=0;i<count;i++){
   const a=i*3,x=position[a],y=position[a+1],z=position[a+2]
   if(!Number.isFinite(x+y+z)||Math.max(Math.abs(x),Math.abs(y),Math.abs(z))>10)throw Error('布料解算超出范围')
   // A ball of radius size touches at most eight cells.
   for(let u=Math.floor((x-size)/cell);u<=Math.floor((x+size)/cell);u++)
    for(let v=Math.floor((y-size)/cell);v<=Math.floor((y+size)/cell);v++)
     for(let w=Math.floor((z-size)/cell);w<=Math.floor((z+size)/cell);w++){
      for(let j=head[hash(u,v,w)];j>=0;j=next[j]){
       const b=j*3,dx=x-position[b],dy=y-position[b+1],dz=z-position[b+2]
       const d2=dx*dx+dy*dy+dz*dz
       if(d2>=size*size||id[i]===id[j]||neighbors.has(key(id[i],id[j])))continue
       const total=mass[i]+mass[j]
       if(!total)continue
       const d=Math.sqrt(d2),push=(size-d)/total
       const px=d?push*dx/d:0,py=d?push*dy/d:0,pz=d?push*dz/d:-push
       position[a]+=px*mass[i];position[a+1]+=py*mass[i];position[a+2]+=pz*mass[i]
       position[b]-=px*mass[j];position[b+1]-=py*mass[j];position[b+2]-=pz*mass[j]
       contacts++
      }
     }
   const h=hash(Math.floor(x/cell),Math.floor(y/cell),Math.floor(z/cell))
   next[i]=head[h];head[h]=i
  }
  return contacts+faces()
 }
}
