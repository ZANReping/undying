// Contacts must follow the moving rim and leave the opposite orbit,
// the dental arch and the skin of a healed face unchanged.
{
 const {face,dentition,eyes}=a.patient
 const f=faceState,C=face.contacts
 Object.assign(s,{health:100,mind:100,marks:[],detail:true,pain:0,loose:{}})
 Object.assign(f,{stress:0,flinch:0,blink:0,jaw:.53,breath:0,clench:0})
 reaction.strength=reaction.pull=0
 const mark=(x,y,i,z=29)=>({region:0,p:0,i,x,y,spatial:true,trace:[[x,y,z,1]]})
 const orbit=mark(299.4,71.7,4)
 const teeth=mark(316.6,91.5,2)
 const front=eyes.parts[0].mesh.geometry.attributes
 const enamel=dentition.mesh.geometry.attributes
 function pose(marks,blink=0){
  s.marks=marks;markRevision++
  eyes.update(false);face.update(blink);dentition.pose(false)
  assert(face.relief.every(Number.isFinite))
  assert(face.surfaceNormals.every(Number.isFinite))
  for(const attribute of [enamel.position,enamel.color,enamel.normal,front.normal,front.position])
   assert(attribute.array.every(Number.isFinite))
 }
 pose([])
 const ref={teeth:enamel.position.array.slice(),color:enamel.color.array.slice(),
  skin:face.relief.slice(),pos:front.position.array.slice(),normal:front.normal.array.slice()}
 const changed=(buffer,original,tol=1e-5)=>buffer.reduce((n,v,i)=>n+(Math.abs(v-original[i])>tol),0)
 pose([orbit])
 assert(C.rim[0].w>.9&&!C.rim[1].w&&!C.oral.w)
 assert(eyes.parts[0].channels.count===1&&!eyes.parts[1].channels.count)
 assert(changed(front.position.array,ref.pos)>.001*front.position.array.length)
 assert(changed(face.relief,ref.skin)>.1)
 const rev=C.revision
 for(const blink of [.1,.33,.62,.9,1,.84,0])face.update(blink)
 assert.equal(C.revision,rev)
 // A closed lid shields the anterior optical surface, and an empty
 // socket cannot hand a newer impact to a previously removed globe.
 pose([{...orbit,i:0,screened:1}])
 assert(C.rim[0].w>.9&&!eyes.parts[0].channels.count)
 pose([{...orbit,orbits:1}])
 assert(!eyes.parts[0].damage&&C.rim[0].w>.9)
 pose([{...orbit,cranial:'leftBrain'},{...teeth,globe:'rightEye'},
       {...orbit,hair:true},mark(299,72,5,6)])
 assert(!C.load.some(Boolean)&&!C.oral.w&&!C.rim[0].w)
 pose([teeth])
 assert.equal(C.rim[0].w+C.rim[1].w,0)
 assert(C.oral.w>.9&&C.oral.z===2)
 assert(changed(enamel.position.array,ref.teeth)>1)
 assert(changed(enamel.color.array,ref.color)>1)
 pose([{...orbit,x:280,trace:[[280,68,29,.84],[313,74,29,.84]]}])
 assert(C.rim[0].w>.8&&C.axes[0].y>.13)
 pose([])
 assert.deepEqual(front.position.array,ref.pos)
 assert.deepEqual(front.normal.array,ref.normal)
 assert.deepEqual(enamel.position.array,ref.teeth)
 assert.deepEqual(enamel.color.array,ref.color)
 assert.deepEqual(face.relief,ref.skin)
 console.log('OK  orbital rim, sealed lid, dental contact, depth rejection, isolated channels and pristine restoration')
}
