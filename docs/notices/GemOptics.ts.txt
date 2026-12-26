import * as T from 'three'

// A supporting-plane approximation to the brilliant cut. Work in the
// geometry's local space, so elongating a stone also changes the exit angles.
export function gemPlanes(geo:T.BufferGeometry){
 const attr=geo.attributes.position
 if(attr.count!==81)throw Error('非标准刻面网格')
 const pts=Array.from({length:attr.count},(_,i)=>new T.Vector3().fromBufferAttribute(attr,i))
 const center=pts.reduce((v,p)=>v.add(p),new T.Vector3()).divideScalar(pts.length)
 function plane(i:number,j:number,k:number){
  const n=new T.Triangle(pts[i],pts[j],pts[k]).getNormal(new T.Vector3())
  if(n.dot(pts[i].clone().sub(center))<0)n.negate()
  const boundary=Math.max(...pts.map(p=>n.dot(p)))
  return new T.Vector4(n.x,n.y,n.z,boundary)
 }
 const planes=[plane(0,4,8)]
 for(let i=0;i<16;i++){
  const j=(i+1)%16
  planes.push(plane(i,j,16+i),plane(32+i,32+j,16+i),plane(32+i,32+j,48+i),plane(48+i,48+j,64+i),plane(64+i,64+j,80))
 }
 return planes
}

const optical= `
#if defined(USE_ENVMAP) && defined(ENVMAP_TYPE_CUBE_UV)
  vec3 eyeRay = isOrthographic ? vec3(0.,0.,-1.) : normalize(-vViewPosition);
  vec3 ray = refract(eyeRay,normal,1.0/stoneIor);
  mat3 toLocal = inverse(stoneBasis);
  vec3 origin = stonePoint;
  vec3 lightThrough = vec3(0.);
  float travel = 0.;
  float attenuation = 1.;
  for (int pass=0;pass<5;pass++) {
    vec3 localRay = toLocal*ray;
    float closest = 1.e12;
    vec3 wall = vec3(0.);
    for(int f=0;f<81;f++){
      vec4 pl = stonePlanes[f];
      float speed = dot(pl.xyz,localRay);
      if(speed>1.e-7){
        float dist = (pl.w-dot(pl.xyz,origin))/speed;
        if(dist>0. && dist<closest){closest=dist;wall=pl.xyz;}
      }
    }
    if(closest>1.e10) break;
    travel+=length(localRay*closest)/stoneRadius;
    origin+=localRay*closest;
    vec3 inward = -normalize(transpose(toLocal)*wall);
    vec3 greenRay = refract(ray,inward,stoneIor);
    if(dot(greenRay,greenRay)>.2){
      vec3 redRay = refract(ray,inward,stoneIor-.5*stoneSpread);
      vec3 blueRay = refract(ray,inward,stoneIor+.5*stoneSpread);
      if(dot(redRay,redRay)<.2)redRay=greenRay;
      if(dot(blueRay,blueRay)<.2)blueRay=greenRay;
      vec3 redUV=envMapRotation*inverseTransformDirection(redRay,viewMatrix);
      vec3 greenUV=envMapRotation*inverseTransformDirection(greenRay,viewMatrix);
      vec3 blueUV=envMapRotation*inverseTransformDirection(blueRay,viewMatrix);
      lightThrough=vec3(textureCubeUV(envMap,redUV,.045).r,
                        textureCubeUV(envMap,greenUV,.045).g,
                        textureCubeUV(envMap,blueUV,.045).b);
      break;
    }
    ray=reflect(ray,inward);
    attenuation*=.975;
  }
  // A finite ray budget can end inside the stone. Approximate the
  // unresolved bounce with a broad reflection from the studio.
  vec3 bounceUV=envMapRotation*inverseTransformDirection(ray,viewMatrix);
  vec3 bounce=textureCubeUV(envMap,bounceUV,.32).rgb;
  lightThrough+=bounce*(dot(lightThrough,vec3(1.))<.001?.68:.09);
  vec3 colorLoss=pow(max(diffuseColor.rgb,vec3(.002)),vec3(clamp(travel*.36,.75,1.85)));
  float fresnel=.17+.83*pow(1.-clamp(dot(-eyeRay,normal),0.,1.),5.);
  vec3 returnLight=envMapIntensity*lightThrough*attenuation*colorLoss;
  outgoingLight=totalSpecular+mix(max(vec3(0.),outgoingLight-totalSpecular),returnLight,.88*(1.-fresnel));
#endif
`
// The two catalogue crowns use indexed OBJ faces, including duplicate seam
// vertices. Merge coplanar normals and keep the large facets. Support every
// vertex to prevent an internal ray exiting through a neighbouring facet.
export function catalogPlanes(geo:T.BufferGeometry){
 const attr=geo.attributes.position,index=geo.index!
 const points=Array.from({length:attr.count},(_,i)=>new T.Vector3().fromBufferAttribute(attr,i))
 const center=points.reduce((v,p)=>v.add(p),new T.Vector3()).divideScalar(points.length)
 const faces:{normal:T.Vector3,area:number}[]=[]
 for(let i=0;i<index.count;i+=3){
  const a=points[index.getX(i)],b=points[index.getX(i+1)],c=points[index.getX(i+2)]
  const normal=b.clone().sub(a).cross(c.clone().sub(a))
  const area=normal.length()
  if(area<1e-8)continue
  normal.divideScalar(area)
  if(normal.dot(a.clone().sub(center))<0)normal.negate()
  const match=faces.find(f=>f.normal.dot(normal)>.9998)
  if(match)match.area+=area
  else faces.push({normal,area})
 }
 const planes=faces.sort((a,b)=>b.area-a.area).slice(0,81).map(({normal:n})=>{
  let limit=-Infinity
  for(const p of points)limit=Math.max(limit,p.dot(n))
  return new T.Vector4(n.x,n.y,n.z,limit)
 })
 if(planes.length<4)throw Error('主石刻面不完整')
 while(planes.length<81)planes.push(planes[0].clone())
 return planes
}
export function gemOptics(mat:T.MeshPhysicalMaterial,geo:T.BufferGeometry,planes=gemPlanes(geo)){
 geo.computeBoundingSphere()
 const radius=Math.max(.0001,geo.boundingSphere!.radius)
 mat.customProgramCacheKey=()=>'weaveme-brilliant-v2'
 mat.onBeforeCompile=shader=>{
  shader.uniforms.stonePlanes={value:planes}
  shader.uniforms.stoneIor={value:mat.ior}
  shader.uniforms.stoneRadius={value:radius}
  shader.uniforms.stoneSpread={value:.035*mat.dispersion}
  const declarations='varying vec3 stonePoint; varying mat3 stoneBasis;\n'
  shader.vertexShader=declarations+shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nstonePoint=position;stoneBasis=mat3(modelViewMatrix);')
  shader.fragmentShader=declarations+'uniform vec4 stonePlanes[81]; uniform float stoneRadius, stoneIor, stoneSpread;\n'+shader.fragmentShader.replace('#include <opaque_fragment>',optical+'\n#include <opaque_fragment>')
 }
 return mat
}
