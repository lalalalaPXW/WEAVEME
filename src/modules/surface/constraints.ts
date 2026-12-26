// CPU port of XPBD::solve_DistanceConstraint (MIT, PositionBasedDynamics).
// The caller supplies compliance / dt² to avoid inverting stiffness per edge.
export function distanceStep(p:Float32Array,a:number,b:number,u:number,v:number,rest:number,alpha:number,lambda:number){
 const x=p[a]-p[b],y=p[a+1]-p[b+1],z=p[a+2]-p[b+2]
 const d=Math.sqrt(x*x+y*y+z*z),K=u+v+alpha
 if(d<=1e-6||K<=1e-6||!(u+v))return lambda
 const delta=-(d-rest+alpha*lambda)/K
 const s=delta*u/d,r=delta*v/d
 p[a]+=s*x;p[a+1]+=s*y;p[a+2]+=s*z
 p[b]-=r*x;p[b+1]-=r*y;p[b+2]-=r*z
 return lambda+delta
}

// bandinopla three-simplecloth sphereForce, TSL to CPU. The predicted
// position already includes the force. At the last pass resolve fully.
export function projectSphere(p:Float32Array,i:number,cx:number,cy:number,cz:number,r:number,last:boolean){
 const x=p[i]-cx,y=p[i+1]-cy,z=p[i+2]-cz
 const d=Math.sqrt(x*x+y*y+z*z)
 if(d>=r)return
 if(d<1e-8){p[i+2]+=r;return}
 const s=(r-d)/d*(last?1:.5)
 p[i]+=x*s;p[i+1]+=y*s;p[i+2]+=z*s
}
