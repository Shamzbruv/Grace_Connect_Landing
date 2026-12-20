(() => {
  'use strict';
  const el = name => document.getElementById('gc' + name);
  const form = el('Studio'), video = el('Video'), file = el('File'), target = el('Target');
  const status = el('Status'), canvas = el('Poster'), caption = el('Caption');
  let url, poster, busy = false, requestId = null, client, frame = 0;
  const update = () => {
    const feed = target.value === 'feed';
    el('CategoryLabel').hidden = el('CommentsLabel').hidden = feed;
    el('Visibility').textContent = 'Public to the Grace Connect community. ' +
      (target.value === 'reels' ? 'The reel stays visible until removed.' :
       'Feed posts expire after 30 days.' + (feed ? '' : ' The reel stays visible until removed.'));
    el('Copy').textContent = caption.value.trim();
    el('Publish').disabled = busy || !poster || !caption.value.trim() || !file.files.length;
    el('Frame').disabled = busy || video.readyState < 2 || !url;
  };
  function clearMedia() {
    frame++;
    poster = null;
    if (url) URL.revokeObjectURL(url);
    url = null;
    video.removeAttribute('src');
    video.load();
    canvas.width = 60;
    el('Details').textContent = 'Select an MP4 to preview your post.';
    update();
  }
  function takeCover() {
    if (!url || video.readyState < 2) return;
    const current = ++frame;
    poster = null;
    requestId = null;
    update();
    const scale = Math.min(1, 720 / Math.max(video.videoHeight,video.videoWidth));
    canvas.width = Math.round(video.videoWidth*scale);
    canvas.height = Math.round(video.videoHeight*scale);
    canvas.getContext('2d').drawImage(video,0,0,canvas.width,canvas.height);
    canvas.toBlob(blob => {
      if (current !== frame) return;
      if (!blob || blob.type !== 'image/webp' || blob.size > 512000) {
        status.textContent = 'Cover unavailable. Try another frame in Chrome.';
      } else {
        poster = blob;
        status.textContent = 'Cover ready. Review the caption and destination.';
      }
      update();
    },'image/webp',0.82);
  }
  form.addEventListener('input', () => { requestId = null; update(); });
  file.onchange = () => {
    clearMedia();
    const selected = file.files[0];
    if (!selected) return;
    if (!selected.size || selected.size>26214400 || selected.type!=='video/mp4') {
      status.textContent='Choose an MP4 no larger than 25 MB.';
      return;
    }
    status.textContent='Checking video…';
    url=URL.createObjectURL(selected);
    video.preload='auto';
    video.src=url;
  };
  video.onloadeddata = () => {
    if (!url || url!==video.currentSrc) return;
    if (!Number.isFinite(video.duration) || video.duration<0.5 || video.duration>60 ||
        !video.videoWidth || !video.videoHeight) {
      clearMedia();
      status.textContent='Choose a video between 0.5 and 60 seconds.';
      return;
    }
    el('Details').textContent=video.duration.toFixed(1)+' seconds · '+video.videoWidth+' × '+video.videoHeight;
    takeCover();
  };
  video.onerror=()=>{ if(url){clearMedia();status.textContent='Cannot play this MP4. Try H.264 video with AAC audio.';} };
  el('Frame').onclick=()=>{video.pause();takeCover();};
  async function refresh(archive=null) {
    const {data,error}=await client.rpc('gc_studio',{p_archive:archive});
    if(error) throw Error('Unable to load publishing history. Check your developer access.');
    const list=el('History');
    list.replaceChildren();
    if(!data.items.length) list.textContent='No official videos published yet.';
    for(const item of data.items) {
      const row=document.createElement('article'), copy=document.createElement('div');
      const label=document.createElement('strong'), body=document.createElement('p');
      label.textContent=({both:'Reels + Feed',feed:'Feed',reels:'Reels'})[item.destination]+' · '+
        new Date(item.created_at).toLocaleString()+(item.archived_at?' · Archived':'');
      body.textContent=item.caption;
      copy.append(label,body);
      row.append(copy);
      if(!item.archived_at){
        const button=document.createElement('button');
        button.className='btn btn-secondary';
        button.textContent='Archive';
        button.onclick=async()=>{
          if(busy || !confirm('Remove this publication from all selected destinations?\n\n'+item.caption.slice(0,120))) return;
          busy=true;
          el('Fields').disabled=true;
          try {await refresh(item.id);status.textContent='Archived.';}
          catch(e){status.textContent=e.message;}
          finally {busy=false;el('Fields').disabled=false;update();}
        };
        row.append(button);
      }
      list.append(row);
    }
  }
  form.onsubmit=async event=>{
    event.preventDefault();
    if(busy || el('Publish').disabled || !poster) return;
    video.pause();
    if(!confirm('Publish publicly as Grace Connect to '+target.selectedOptions[0].text+'?\n\n'+caption.value.trim())) return;
    const body=new FormData();
    requestId ||= crypto.randomUUID();
    body.set('video',file.files[0]);
    body.set('poster',poster,'poster.webp');
    body.set('caption',caption.value.trim());
    body.set('target',target.value);
    body.set('category',el('Category').value);
    body.set('ratio',String(video.videoWidth/video.videoHeight));
    body.set('comments',String(el('Comments').checked));
    body.set('request',requestId);
    busy=true;
    el('Fields').disabled=true;
    status.textContent='Uploading and publishing… Keep this page open.';
    try {
      const {data,error}=await client.functions.invoke('publish-official-video',{body});
      if(error || !data?.id){
        let detail;
        try {detail=(await error.context.json()).error;} catch {}
        throw Error(detail || 'Could not confirm publication. Check history before retrying.');
      }
      status.textContent='Published as Grace Connect.';
      form.reset();
      requestId=null;
      clearMedia();
      await refresh().catch(()=>{status.textContent+=' Refresh to see the latest history.';});
    } catch(e) {status.textContent=e.message;}
    finally {busy=false;el('Fields').disabled=false;update();}
  };
  window.loadPublishingStudio=async (db,session)=>{
    if(session?.developer_role!=='super_developer') throw Error('Super developer access required.');
    client=db;
    await refresh();
    el('Fields').disabled=busy;
    update();
  };
})();