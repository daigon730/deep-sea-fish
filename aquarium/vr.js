// Keep requestSession in the click handler so the browser retains user activation.
export function connectVR({button, renderer, enter, leave, notice, availability}) {
  const xr=navigator.xr;
  let busy=false, active=null, supported=null, revision=0;
  const desktopMac=/Mac/.test(navigator.platform) && navigator.maxTouchPoints<2;
  const headsetGuide='Quest 3本体のブラウザでこの水槽を開き、「VRで見る」を押してください。';
  const connectionGuide=desktopMac
    ? 'MacとQuest 3をUSBでつないでも、Macの画面からQuest Linkは起動できません。'+headsetGuide
    : headsetGuide+' PCから入る場合は、対応するWindows PCでQuest Linkを開始してください。';
  const refresh=async()=>{
    const token=++revision;
    try{
      const available=!!xr && await xr.isSessionSupported('immersive-vr');
      if(token===revision)supported=available;
    }catch{if(token===revision)supported=false;}
    if(token===revision)availability(supported);
  };
  refresh();
  xr?.addEventListener('devicechange',refresh);
  window.addEventListener('focus',refresh);
  button.hidden=false;
  button.onclick=async()=>{
    if(busy)return;
    if(!globalThis.isSecureContext){notice('VRはHTTPSのページで利用できます。');return;}
    if(!xr || (desktopMac && supported===false)){notice(connectionGuide,true);refresh();return;}
    busy=true;button.disabled=true;
    let session;
    try{
      if(active){await active.end();return;}
      // A headset may have connected since the last capability check.
      button.textContent='VRを開始中…';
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
      else if(!supported || error.name==='NotSupportedError')notice(connectionGuide,true);
      else notice('VRを開始できませんでした。ヘッドセットとの接続を確認して、もう一度押してください。');
      refresh();
    }finally{busy=false;button.disabled=false;if(!active)button.textContent='VRで見る';}
  };
}
