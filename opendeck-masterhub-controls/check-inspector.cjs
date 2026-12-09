const fs=require('node:fs'),path=require('node:path'),http=require('node:http'),assert=require('node:assert/strict');
const {WebSocketServer}=require('ws');
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright');
async function main(){
  const web=http.createServer((req,res)=>{const file=req.url==='/inspector.js'?'inspector.js':'inspector.html';res.setHeader('Content-Type',file.endsWith('.js')?'text/javascript':'text/html');res.end(fs.readFileSync(path.join(__dirname,file)));});web.listen(0,'127.0.0.1');await new Promise(resolve=>web.once('listening',resolve));
  const sdk=new WebSocketServer({host:'127.0.0.1',port:0});await new Promise(resolve=>sdk.once('listening',resolve));const updates=[];
  sdk.on('connection',socket=>socket.on('message',raw=>{const message=JSON.parse(raw);if(message.event==='setSettings')updates.push(message.payload);if(message.event==='sendToPlugin')socket.send(JSON.stringify({event:'sendToPropertyInspector',payload:{event:'catalog',profiles:[{id:'main',name:'Main Lighting Profile',devices:[{id:'desk',name:'Desk Area'},{id:'lamp',name:'Arches Lamp'}]}]}}));}));
  const browser=await chromium.launch({headless:true,executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe'}),page=await browser.newPage({viewport:{width:360,height:620}});
  const errors=[];page.on('pageerror',error=>errors.push(error.message));
  try{
    const init=async(kind,settings)=>{await page.goto(`http://127.0.0.1:${web.address().port}/`);await page.evaluate(({port,kind,settings})=>window.connectElgatoStreamDeckSocket(port,'fixture','registerPropertyInspector','{}',JSON.stringify({action:'com.kylemcd.masterhubknobs.'+kind,context:'fixture',payload:{settings}})),{port:sdk.address().port,kind,settings});};
    await init('lighting',{lightingProfileId:'main',lightingDeviceId:'desk',stepPercent:5});await page.waitForFunction(()=>document.getElementById('device').value==='desk');
    assert.equal(await page.locator('#profile').inputValue(),'main');assert.equal(await page.locator('#stepPercent').inputValue(),'5');
    await page.locator('#stepPercent').fill('10');await page.locator('#stepPercent').press('Tab');
    await page.waitForTimeout(60);assert.equal(updates.at(-1).stepPercent,10);assert.equal(updates.at(-1).lightingDeviceId,'desk');
    fs.mkdirSync(path.join(__dirname,'verification'),{recursive:true});await page.screenshot({path:path.join(__dirname,'verification/lighting-settings.png')});
    await init('ffb',{stepNm:1});await page.locator('#stepNm').waitFor({state:'visible'});assert.equal(await page.locator('#lighting').isVisible(),false);await page.locator('#stepNm').fill('2');await page.locator('#stepNm').press('Tab');await page.waitForTimeout(60);assert.equal(updates.at(-1).stepNm,2);
    const updateCount=updates.length;await page.locator('#stepNm').fill('0.5');await page.locator('#stepNm').press('Tab');await page.waitForTimeout(60);assert.equal(updates.length,updateCount);
    assert.deepEqual(errors,[]);console.log('PASS: standalone knob settings retain target IDs, save steps, and show the correct controls.');
  }finally{await browser.close();for(const client of sdk.clients)client.terminate();await new Promise(resolve=>sdk.close(resolve));await new Promise(resolve=>web.close(resolve));}
}
main().catch(error=>{console.error(error.message);process.exitCode=1;});
