// The MIT-licensed UI bundle is copied from the installed Elgato plugin, including its license header.
import { Y as streamDeck } from './elgato-assets/streamdeck-ui.js';
const element=id=>document.getElementById(id);
let actionType,controller,settings={},catalog,settingSignals={};

function updateWaveLinkFields() {
  const switching=actionType==='switchoutput',encoder=controller==='Encoder';
  element('targetField').hidden=switching;
  element('mixField').hidden=!switching && actionType!=='channel';
  element('targetField').label=actionType==='channel'?'Channel':actionType==='mix'?'Mix':'Device';
  element('target').setting=actionType==='input'||actionType==='output'?'subId':'targetId';
  for(const id of ['outputChoicesField','exclusiveField'])element(id).hidden=!switching;
  element('typeField').hidden=switching||encoder;
  element('muteField').hidden=switching||encoder||settings.actionSubtype!=='Toggle';
  element('setField').hidden=switching||encoder||settings.actionSubtype!=='Set';
  element('adjustField').hidden=switching||(!encoder&&settings.actionSubtype!=='Adjust');
  element('styleField').hidden=switching||(!encoder&&settings.actionSubtype!=='Adjust');
  const paired=!encoder&&settings.actionSubtype==='Adjust'&&settings.actionStyle!=='Static';
  element('partField').hidden=switching||!paired;
  const vertical=settings.actionStyle?.endsWith('Vertical');
  element('partFirst').textContent=vertical?'Top':'Left';element('partSecond').textContent=vertical?'Bottom':'Right';
  element('adjust').min=encoder?1:-10;
  element('adjust').max=encoder?5:10;
  element('adjustMin').textContent=encoder?'1%':'-10%';
  element('adjustMax').textContent=encoder?'5%':'10%';
}
function fillWaveLinkOptions(select,values,chosen,placeholder) {
  select.replaceChildren();
  const choices=[{id:'',name:placeholder},...values];
  if(chosen&&!values.some(item=>item.id===chosen))choices.push({id:chosen,name:'Unavailable saved device'});
  for(const choice of choices){const option=document.createElement('sd-option');option.setAttribute('value',choice.id);option.textContent=choice.name;select.append(option);}
}
function renderWaveLinkCatalog() {
  if(!catalog)return;
  element('status').textContent=catalog.connected?'':catalog.error||'Start Wave Link 3';
  if(!catalog.connected)return;
  const group=actionType==='channel'?catalog.channels:actionType==='mix'?catalog.mixes:actionType==='input'?catalog.inputs:catalog.outputs;
  const values=actionType==='output'?[{id:'__main__',name:'Main output'},...group]:group;
  fillWaveLinkOptions(element('target'),values,actionType==='input'||actionType==='output'?settings.subId:settings.targetId,'Select...');
  const channel=catalog.channels.find(item=>item.id===settings.targetId);
  const mixes=actionType==='channel'&&channel?catalog.mixes.filter(mix=>channel.mixIds.includes(mix.id)):catalog.mixes;
  fillWaveLinkOptions(element('mix'),mixes,settings.mixId,'Select...');
  element('outputChoices').replaceChildren();
  for(const output of catalog.outputs){
    const label=document.createElement('label'),checkbox=document.createElement('input');
    checkbox.type='checkbox';checkbox.value=output.id;checkbox.checked=(settings.outputIds||[]).includes(output.id);
    checkbox.addEventListener('change',async()=>{
      const selected=[...element('outputChoices').querySelectorAll('input:checked')].map(input=>input.value);
      await settingSignals.outputIds.set(selected);
    });
    label.append(checkbox,document.createTextNode(output.name));element('outputChoices').append(label);
  }
}
streamDeck.onConnected(async(info,action)=>{
  actionType=action.action.split('.').at(-1);controller=action.payload.controller;
  const original=action.payload.settings||{},operation=original.buttonOperation||'toggle';
  settings={...original,actionSubtype:original.actionSubtype || (operation==='set'?'Set':['up','down'].includes(operation)?'Adjust':'Toggle'),
    muteState:original.muteState||(['mute','unmute'].includes(operation)?operation:'toggle'),setValue:original.setValue??original.percent??50,
    adjustValue:original.adjustValue??(operation==='down'?-1:1)*(original.step??2),actionStyle:original.actionStyle||(controller==='Encoder'?'SliderAndLevelmeterHorizontal':'Static'),faderPart:original.faderPart||'first',exclusive:original.exclusive!==false};
  const styles=controller==='Encoder'
    ?[{id:'SliderAndLevelmeterHorizontal',name:'Level meter + Volume slider'},{id:'LevelmeterHorizontal',name:'Level meter'},{id:'SliderHorizontal',name:'Volume slider'}]
    :[{id:'Static',name:'Static'},{id:'SliderHorizontal',name:'Fader (horizontal)'},{id:'SliderVertical',name:'Fader (vertical)'},{id:'SliderAndLevelmeterHorizontal',name:'Fader + Level meter (horizontal)'},{id:'SliderAndLevelmeterVertical',name:'Fader + Level meter (vertical)'}];
  fillWaveLinkOptions(element('style'),styles,settings.actionStyle,'Select...');
  await streamDeck.settings.setSettings(settings);
  for(const key of ['targetId','subId','mixId','actionSubtype','actionStyle','faderPart','muteState','adjustValue','setValue','outputIds','exclusive','label']){
    const signal=await streamDeck.settings.useSetting(key);settingSignals[key]=signal;
    signal.subscribe(value=>{settings[key]=value;updateWaveLinkFields();if(['targetId','subId','mixId'].includes(key))renderWaveLinkCatalog();});
  }
  updateWaveLinkFields();
  await streamDeck.plugin.sendToPlugin({event:'getWaveLinkCatalog'});
});
streamDeck.plugin.onSendToPropertyInspector(({payload})=>{
  if(payload.event==='waveLinkCatalog'){catalog=payload;renderWaveLinkCatalog();}
  else if(payload.event==='waveLinkError')element('status').textContent=payload.message;
});
element('refresh').addEventListener('click',()=>streamDeck.plugin.sendToPlugin({event:'getWaveLinkCatalog'}));

