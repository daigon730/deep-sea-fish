// Keep requestSession in the click handler so the browser retains user activation.
export function connectVR({button, renderer, enter, leave, notice}) {
  const xr=navigator.xr;
  let busy=false, active=null, supported=false, revision=0;
  const refresh=async()=>{
    const token=++revision;
    try{
      const available=!!xr && await xr.isSessionSupported('immersive-vr');
      if(token===revision)supported=available;
    }catch{if(token===revision)supported=false;}
  };
  refresh();
  xr?.addEventListener('devicechange',refresh);
  window.addEventListener('focus',refresh);
  button.hidden=false;
  button.onclick=async()=>{
    if(busy)return;
    if(!globalThis.isSecureContext){notice('VRはHTTPSのページで利用できます。');return;}
    if(!xr){notice('Quest本体のブラウザでこのページを開くか、Windows PCでQuest Linkを開始し、WebXR対応ブラウザで開いてください。');return;}
    busy=true;button.disabled=true;
    let session;
    try{
      if(active){await active.end();return;}
      // A headset may have connected since the last capability check.
      session=await xr.requestSession('immersive-vr');
      active=session;
      session.addEventListener('end',()=>{
        active=null;button.textContent='VRで見る';leave();refresh();
      },{once:true});
      renderer.xr.setReferenceSpaceType('local');
      enter();
      await renderer.xr.setSession(session);
      if(active===session)button.textContent='VRを終了';
    }catch(error){
      if(session && active===session){try{await session.end();}catch{}}
      if(!active)leave();
      if(error.name==='NotAllowedError')notice('VRの開始にはブラウザまたはヘッドセットでの許可が必要です。');
      else if(!supported || error.name==='NotSupportedError')notice('ヘッドセットを検出できません。WindowsではQuest LinkとOpenXRランタイムを確認し、もう一度押してください。Quest本体のブラウザからも利用できます。');
      else notice('VRを開始できませんでした。ヘッドセットとの接続を確認して、もう一度押してください。');
      refresh();
    }finally{busy=false;button.disabled=false;}
  };
}
