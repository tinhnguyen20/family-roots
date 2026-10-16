import * as Y from 'yjs'
import { WebsocketProvider } from 'y-websocket'
const API='http://localhost:4000/api'
const r=await fetch(API+'/auth/dev-login',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({key:'primary'})})
const {accessToken}=await r.json() as any
const t=await (await fetch(API+'/trees',{method:'POST',headers:{'Content-Type':'application/json',Authorization:'Bearer '+accessToken},body:JSON.stringify({name:'ZZ probe '+Date.now()})})).json() as any
console.log('tree',t.id)
const doc=new Y.Doc()
const p=new WebsocketProvider('ws://localhost:4000/yjs', t.id, doc, { params:{token:accessToken} })
p.on('status',(e:any)=>console.log('status',e.status))
p.on('sync',(s:any)=>console.log('sync',s))
p.on('connection-error',(e:any)=>console.log('conn-error',e?.message??e))
doc.getMap('persons').observe(()=>console.log('persons',doc.getMap('persons').size))
doc.getMap('edges').observe(()=>console.log('edges',doc.getMap('edges').size))
setTimeout(async()=>{
  console.log('final synced',p.synced,'persons',doc.getMap('persons').size)
  p.destroy()
  await fetch(API+'/trees/'+t.id,{method:'DELETE',headers:{Authorization:'Bearer '+accessToken}})
  console.log('deleted'); process.exit(0)
},6000)
