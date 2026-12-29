// Command model for the existing R30 menu builders. These are logical controls,
// with no layout engine or embedded browser. The Godot HUD owns their display.
// Store live IDs only, so that rebuilding a tab retires every old command.
const widgets=new Map(),nativeIds=new Map(),captures=new Map(),observers=[]
let uid=0,pointTarget=null,viewInsets=null
const dataKey=k=>k.slice(5).replace(/-(.)/g,(_,c)=>c.toUpperCase())
const flags=['hidden','checked','disabled','inert']
class Styles{
 setProperty(k,v){this[k]=String(v)}
 removeProperty(k){delete this[k]}
 getPropertyValue(k){return this[k]||''}
}
class Classes{
 constructor(node){this.node=node}
 names(){return new Set(this.node.className.split(/\s+/).filter(Boolean))}
 contains(v){return this.names().has(v)}
 add(...values){const a=this.names();for(const v of values)a.add(v);this.node.className=[...a].join(' ')}
 remove(...values){const a=this.names();for(const v of values)a.delete(v);this.node.className=[...a].join(' ')}
 toggle(v,on=!this.contains(v)){if(on)this.add(v);else this.remove(v);return !!on}
}
class MutationObserver{
 constructor(fn){this.fn=fn}
 observe(node,options){observers.push({node,options,fn:this.fn})}
}
function notifyAttr(widget,k){
 for(const {node,options,fn} of observers){
  if(options.attributeFilter.includes(k)&&(widget===node||options.subtree&&node.contains(widget)))fn()
 }
}
class Widget {
 constructor(tag){
  this.uid=++uid;this.tag=tag;this.tagName=tag.toUpperCase()
  this.attrs=Object.create(null);this.dataset=Object.create(null)
  this.style=new Styles();this.className='';this.classList=new Classes(this)
  this._nodes=[];this._id='';this._value='';this._text='';this._html=''
  this.listeners=new Map();this.parentElement=null;this.isConnected=false
  this.scrollTop=this.scrollLeft=this.clientLeft=this.clientTop=0
  this.open=this._hidden=this.checked=this.disabled=this.inert=false
  if(tag==='canvas'){this.width=300;this.height=150}
 }
 getContext(kind){
  if(this.tag!=='canvas'||kind!=='2d')return null
  // View widgets are presentation targets. Their GL pixels go straight
  // to Godot. Only off-screen textures allocate a NativeCanvas.
  return this.context??={canvas:this}
 }
 set width(v){this._w=+v}
 get width(){return this._w}
 set height(v){this._h=+v}
 get height(){return this._h}
 get id(){return this._id}
 set id(v){
  if(nativeIds.get(this.id)===this)nativeIds.delete(this.id)
  this._id=String(v)
  if(v&&this.isConnected)nativeIds.set(this.id,this)
 }
 get hidden(){return this._hidden}
 set hidden(v){if(this._hidden!==!!v){this._hidden=!!v;notifyAttr(this,'hidden')}}
 set value(v){this._value=String(v);if(this.tag==='output')this.textContent=v}
 get value(){return this.tag==='output'?this.textContent:this._value}
 setAttribute(k,v){
  v=String(v)
  if(k==='style'){
   for(const spec of v.split(';')){
    const i=spec.indexOf(':')
    if(i>0)this.style.setProperty(spec.slice(0,i).trim(),spec.slice(i+1).trim())
   }
  }else if(k==='class')this.className=v
  else if(k.startsWith('data-'))this.dataset[dataKey(k)]=v
  else if(flags.includes(k))this[k]=true
  else if(['id','title','type','min','max','step','width','height','src','value','alt'].includes(k))this[k]=v
  else this.attrs[k]=v
  notifyAttr(this,k)
 }
 getAttribute(k){
  if(k.startsWith('data-'))return this.dataset[dataKey(k)]??null
  if(flags.includes(k))return this[k]?'':null
  if(k==='class')return this.className
  if(k==='value'&&this.value==='')return null
  return this.attrs[k]??this[k]??null
 }
 hasAttribute(k){return this.getAttribute(k)!=null}
 removeAttribute(k){
  if(flags.includes(k))this[k]=false
  else if(k.startsWith('data-'))delete this.dataset[dataKey(k)]
  else delete this.attrs[k]
 }
 toggleAttribute(k,on=!this.hasAttribute(k)){if(on)this.setAttribute(k,'');else this.removeAttribute(k);return !!on}
 attach(on){
  if(this.isConnected===on)return
  this.isConnected=on
  if(on){widgets.set(this.uid,this);if(this.id)nativeIds.set(this.id,this)}
  else{
   widgets.delete(this.uid)
   if(nativeIds.get(this.id)===this)nativeIds.delete(this.id)
   for(const [pointer,w] of captures)if(w===this)captures.delete(pointer)
  }
  for(const child of this._nodes)child.attach(on)
 }
 get children(){return this._nodes.filter(w=>w.tag!=='text')}
 get parentNode(){return this.parentElement}
 get childElementCount(){return this.children.length}
 get firstChild(){return this._nodes[0]}
 get lastChild(){return this._nodes.at(-1)}
 get firstElementChild(){return this.children[0]}
 get lastElementChild(){return this.children.at(-1)}
 get nextElementSibling(){const rows=this.parentNode?.children||[];return rows[rows.indexOf(this)+1]}
 get previousElementSibling(){const rows=this.parentNode?.children||[];return rows[rows.indexOf(this)-1]}
 remove(){
  if(this.parentNode){
   const rows=this.parentNode._nodes
   rows.splice(rows.indexOf(this),1);this.parentElement=null;this.attach(false)
  }
 }
 cloneNode(deep){
  const node=new Widget(this.tag)
  Object.assign(node.attrs,this.attrs);Object.assign(node.dataset,this.dataset)
  node.className=this.className;node.hidden=this.hidden;node._text=this._text;node.svg=this.svg
  if(deep)for(const child of this._nodes)node.append(child.cloneNode(true))
  return node
 }
 insertBefore(child,before){
  if(child===before)return
  if(!(child instanceof Widget)){const text=new Widget('text');text._text=String(child);child=text}
  child.remove();child.parentElement=this
  if(before)this._nodes.splice(this._nodes.indexOf(before),0,child)
  else this._nodes.push(child)
  child.attach(this.isConnected)
 }
 append(...nodes){for(const w of nodes)this.insertBefore(w,null)}
 add(node){this.append(node)}
 before(node){this.parentNode.insertBefore(node,this)}
 prepend(...nodes){for(const w of nodes.reverse())this.insertBefore(w,this.firstChild)}
 replaceChildren(...nodes){
  for(const child of this._nodes){child.parentElement=null;child.attach(false)}
  this._nodes=[];this.append(...nodes)
 }
 set textContent(t){
  if(this.tag==='text'){this._text=String(t);return}
  this.replaceChildren()
  if(t!==''&&t!=null)this.append(String(t))
 }
 get textContent(){return this.tag==='text'?this._text:this._nodes.map(c=>c.textContent).join('')}
 get innerHTML(){return this._html}
 set innerHTML(value){this.replaceChildren();this._html=value;readControls(this,value)}
 insertAdjacentHTML(where,value){
  if(where==='beforeend')readControls(this,value)
  else{
   const group=new Widget('group')
   readControls(group,value)
   if(where==='afterend')for(const w of [...group._nodes].reverse())this.parentNode.insertBefore(w,this.nextElementSibling)
   else if(where==='beforebegin')for(const w of [...group._nodes])this.parentNode.insertBefore(w,this)
   else this.prepend(...group._nodes)
  }
 }
 contains(w){while(w){if(w===this)return true;w=w.parentNode}return false}
 matches(selector){
  if(selector.includes(','))return selector.split(',').some(s=>this.matches(s.trim()))
  const parts=selector.trim().split(/\s+/)
  const simple=parts.pop()
  for(const [,not] of simple.matchAll(/:not\(([^)]+)\)/g))if(this.matches(not))return false
  const value=simple.replace(/:not\([^)]+\)/g,'')
  const name=value.match(/^[\w-]+/)?.[0]
  if(name&&this.tag!==name)return false
  for(const [,token,key] of value.matchAll(/([#.])([\w-]+)/g)){
   if(token==='#'?this.id!==key:!this.classList.contains(key))return false
  }
  for(const [,k,v] of value.matchAll(/\[([\w-]+)(?:=["']?([^"'\]]+)["']?)?\]/g)){
   const a=this.getAttribute(k)
   if(a==null||v!==undefined&&String(a)!==v)return false
  }
  return !parts.length||!!this.parentNode?.closest(parts.join(' '))
 }
 closest(selector){for(let w=this;w;w=w.parentNode)if(w.matches(selector))return w;return null}
 querySelectorAll(selector){
  const result=[]
  function visit(w){
   for(const c of w._nodes)if(c.tag!=='text'){
    if(c.matches(selector))result.push(c)
    visit(c)
   }
  }
  visit(this)
  return result
 }
 querySelector(s){return this.querySelectorAll(s)[0]||null}
 addEventListener(type,fn,o={}){
  if(!this.listeners.has(type))this.listeners.set(type,[])
  this.listeners.get(type).push({fn,once:o.once,capture:o===true||!!o.capture})
 }
 removeEventListener(type,fn){
  const items=this.listeners.get(type)
  if(items)this.listeners.set(type,items.filter(item=>item.fn!==fn))
 }
 setPointerCapture(pointer){captures.set(pointer,this)}
 releasePointerCapture(pointer){captures.delete(pointer)}
 hasPointerCapture(pointer){return captures.get(pointer)===this}
 focus(){}
 blur(){}
 click(){if(!this.disabled)dispatch(this,{type:'click',detail:0})}
 showModal(){this.open=true}
 close(){if(this.open){this.open=false;dispatch(this,{type:'close'})}}
 getBoundingClientRect(){
  let [left,top,width,height]=this.rect||[0,0,this.width||56,this.height||42]
  if(this.id==='aimFrame'){
   ;[left,top,width,height]=['left','top','width','height'].map(k=>parseFloat(this.style[k]))
  }else if(this.id==='viewBounds'){
   const bounds=viewInsets||[0,Math.min(58,nativeHeight*.1),0,Math.min(86,nativeHeight*.15)]
   left=bounds[0];top=bounds[1];width=nativeWidth-left-bounds[2];height=nativeHeight-top-bounds[3]
  }else if(['bay','game','target','hudFoot'].includes(this.id)){
   width=nativeWidth;height=nativeHeight
  }else if(this.id==='quickTools'){width=Math.min(670,nativeWidth*.65);height=50}
  return {left,top,width,height,x:left,y:top,right:left+width,bottom:top+height}
 }
 get clientWidth(){return this.getBoundingClientRect().width}
 get clientHeight(){return this.getBoundingClientRect().height}
 get offsetWidth(){return this.clientWidth}
 get offsetHeight(){return this.clientHeight}
 get offsetTop(){return this.getBoundingClientRect().top}
 get offsetLeft(){return this.getBoundingClientRect().left}
 get scrollHeight(){return this.clientHeight}
 get scrollWidth(){return this.clientWidth}
}
class Option extends Widget{
 constructor(label,value){super('option');this.textContent=label;this.value=value}
}
// Only format tokens used by R30 control templates. No script or style
// interpretation. SVG paths stay opaque and are rasterized by Godot.
function readControls(widget,source){
 const path=[widget]
 const tokens=/<svg\b[^>]*>[\s\S]*?<\/svg>|<!--[\s\S]*?-->|<\/?[a-zA-Z][^>]*>|[^<]+|</g
 for(const [token] of String(source).matchAll(tokens)){
  if(token.startsWith('<!--'))continue
  if(token.startsWith('</')){
   const closing=token.slice(2,-1).trim()
   for(let i=path.length-1;i>0;i--)if(path[i].tag===closing){path.length=i;break}
   continue
  }
  const parent=path.at(-1),match=token.match(/^<([\w-]+)/)
  if(!match){
   if(token.trim())parent.append(token.replaceAll('&lt;','<').replaceAll('&gt;','>').replaceAll('&amp;','&'))
   continue
  }
  const tag=match[1],w=new Widget(tag)
  if(tag==='svg')w.svg=token
  else for(const [,k,a,b,c] of token.slice(match[0].length,-1).matchAll(/([\w-]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+)))?/g))w.setAttribute(k,a??b??c??'')
  parent.append(w)
  if(!['svg','hr','br','input','img'].includes(tag)&&!token.endsWith('/>'))path.push(w)
 }
}
function dispatch(node,event){
 const chain=[]
 for(let n=node;n;n=n.parentNode)chain.push(n)
 let stop=false,immediate=false
 pointTarget=node
 const e={target:node,detail:1,timeStamp:performance.now(),cancelable:true,defaultPrevented:false,
  preventDefault(){this.defaultPrevented=true},stopPropagation(){stop=true},
  stopImmediatePropagation(){stop=immediate=true},...event}
 function send(to,capture){
  e.currentTarget=to
  for(const item of to.listeners.get(e.type)||[]){
   if(item.capture!==capture)continue
   if(item.once)to.removeEventListener(e.type,item.fn)
   item.fn.call(to,e)
   if(immediate)return
  }
  if(!capture)to['on'+e.type]?.(e)
 }
 for(let i=chain.length-1;i>=0&&!stop;i--)send(chain[i],true)
 for(const to of chain)if(!stop)send(to,false)
 return e
}
const matchMedia=q=>({matches:nativeTouch&&q.includes('coarse')})
let devicePixelRatio=Math.max(.5,Math.min(6,Number(nativeScale)||1))
const window=Object.assign(new Widget('window'),{matchMedia,devicePixelRatio})
const document=new Widget('document')
window.attach(true);window.append(document)
document.getElementById=id=>nativeIds.get(id)||null
document.elementFromPoint=()=>pointTarget
document.documentElement=document
document.createElement=tag=>tag==='canvas'?new NativeCanvas():new Widget(tag)
const getComputedStyle=()=>({paddingBottom:nativeWidth<nativeHeight?'64px':'0px'})
const timers=new Map()
let timerId=0
function setTimeout(fn,delay=0){
 timers.set(++timerId,{fn,due:performance.now()+delay})
 return timerId
}
const clearTimeout=id=>timers.delete(id)
const requestAnimationFrame=fn=>setTimeout(fn,-Infinity)
const cancelAnimationFrame=clearTimeout
