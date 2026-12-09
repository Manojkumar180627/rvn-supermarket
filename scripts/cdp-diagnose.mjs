const tabs = await fetch('http://127.0.0.1:9222/json').then(r => r.json())
const tab = tabs.find(t => t.type === 'page')
const ws = new WebSocket(tab.webSocketDebuggerUrl)
await new Promise((resolve, reject) => { ws.onopen = resolve; ws.onerror = reject })
let id = 0
const send = (method, params = {}) => new Promise(resolve => { const n = ++id; pending.set(n, resolve); ws.send(JSON.stringify({id:n,method,params})) })
const pending = new Map()
ws.onmessage = event => {
  const msg = JSON.parse(event.data)
  if (msg.id && pending.has(msg.id)) { pending.get(msg.id)(msg.result); pending.delete(msg.id) }
  if (msg.method === 'Runtime.consoleAPICalled') console.log('CONSOLE', msg.params.args.map(a => a.value || a.description).join(' '))
  if (msg.method === 'Runtime.exceptionThrown') console.log('EXCEPTION', JSON.stringify(msg.params.exceptionDetails, null, 2))
}
await send('Runtime.enable')
await send('Log.enable')
await send('Page.enable')
await send('Runtime.evaluate', {expression:'document.body.innerText',returnByValue:true})
setTimeout(async () => {
  const result = await send('Runtime.evaluate', {expression:'document.body.innerText',returnByValue:true})
  console.log('BODY', result.result?.value)
  ws.close()
}, 3000)
