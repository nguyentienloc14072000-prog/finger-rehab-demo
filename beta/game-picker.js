const games={
  sky:['Sky Journey','Đưa khí cầu qua cổng độ cao'],
  garden:['Healing Garden','Tưới cây diên vĩ đến khi nở'],
  harvest:['Fruit Harvest','Hái táo và đặt vào giỏ']
};

export function describeGame(control,route,label){
  const [title,instruction]=games[route];
  const art=document.createElement('img'),caption=document.createElement('span');
  const name=document.createElement('strong'),detail=document.createElement('small');
  art.src='/finger-rehab-demo/beta/assets/game-'+route+'.jpg';art.alt='';art.width=160;art.height=96;
  name.textContent=title;detail.textContent=instruction;
  caption.append(name,detail);control.replaceChildren(art,caption);
  control.classList.add('game-choice');control.setAttribute('aria-label',label??title);
}
