import {useEffect,useState} from 'react'
import {useShelf} from './Library'
const quiz=[
 ['穿戴者视角','正视图中，穿戴者的左胸在哪里？',['画布右侧','画布左侧'],0,'正面相对站立，左右相反。'],
 ['OKLCH 与 CIEDE2000','哪一项描述 OKLCH 的彩度？',['L','C','H'],1,'L 是明度，C 是彩度，H 是色相。'],
 ['胸针打样核对','从未标尺的照片能确认胸针总宽吗？',['能','不能'],1,'还需实测或具有明确尺寸基准的规格单。'],
 ['制作与预算','印花报价未知时该怎样出表？',['计入零元','保留待报价'],1,'仅汇总已知费用，缺失项单列。']
] as const
export function Study({last}:{last:string}){
 const progress=useShelf<number>('weaveme:study')
 const [index,choose]=useState(0),[msg,tell]=useState('')
 const [title,question,answers,correct,why]=quiz[index]
 useEffect(()=>()=>window.speechSynthesis?.cancel(),[])
 function speak(){
  const synth=window.speechSynthesis
  const voice=synth?.getVoices().find(t=>t.localService&&t.lang.toLowerCase().startsWith('zh'))
  if(!voice){tell('未找到本机中文语音。可阅读下方文本。');return}
  synth.cancel()
  const text=new SpeechSynthesisUtterance(last||question)
  text.voice=voice;synth.speak(text)
 }
 return <details><summary>设计练习 · {progress.values.length} / {quiz.length}</summary>
 <button onClick={speak}>{last?'朗读最近回复':'朗读题目'}</button>
 <small>{title}</small><p>{question}</p>
 {answers.map((answer,i)=><button key={answer} onClick={()=>{
  if(correct===i&&!progress.values.includes(index))progress.toggle(index)
  tell((i===correct?'正确。':'再想一想。')+why)
 }}>{answer}</button>)}
 <p role="status">{msg}</p><button onClick={()=>{choose((index+1)%quiz.length);tell('')}}>下一题 →</button></details>
}
