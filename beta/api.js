export async function api(){throw Error("Tính năng này cần ứng dụng phòng khám.");}
export const handNames={left:'Tay trái', right:'Tay phải'};
export const fingerNames={thumb:'ngón cái',index:'ngón trỏ',middle:'ngón giữa',ring:'ngón áp út',little:'ngón út'};
export function element(tag,text,className) {
  const node=document.createElement(tag);
  if(text!==undefined) node.textContent=text;
  if(className) node.className=className;
  return node;
}
