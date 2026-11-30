export function motionPreference(button){
  const os=matchMedia('(prefers-reduced-motion: reduce)'),key='finger-rehab-reduced-motion';
  let saved=null;
  try{
    const value=localStorage.getItem(key);
    if(value==='true' || value==='false')saved=value==='true';
  }catch{}
  const current=()=>saved??os.matches;
  function display(){button.setAttribute('aria-pressed',String(current()));}
  button.onclick=()=>{
    saved=!current();try{localStorage.setItem(key,String(saved));}catch{}
    display();
  };
  os.addEventListener('change',display);display();return current;
}
