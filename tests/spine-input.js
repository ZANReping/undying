// node tests/continuity.cjs --spine-input
// Pick the actual triangles on screen. Drive the camera handlers, not
// the force inputs, and lift the secondary finger before releasing.
{
 const C=a.controls,{state}=C,target={style:{},setPointerCapture(){}}
 Object.assign(globalThis,{target,window:{addEventListener(){}},point:e=>[e.clientX,e.clientY],
  actions:{cancel(){},gripAt:()=>false,handles:{wheel:()=>false},bladeWheel:()=>false,leave(){}},
  reticle:{style:{},firstElementChild:{},classList:{toggle(){}}},renderArea:{clientWidth:627},
  roomFrame:{x0:0,x1:627,y0:0,y1:627,span:627,contains:(x,y)=>x>=0&&x<=627&&y>=0&&y<=627},
  save(){}})
 document.addEventListener=()=>{}
 const button=viewerAction
 viewerAction=()=>{}
 C.install()
 viewerAction=button;delete globalThis.window
 ready=true;dragMode=true;avatar=a
 Object.assign(s,{outfit:'gym',motion:true,detail:true,pain:0,loose:{},marks:[],footwear:barePair()})
 let time=1000
 const steps=n=>{while(n--)simulate()}
 function check(row,touch){
  resetCarrier();s.cup=touch?'E':'A'
  markRevision++;rebuildRig()
  steps(35);a.render(time+=99);a.scene.updateMatrixWorld(true)
  C.reset(true);state.center.set(314,-row,10)
  Object.assign(state,{distance:425,turn:0,tilt:0,roll:0});C.place()
  const e={clientX:313.5,clientY:313.5,pointerType:touch?'touch':'mouse',pointerId:7,button:0,buttons:1}
  target.onpointerdown(e)
  assert(C.canFlip()&&canBendTrunk(grab)&&Math.abs(grab.pad.y-row)<1)
  toggleTrunkBrace(grab)
  const second={...e,clientY:386,pointerId:8}
  if(touch)target.onpointerdown(second)
  for(let i=0;i<24;i++){
   if(touch){
    e.clientY-=3.4;second.clientY+=3.4
    target.onpointermove(e);target.onpointermove(second)
   }else{
    e.clientX+=6;target.onpointermove(e)
    target.onwheel({deltaY:-22,preventDefault(){}})
   }
   steps(2)
  }
  steps(25);a.render(time+=99)
  const d=trunk.upper,h=d.frame.bow.bend
  assert(h>.28&&grab.height>32&&reticle.firstElementChild.textContent.includes('弯曲'))
  if(touch)target.onpointerup({...second,type:'pointerup'})
  assert(grab?.brace)
  e.clientX+=2;target.onpointermove(e);steps(1)
  assert(Math.abs(d.frame.bow.bend-h)<.15)
  target.onpointerup({...e,type:'pointerup'})
  assert(!grab)
  steps(130);a.render(time+=99)
  assert(!articulated(d)&&Math.abs(d.z)<1)
  console.log('OK grip, bend and release',row,e.pointerType,h)
 }
 check(146,false)
 check(241,true)
}
