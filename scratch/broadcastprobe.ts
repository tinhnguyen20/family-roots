import * as Y from 'yjs'
import { WebsocketProvider } from 'y-websocket'
const API='http://localhost:4000/api'
const h=(tk:string)=>({'Content-Type':'application/json',Authorization:'Bearer '+tk})
const r=await fetch(API+'/auth/dev-login',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({key:'primary'})})
const {accessToken}=await r.json() as any
const t=await (await fetch(API+'/trees',{method:'POST',headers:h(accessToken),body:JSON.stringify({name:'ZZ probe '+Date.now()})})).json() as any
const doc=new Y.Doc()
const p=new WebsocketProvider('ws://localhost:4000/yjs', t.id, doc, { params:{token:accessToken} })
const persons=doc.getMap('persons'), edges=doc.getMap('edges')
persons.observe(()=>console.log('  OBS persons ->',persons.size, [...persons.keys()]))
edges.observe(()=>console.log('  OBS edges ->',edges.size))
await new Promise(r=>setTimeout(r,1500))
console.log('synced?',p.synced,'persons in client doc:',persons.size)
const p1=await (await fetch(`${API}/trees/${t.id}/persons`,{method:'POST',headers:h(accessToken),body:JSON.stringify({name:'X',x:0,y:0})})).json() as any
console.log('created person',p1.id)
await new Promise(r=>setTimeout(r,800))
console.log('after create: client doc persons=',persons.size,'edges=',edges.size)
const all=await (await fetch(`${API}/trees/${t.id}`,{headers:h(accessToken)})).json() as any
console.log('server postgres persons=',all.persons.length)
p.destroy(); await fetch(API+'/trees/'+t.id,{method:'DELETE',headers:h(accessToken)}); console.log('deleted'); process.exit(0)
