import type { Tree } from './api';
export type Point = {latitude:number;longitude:number};
export function validTree(t:Tree):boolean {return t.latitude!=null&&t.longitude!=null&&String(t.latitude).trim()!==''&&String(t.longitude).trim()!==''&&Number.isFinite(Number(t.latitude))&&Number.isFinite(Number(t.longitude))&&Math.abs(Number(t.latitude))<=90&&Math.abs(Number(t.longitude))<=180;}
export function distanceM(a:Point,b:Point):number {const r=Math.PI/180;const dLat=(b.latitude-a.latitude)*r,dLon=(b.longitude-a.longitude)*r;const h=Math.sin(dLat/2)**2+Math.cos(a.latitude*r)*Math.cos(b.latitude*r)*Math.sin(dLon/2)**2;return 6371000*2*Math.asin(Math.sqrt(Math.max(0,Math.min(1,h))));}
export function nearbyTrees(trees:Tree[],origin:Point|null){if(!origin)return [];return trees.filter(validTree).map(tree=>({tree,distance:distanceM(origin,{latitude:Number(tree.latitude),longitude:Number(tree.longitude)})})).filter(x=>x.distance<=1000).sort((a,b)=>a.distance-b.distance||a.tree.tree_id-b.tree.tree_id);}
export function distanceLabel(m:number){return m<1000?`${Math.round(m)} m`:'1 km';}
