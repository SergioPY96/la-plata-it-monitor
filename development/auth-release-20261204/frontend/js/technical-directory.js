// Public inventory presentation. No administrative operations or diagnostics.
export function initializeTechnicalDirectory({document,onRefresh,setTimer=setTimeout,clearTimer=clearTimeout}) {
  const find=id=>document.getElementById(id),view=find('technical-directory');
  if(!view)return null;
  const search=find('directory-search'),enabled=find('directory-enabled'),list=find('branches-list'),table=find('branches-table');
  let branches=[],timer,destroyed=false;
  const normalize=value=>String(value??'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().trim();
  function render(){
    const query=normalize(search.value),state=enabled.value;
    const rows=branches.filter(b=>(!state||b.enabled===(state==='enabled'))&&(!query||(/^\d{1,2}$/.test(query)?b.number===Number(query):[b.name,b.default_dvr_ip].some(v=>normalize(v).includes(query))))).sort((a,b)=>a.number-b.number);
    const scroll=table.scrollTop,left=table.scrollLeft;list.replaceChildren();
    for(const branch of rows){const row=document.createElement('tr');row.dataset.branchNumber=String(branch.number);
      for(const value of [String(branch.number).padStart(2,'0'),branch.name,branch.default_dvr_ip]){const cell=document.createElement('td');cell.textContent=value;row.append(cell);}
      const cell=document.createElement('td'),badge=document.createElement('span');badge.className='branch-state '+(branch.enabled?'is-enabled':'is-disabled');badge.textContent=branch.enabled?'Habilitada':'Deshabilitada';cell.append(badge);row.append(cell);list.append(row);
    }
    table.hidden=rows.length===0;table.scrollTop=scroll;table.scrollLeft=left;
    find('directory-count').textContent=rows.length+' de '+branches.length+' sucursales';find('directory-empty').hidden=rows.length>0||branches.length===0;
  }
  function stop(){if(timer!==undefined)clearTimer(timer);timer=undefined;}
  function schedule(){stop();if(destroyed||view.hidden||document.hidden)return;timer=setTimer(async()=>{timer=undefined;await onRefresh();schedule();},30000);timer?.unref?.();}
  function navigation(event){const tab=event.target.closest?.('.module-nav a');if(!tab)return;
    if(tab.id==='technical-directory-tab'){event.preventDefault();for(const id of ['dashboard','branches','devices','incidents'])find(id).hidden=true;for(const link of document.querySelectorAll('.module-nav a'))link.removeAttribute('aria-current');tab.setAttribute('aria-current','page');view.hidden=false;schedule();}
    else{view.hidden=true;find('technical-directory-tab').removeAttribute('aria-current');stop();}
  }
  search.addEventListener('input',render);enabled.addEventListener('change',render);document.addEventListener('click',navigation,true);document.addEventListener('visibilitychange',schedule);
  return {render(data){branches=[...data];render();},destroy(){destroyed=true;stop();search.removeEventListener('input',render);enabled.removeEventListener('change',render);document.removeEventListener('click',navigation,true);document.removeEventListener('visibilitychange',schedule);}};
}
