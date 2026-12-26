import {useEffect,useState} from 'react'

export function useNarrow(){
 const [narrow,setNarrow]=useState(()=>window.innerWidth<=1100)
 useEffect(()=>{
  const query=window.matchMedia('(max-width:1100px)')
  const update=()=>setNarrow(query.matches)
  update()
  query.addEventListener('change',update)
  return ()=>query.removeEventListener('change',update)
 },[])
 return narrow
}
