// Run with node tests/continuity.cjs --yarn. Drive the same material
// and geometry updates as the wardrobe. One compilation per garment is
// sufficient even when the thumb moves from one end of a slider to the other.
{
 s.footwear=barePair()
 const pattern=a.patient.footwear.pattern(5)
 const seen=new Set()
 let n=0
 for(const key of Object.keys(sockTop)){
  const silk=sheerSock(key)
  const item=makeStocking(THREE,5,pattern,key,[],position.array)
  const {material,geometry}=item.mesh,chart=geometry.attributes.course
  const cache=material.customProgramCacheKey()
  const shader={...THREE.ShaderLib.standard,uniforms:{}}
  material.onBeforeCompile(shader)
  const {hose,ground,weft,accent,stitchLoad,toeEnd}=shader.uniforms
  const vector=hose.value,color=ground.value
  assert.equal(material.transparent,silk)
  assert.equal(toeEnd.value,item.end+.3)
  if(!silk)assert.equal(sockStyles[key].length,4)
  for(const top of [343,412,500])for(const thickness of [8,40,120]){
   for(const sockTone of [0,1,2,3])for(const tightness of [0,100]){
    const style=footStyle({sock:key,top,sockTone,thickness,tightness})
    item.fit(style,'none')
    assert.equal(item.mesh.material,material)
    assert.equal(material.customProgramCacheKey(),cache)
    assert.equal(hose.value,vector);assert.equal(ground.value,color)
    assert.equal(color.getHex(),sockYarn(key,style.sockTone))
    seen.add(color.getHex())
    if(!silk){
     const palette=sockStyles[key][sockTone]
     for(const [i,u] of [ground,weft,accent].entries()){
      assert.equal(u.value.getHexString(),palette[i+1].slice(1))
     }
    }
    assert.equal(vector.y,style.top-518)
    assert.equal(vector.z,style.sockTone)
    assert.equal(vector.w,(style.thickness-8)/112)
    assert.equal(stitchLoad.value,style.tightness/100-.5)
    assert(material.roughness>=.41&&material.roughness<=.92)
    // A low-cut style can be followed immediately by a higher cuff.
    // The live chart must still reach the toe without reallocating.
    assert.equal(geometry.attributes.course,chart)
    assert.equal(chart.getY(0),vector.y)
    assert(chart.count*3<=chart.array.length)
    assert.equal(chart.getY(chart.count-1),Math.fround(toeEnd.value))
    n++
   }
  }
  item.dispose();geometry.dispose();material.dispose()
 }
 assert.equal(seen.size,20)
 console.log('OK',n,'in-place material updates,',seen.size,'distinct base dyes')
}
