export function rome(now:number) {
  const parts=Object.fromEntries(new Intl.DateTimeFormat('sv-SE',{timeZone:'Europe/Rome',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).formatToParts(now).map(x=>[x.type,x.value]));
  return {date:`${parts.year}-${parts.month}-${parts.day}`,time:`${parts.hour}:${parts.minute}`};
}
export function slotId(now:number,slot:string) {return rome(now).date+'T'+slot;}
export function due(now:number,slots:string[]) { const {time}=rome(now); return [...slots].sort().filter(x=>x<=time).at(-1); }
export function slotAgeMinutes(now:number,slot:string) {
  const [h,m]=slot.split(':').map(Number),[ch,cm]=rome(now).time.split(':').map(Number);
  return ch*60+cm-(h*60+m);
}
