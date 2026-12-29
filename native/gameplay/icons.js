// The platform resolves HUD glyphs and the 25 instrument tiles.
function icon(name){return '<i data-i="'+name+'"></i>'}
function sprite(index){
 const c=new Widget('canvas')
 c.width=c.height=164
 c.dataset.sprite=index
 return c
}
