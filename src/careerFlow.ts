import { categories, type Entry } from './domain';

export const flowColors: Record<string,string> = { education:'#3686d7', career:'#469c35', certificate:'#8958cf', language:'#cc8b17', overseas:'#d7a012', volunteer:'#25887b', activity:'#d47943', award:'#b35d91', training:'#548544' };
const time=(date:string)=>Date.parse(date+'T00:00:00Z');
export function careerFlow(entries:Entry[], asOf:string, width=1100) {
  const valid=entries.filter(e=>Number.isFinite(time(e.start)));
  const starts=valid.map(e=>time(e.start));
  const ends=valid.map(e=>time(categories[e.category].point?e.start:e.ongoing?asOf:e.end||e.start)).filter(Number.isFinite);
  const startYear=new Date(Math.min(time(asOf),...starts)).getUTCFullYear();
  const endYear=new Date(Math.max(time(asOf),...ends)).getUTCFullYear()+1;
  const min=time(`${startYear}-01-01`), max=time(`${endYear}-01-01`);
  const pos=(date:string)=>40+(time(date)-min)/(max-min)*(width-80);
  const tiers:number[]=[];
  const items=[...valid].sort((a,b)=>a.start.localeCompare(b.start)||a.id.localeCompare(b.id)).map(e=>{
    const x=pos(e.start), end=pos(categories[e.category].point?e.start:e.ongoing?asOf:e.end||e.start);
    const label=e.title.length>13?e.title.slice(0,12)+'…':e.title;
    const labelWidth=Math.min(224,32+Array.from(label).reduce((n,c)=>n+(/[\x00-\x7F]/.test(c)?8:15),0));
    const ideal=Math.min(x,width-labelWidth-12);
    let tier=tiers.length, labelX=Math.max(40,ideal-300), best=tiers.length*100;
    for(let i=0;i<tiers.length;i++) {
      const candidate=Math.max(40,tiers[i]+18,ideal-550);
      if(candidate+labelWidth>width-12||Math.abs(candidate-ideal)>550)continue;
      const cost=i*100+Math.abs(candidate-ideal)*.08;
      if(cost<best){best=cost;tier=i;labelX=candidate;}
    }
    tiers[tier]=labelX+labelWidth;
    return {entry:e,x,end,label,labelX,labelWidth,tier};
  });
  const baseline=Math.max(220,tiers.length*40+65);
  return {items,baseline,height:baseline+48,width,startYear,endYear,pos};
}



