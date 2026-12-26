export function evaluateIndustrialGradeTable(rule:{mode:'base-up-down-incremental',sizes:string[],baseSize:string,up:Delta[],down:Delta[]}):Record<string,Delta>
type Delta={dx:number,dy:number}
