// The board emits newline-delimited ASCII. Chunks need not end at a line boundary.
export function serialLines(accept,invalid){
  const decoder=new TextDecoder();
  let pending='',discard=false;
  function line(text){
    const match=/^\s*Luc an:\s*[-+]?\d+(?:\.\d+)?\s*kg\s*\|\s*RAW:\s*(-?\d{1,8})\s*\|\s*OFFSET:\s*(-?\d{1,8})\s*$/i.exec(text);
    if(!match || match.slice(1).some(n=>Number(n)<-8388608 || Number(n)>8388607)){invalid();return;}
    accept(match[1]+' '+match[2]);
  }
  return bytes=>{
    const parts=decoder.decode(bytes,{stream:true}).split('\n');
    for(const [i,part] of parts.entries()){
      if(!discard){
        if(pending.length+part.length>256){pending='';discard=true;invalid();}
        else pending+=part;
      }
      if(i<parts.length-1){
        if(!discard && pending.trim())line(pending);
        pending='';discard=false;
      }
    }
  };
}
