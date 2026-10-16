const API='http://localhost:4000/api'
const r=await fetch(API+'/auth/dev-login',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({key:'primary'})})
const {accessToken}=await r.json()
const t=await (await fetch(API+'/trees',{method:'POST',headers:{'Content-Type':'application/json',Authorization:'Bearer '+accessToken},body:JSON.stringify({name:'ZZ probe '+Date.now()})})).json()
console.log('tree',t.id)
const ws=new WebSocket(`ws://localhost:4000/yjs/${t.id}?token=${accessToken}`)
ws.binaryType='arraybuffer'
ws.onopen=()=>console.log('open')
ws.onmessage=(e)=>console.log('msg bytes:',new Uint8Array(e.data).length, Array.from(new Uint8Array(e.data)).slice(0,12))
ws.onerror=(e)=>console.log('err',e.message)
ws.onclose=(e)=>console.log('close',e.code,e.reason)
setTimeout(async()=>{
  await fetch(API+'/trees/'+t.id,{method:'DELETE',headers:{Authorization:'Bearer '+accessToken}})
  console.log('deleted',t.id); process.exit(0)
},5000)
