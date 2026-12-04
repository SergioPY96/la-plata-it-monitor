// Preserve reading position and keyboard focus across snapshot rendering.
export function preserveView(root,render){
 const document=root.ownerDocument,active=document.activeElement;
 const owner=active?.closest('details[data-channel-details],[data-camera-recorder],tr[data-branch-number],#dashboard-device-list tr');
 const focus=root.contains(active)&&owner?{selector:owner.dataset.channelDetails?'details[data-channel-details="'+owner.dataset.channelDetails+'"]':owner.dataset.cameraRecorder?'[data-camera-recorder="'+owner.dataset.cameraRecorder+'"]':owner.dataset.branchNumber?'tr[data-branch-number="'+owner.dataset.branchNumber+'"]':'#dashboard-device-list tr',text:active.textContent,data:JSON.stringify({...active.dataset})}:null;
 const scroll=[...root.querySelectorAll('.table-scroll')].map(n=>[n,n.scrollTop,n.scrollLeft]);
 const open=[...root.querySelectorAll('details[data-channel-details]')].filter(n=>n.open).map(n=>n.dataset.channelDetails);
 render();
 for(const [node,top,left] of scroll)if(node.isConnected){node.scrollTop=top;node.scrollLeft=left;}
 for(const node of root.querySelectorAll('details[data-channel-details]'))node.open=open.includes(node.dataset.channelDetails);
 if(focus){const button=[...root.querySelectorAll(focus.selector+' button,'+focus.selector+' summary')].find(n=>n.textContent===focus.text&&JSON.stringify({...n.dataset})===focus.data);button?.focus({preventScroll:true});}
}
