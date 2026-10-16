import * as Y from 'yjs'
import * as syncProtocol from 'y-protocols/sync'
import * as encoding from 'lib0/encoding'
import * as decoding from 'lib0/decoding'
const API='http://localhost:4000/api'
const r=await fetch(API+'/auth/dev-login',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({key:'primary'})})
const {accessToken}=await r.json() as any
const t=await (await fetch(API+'/trees',{method:'POST',headers:{'Content-Type':'application/json',Authorization:'Bearer '+accessToken},body:JSON.stringify({name:'ZZ probe '+Date.now()})})).json() as any
const doc=new Y.Doc()
const step1=()=>{const e=encoding.createEncoder();encoding.writeVarUint(e,0);syncProtocol.writeSyncStep1(e,doc);return encoding.toUint8Array(e)}
const ws=new WebSocket(`ws://localhost:4000/yjs/${t.id}?token=${accessToken}`)
ws.binaryType='arraybuffer'
const T0=Date.now()
ws.onopen=()=>{ console.log(`+${Date.now()-T0}ms open; send step1 #1`); ws.send(step1())
  setTimeout(()=>{ console.log(`+${Date.now()-T0}ms send step1 #2 (late)`); ws.send(step1()) }, 1000)
}
ws.onmessage=(ev:any)=>{
  const u=new Uint8Array(ev.data); const d=decoding.createDecoder(u); const mt=decoding.readVarUint(d)
  const st = mt===0 ? decoding.readVarUint(d) : -1
  console.log(`+${Date.now()-T0}ms recv msgType=${mt} syncType=${st} len=${u.length}`)
}
setTimeout(async()=>{ await fetch(API+'/trees/'+t.id,{method:'DELETE',headers:{Authorization:'Bearer '+accessToken}}); console.log('deleted'); process.exit(0)},3000)
