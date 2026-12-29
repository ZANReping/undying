// Check the real cap mesh, including the two coincident bind faces.
// Run with node tests/continuity.cjs --passages.
{
 const V=THREE.Vector3,{mesh,surfaceIndex}=a.patient
 const touch=makeTouchPoints(THREE,a.model,a.patient,a.loose,a.ward)
 const probes=makeProbes(THREE,a.model,a.patient,a.ward.props,a.controls,touch)
 const neck={id:0,p:0,cut:true,i:7,neck:true,r:11.8,y:neckLine,x:314}
 const cut=y=>({...trunkSite({region:3,y}),p:y<174?3:4,i:7,cut:true})
 const mid=cut(191),upper=cut(156)
 function install(marks){
  s.marks=marks;markRevision++;rebuildRig()
  for(let i=0;i<4;i++)simulate()
  a.render(200);a.scene.updateMatrixWorld(true)
 }
 function sample(tile,x,y){
  const F=surfaceIndex.triangles,{hitPage:H,section:S}=g.attributes
  const tri=new THREE.Triangle(),p=new V(x,y,0),pt=new V(),w=new V(),local=new V(),z=new V()
  const uv=(d,i)=>d.set(S.getX(i),S.getY(i),0)
  for(let i=0;i<F.length;i+=3){
   const a=F[i],b=F[i+1],c=F[i+2]
   if(S.getW(a)<.5||H.getX(a)!==tile)continue
   uv(tri.a,a);uv(tri.b,b);uv(tri.c,c)
   if(!tri.containsPoint(p)||tri.getArea()<1e-9)continue
   tri.getBarycoord(p,w)
   local.setScalar(0).addScaledVector(z.fromBufferAttribute(position,a),w.x)
    .addScaledVector(z.fromBufferAttribute(position,b),w.y).addScaledVector(z.fromBufferAttribute(position,c),w.z)
   const point=mesh.localToWorld(pt.copy(local))
   return {...mesh.userData.pick({face:{a,b,c},point}),world:point,local}
  }
  assert.fail('no such cap '+[tile,x,y])
 }
 s.motion=false;s.detail=true
 install([neck,mid])
 const points=[]
 for(const i of [0,1]){
  for(const [tile,u,v,key] of [[80+i,.01,.32,'trachea'],[80+i,-.05,-.098,'oesophagus'],[82+i,.08,.066,'torso']]){
   const q=sample(tile,u,v)
   assert.equal(q.tile,tile)
   const ch=touch.passage(q)
   assert(ch.key.startsWith(key)&&touch.exists(ch.key),key+' passage')
   const t=touch.contact(q)
   assert(t&&t.pos.distanceTo(q.local)<.035,key+' side '+i)
   assert.equal(t.data.tile,tile)
   const d=JSON.parse(JSON.stringify(t.data))
   points.push({old:tile,site:touch.make(d),ch})
  }
 }
 assert.equal(touch.passage(sample(80,.79,.061)),undefined)
 install([mid,neck,upper])
 for(const {old,site,ch} of points){
  assert(touch.exists(ch.key)&&touch.read(site))
  const target=old<82?old:old+2
  assert.equal(site.data.tile,target)
  for(const i of site.anchor.slice(0,3))assert.equal(g.attributes.hitPage.getX(i),target)
 }
 const q=sample(80,.04,.321)
 const cfg={...workDefaults[18],depth:90}
 const p=probes.place(0,0,q,cfg)
 assert(p.socket&&p.depth>1&&p.depth<=p.socket.depth)
 const seat=p.site.pos.clone(),n=new V().fromArray(p.socket.out)
 cfg.pitch=-cfg.pitch;cfg.yaw+=180
 probes.adjust(cfg,'pitch')
 assert(!p.socket&&p.recorded.plane)
 const h=new V(0,0,1).applyQuaternion(p.q)
 const gap=p.pos.clone().sub(seat).dot(n)-Math.abs(h.dot(n))*(cfg.length-cfg.diameter)/2-cfg.diameter/2
 assert(gap>=0,'flipped probe crosses intact supporting plane')
 probes.remove()
 install([upper])
 for(const {site,ch} of points)assert(!touch.exists(ch.key)&&!touch.read(site))
 console.log('OK bilateral airway, esophagus and torso contacts, atlas reordering, rim release and healing')
}
