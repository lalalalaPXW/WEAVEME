import {DEFAULT_FABRICS,rgbToHex} from '../../vendor/atelier3d/fabric/presets'

const names=['真丝软缎','棉府绸','比利时亚麻','原色靛蓝牛仔','棉针织','真丝欧根纱','羊毛绉纱','氯丁橡胶复合布']
export const clothLibrary=DEFAULT_FABRICS.map((f,i)=>({...f,label:names[i],hex:rgbToHex(f.color)}))
export const presetFor=(id?:string)=>clothLibrary.find(f=>f.id===id)
