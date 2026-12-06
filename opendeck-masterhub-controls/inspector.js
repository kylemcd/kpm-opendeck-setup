'use strict';
let socket,context,action,settings={},profiles=[];
const byId=id=>document.getElementById(id);
function send(event,payload){if(socket?.readyState===1)socket.send(JSON.stringify({event,context,action,payload}));}
function save(){send('setSettings',settings);}
function options(select,items,value){select.replaceChildren(...items.map(item=>new Option(item.name,item.id)));select.value=value||'';}
function showDevices(){const profile=profiles.find(profile=>profile.id===settings.lightingProfileId);options(byId('device'),[{id:'',name:'Whole lighting profile'},...(profile?.devices||[])],settings.lightingDeviceId);}
function render(){byId('ffb').hidden=!action.endsWith('.ffb');byId('lighting').hidden=!action.endsWith('.lighting');byId('stepNm').value=settings.stepNm??settings.value??1;byId('stepPercent').value=settings.stepPercent??settings.value??5;options(byId('profile'),profiles,settings.lightingProfileId);showDevices();}
window.connectElgatoStreamDeckSocket=(port,uuid,register,info,actionInfo)=>{
  const value=JSON.parse(actionInfo);context=value.context;action=value.action;settings=value.payload?.settings||{};render();
  socket=new WebSocket(`ws://127.0.0.1:${port}`);socket.onopen=()=>{socket.send(JSON.stringify({event:register,uuid}));send('sendToPlugin',{event:'catalog'});};
  socket.onmessage=event=>{const message=JSON.parse(event.data);if(message.event==='sendToPropertyInspector'&&message.payload.event==='catalog'){profiles=message.payload.profiles;byId('status').textContent=message.payload.error||'';render();}else if(message.event==='didReceiveSettings'){settings=message.payload.settings;render();}};
};
byId('stepNm').onchange=()=>{if(byId('stepNm').checkValidity()){settings.stepNm=Number(byId('stepNm').value);save();}};
byId('stepPercent').onchange=()=>{if(byId('stepPercent').checkValidity()){settings.stepPercent=Number(byId('stepPercent').value);save();}};
byId('profile').onchange=()=>{settings.lightingProfileId=byId('profile').value;settings.lightingDeviceId='';showDevices();save();};
byId('device').onchange=()=>{settings.lightingDeviceId=byId('device').value;save();};
byId('refresh').onclick=()=>send('sendToPlugin',{event:'catalog'});
