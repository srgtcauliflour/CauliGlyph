'use strict';
// Local browser adapter. Each start owns its stream, decoder and timer.
// Only one frame can be in flight. Dropping stale views keeps latency bounded.
class LiveScanner {
  constructor(video,workerCode,callbacks){
    this.video=video;
    this.workerCode=workerCode;
    this.callbacks=callbacks;
    this.session=null;
  }
  stop(message='Paused. Accepted frames are kept.'){
    const s=this.session;
    if(!s)return;
    this.session=null;
    clearTimeout(s.timer);
    s.worker?.terminate();
    if(s.workerURL)URL.revokeObjectURL(s.workerURL);
    if(s.stream)for(const track of s.stream.getTracks())track.stop();
    const v=this.video;
    v.onerror=null;
    v.pause();
    v.srcObject=null;
    if(s.url){
      v.removeAttribute('src');
      v.load();
      URL.revokeObjectURL(s.url);
    }
    this.callbacks.state(false,message);
  }
  async start(file){
    if(this.session)return;
    const s=this.session={};
    const v=this.video;
    this.callbacks.state(true,file?'Opening video…':'Requesting camera access…');
    try{
      v.muted=true;
      v.playsInline=true;
      v.loop=!!file;
      if(file){
        s.url=URL.createObjectURL(file);
        v.src=s.url;
      }else{
        if(!globalThis.navigator?.mediaDevices?.getUserMedia){
          this.stop('Camera unavailable here. Open in a browser that allows camera access, or select a video or photos.');
          return;
        }
        const stream=await navigator.mediaDevices.getUserMedia({
          audio:false,video:{facingMode:{ideal:'environment'},width:{ideal:1920},height:{ideal:1080}}
        });
        if(s!==this.session){
          for(const track of stream.getTracks())track.stop();
          return;
        }
        s.stream=stream;
        const track=stream.getVideoTracks()[0];
        if(!track||track.readyState==='ended')throw Error('Camera unavailable.');
        track.addEventListener('ended',()=>{
          if(s===this.session)this.stop('Camera interrupted. Start again to resume.');
        });
        v.srcObject=stream;
      }
      v.onerror=()=>{
        if(s===this.session)this.stop('Video unavailable. Try another recording or select photos.');
      };
      await v.play();
      if(s!==this.session)return;
      const canvas=document.createElement('canvas');
      s.ctx=canvas.getContext('2d',{willReadFrequently:true});
      if(!s.ctx)throw Error('Canvas unavailable.');
      this.attachWorker(s);
      this.callbacks.ready();
      this.callbacks.hint(file?'Replaying video until verified.':'Centre the entire square inside the guide.');
      this.schedule(s,0);
    }catch(e){
      if(s===this.session)this.stop(file?'Cannot play this video. Try another format or photos.':
        e.name==='NotAllowedError'?'Camera access was denied. Allow access or select a video or photos.':
        'Camera unavailable. Close other camera apps or select a video or photos.');
    }
  }
  attachWorker(s){
    if(typeof Worker==='undefined')return;
    try{
      s.workerURL=URL.createObjectURL(new Blob([this.workerCode],{type:'text/javascript'}));
      s.worker=new Worker(s.workerURL);
      s.worker.onmessage=e=>this.deliver(s,e.data);
      s.worker.onerror=e=>{
        e.preventDefault();
        if(s!==this.session)return;
        s.worker.terminate();
        s.worker=null;
        this.schedule(s);
      };
    }catch{ s.worker=null }
  }
  schedule(s,delay=120){
    if(s!==this.session)return;
    clearTimeout(s.timer);
    s.timer=setTimeout(()=>this.sample(s),delay);
  }
  sample(s){
    if(s!==this.session)return;
    const v=this.video;
    if(v.readyState<2||!v.videoWidth||!v.videoHeight)return this.schedule(s);
    try{
      const side=Math.min(v.videoWidth,v.videoHeight),n=Math.min(side,1080);
      const {ctx}=s;
      if(ctx.canvas.width!==n||ctx.canvas.height!==n)ctx.canvas.width=ctx.canvas.height=n;
      ctx.drawImage(v,(v.videoWidth-side)/2,(v.videoHeight-side)/2,side,side,0,0,n,n);
      const {data}=ctx.getImageData(0,0,n,n);
      const image={width:n,height:n,data};
      if(s.worker)s.worker.postMessage(image,[data.buffer]);
      else this.deliver(s,CauliGlyph.inspectOptical(image));
    }catch{
      this.stop('Cannot read the preview. Try a saved frame.');
    }
  }
  async deliver(s,{frame,diagnostics}){
    if(s!==this.session)return;
    try{
      if(frame){
        const done=await this.callbacks.accept(frame,()=>s===this.session);
        if(s!==this.session)return;
        if(done){this.stop('Verified. Capture stopped.');return}
      }else{
        this.callbacks.miss(diagnostics);
      }
    }catch(e){
      if(s!==this.session)return;
      this.stop(e.message||'Verification failed. Reset and retry.');
      return;
    }
    this.schedule(s);
  }
}
if(typeof module==='object'&&module.exports)module.exports=LiveScanner;
