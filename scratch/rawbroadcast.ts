import * as decoding from 'lib0/decoding'
const API='http://localhost:4000/api'
const h=(tk:string)=>({'Content-Type':'application/json',Authorization:'Bearer '+tk})
const r=await fetch(API+'/auth/dev-login',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({key:'primary'})})
const {accessToken}=await r.json() as any
const t=await (await fetch(API+'/trees',{method:'POST',headers:h(accessToken),body:JSON.stringify({name:'ZZ probe '+Date.now()})})).json() as any
const ws=new WebSocket(`ws://localhost:4000/yjs/${t.id}?token=${accessToken}`)
ws.binaryType='arraybuffer'
const T0=Date.now()
ws.onmessage=(ev:any)=>{const u=new Uint8Array(ev.data);const d=decoding.createDecoder(u);const mt=decoding.readVarUint(d)
  console.log(`+${Date.now()-T0}ms recv msgType=${mt} syncType=${mt===0?decoding.readVarUint(d):'-'} len=${u.length}`)}
await new Promise(r=>setTimeout(r,1200))
console.log('--- creating person via REST ---')
await fetch(`${API}/trees/${t.id}/persons`,{method:'POST',headers:h(accessToken),body:JSON.stringify({name:'X',x:0,y:0})})
await new Promise(r=>setTimeout(r,1200))
await fetch(API+'/trees/'+t.id,{method:'DELETE',headers:h(accessToken)}); console.log('deleted'); process.exit(0)
