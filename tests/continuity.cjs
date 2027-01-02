// Run with node tests/continuity.cjs. The renderer is stubbed so this can
// exercise the actual game rig and index buffer without a GPU or browser.
const assert=require('node:assert/strict')
const fs=require('fs'),THREE=require('../three.min.js')
const ctx=new Proxy({canvas:{width:500,height:500}}, {get:(o,k)=>o[k]||function(){return {data:[],addColorStop(){}}}})
global.Path2D=class{}
const document={getElementById:()=>({getContext:()=>ctx}),createElement:()=>({getContext:()=>ctx})}
const clamp=(n,a=0,b=100)=>Math.min(b,Math.max(a,n))
const regions=process.argv.includes('--web-regions')
const contacts=process.argv.includes('--web-contacts')
const replay=regions||contacts||process.argv.includes('--web-replay')
const phone=replay||process.argv.includes('--mobile-view')
// Picking tests the zipper in CSS pixels before selecting the object.
// Match the canvas to the simulated viewport even in headless cases.
globalThis.target={get clientWidth(){return globalThis.renderArea?.clientWidth||(phone?390:627)}}
if(phone){
 globalThis.devicePixelRatio=replay?4:3
 globalThis.window={devicePixelRatio,matchMedia:()=>({matches:true}),addEventListener(){}}
}
const gripLine={firstElementChild:{style:{}}}
const interactive=process.argv.includes('--apparatus')||process.argv.includes('--jewel-drag')
const sawUI=process.argv.includes('--blood')&&new Set(['toolProgress','bladePin','bladeSetup','bladeCancel','bladeStart','bladeRange'])
const el=id=>sawUI&&sawUI.has(id)?{addEventListener(){},querySelector:()=>({style:{}}),classList:{remove(){}}}:
 id==='gripLine'?gripLine:phone?{classList:{remove(){},toggle(){},contains(){return false}},addEventListener(){}}:interactive?{addEventListener(){}}:{}
const s={outfit:'sailor',marks:[],health:100,mind:100,motion:true}
const cut=p=>s.marks.find(m=>m.id==p)
const hitAt=-5000,heal=false,flashPoint=[0,0]
let markRevision=0
const damage={},dialog={},path=()=>{},oval=()=>{}
THREE.TextureLoader.prototype.load=()=>new THREE.Texture()
THREE.WebGLRenderer=class{constructor(){this.capabilities={};this.shadowMap={};this.domElement={}}getContext(){return {getExtension(){return null}}}setSize(){}setClearColor(){}setScissorTest(){}setScissor(){}setViewport(){}render(scene){scene.updateMatrixWorld()}}
eval('\x22use strict\x22;\n'+['post','kernels','portrait','refinements','physics','feet','articulation','collision','interior-contact','support','figure','segments','body-tissue','neck','fixtures','linen','props','liquid','archive','remnants','clinic','waste','ward','turnover','posture','camera','rigdata','scan','sections','fragments','auricle','salon','coiffe','comb-mesh','lock-physics','features','mouth','optical','eyes','airway','neuro-model','cranial','surface','loddata','distance','anatomy','hair-map','hair','strand-map','tresses','layers','blouses','bottoms','organ-model','viscera','intestinal','chest-wall','cavities','envelope','organs','loose','opening','tissue','precision','wardrobe','shoe-shapes','shoe-contact','hosiery','footwear','loose-wear','inks','tights','facings','fabric','trims','lacquer','craft','machinery','apparatus','locations','interiors','woodland','millinery','coat-room','coat-pattern','coat','atelier','jewelry','dressing','patient','extremities','drape','patterns','cutwork','tailor','knit','instruments','instrument-fx','touchpoints','pins','adhesive','elastic','bonds','runoff','blood','liquid-column','etch','solutions','probes','silicone','eraser','workshop','field-kit','model','actions','handles'].map(f=>fs.readFileSync(require('node:path').join(__dirname,'..',f+'.js'),'utf8')).join('\n')+`
rebuildRig()
const a=createAvatar()

const g=a.patient.mesh.geometry
const {position,rest,normal}=g.attributes,idsByPosition=new Map(),seams=[]
`+(process.argv.includes('--web-projection')?fs.readFileSync(require('node:path').join(__dirname,'../projection-worker.js'),'utf8')+'\n'+fs.readFileSync(require('node:path').join(__dirname,'web-projection.js'),'utf8'):
 replay?fs.readFileSync(require('node:path').join(__dirname,'../benchmark.js'),'utf8')+'\n'+fs.readFileSync(require('node:path').join(__dirname,regions?'web-regions.js':contacts?'web-contacts.js':'web-replay.js'),'utf8'):
 process.argv.includes('--mesh-safety')?fs.readFileSync(require('node:path').join(__dirname,'mesh-safety.js'),'utf8'):
 process.argv.includes('--frame-clock')?fs.readFileSync(require('node:path').join(__dirname,'frame-clock.js'),'utf8'):
 process.argv.includes('--frame-cost')?fs.readFileSync(require('node:path').join(__dirname,'frame-cost.js'),'utf8'):
 process.argv.includes('--jewelry')?fs.readFileSync(require('node:path').join(__dirname,'jewelry.js'),'utf8'):
 process.argv.includes('--jewel-drag')?fs.readFileSync(require('node:path').join(__dirname,'jewel-drag.js'),'utf8'):
 process.argv.includes('--manicure')?fs.readFileSync(require('node:path').join(__dirname,'manicure.js'),'utf8'):
 process.argv.includes('--coat-standby')?fs.readFileSync(require('node:path').join(__dirname,'coat-standby.js'),'utf8'):
 process.argv.includes('--coat-folds')?fs.readFileSync(require('node:path').join(__dirname,'coat-folds.js'),'utf8'):
 process.argv.includes('--coat-contact')?fs.readFileSync(require('node:path').join(__dirname,'coat-contact.js'),'utf8'):
 process.argv.includes('--blood')?fs.readFileSync(require('node:path').join(__dirname,'blood.js'),'utf8'):
 process.argv.includes('--live-canal')?fs.readFileSync(require('node:path').join(__dirname,'live-canal.js'),'utf8'):
 process.argv.includes('--silicone-live')?fs.readFileSync(require('node:path').join(__dirname,'silicone-live.js'),'utf8'):
 process.argv.includes('--silicone-clearance')?fs.readFileSync(require('node:path').join(__dirname,'silicone-clearance.js'),'utf8'):
 process.argv.includes('--canal')?fs.readFileSync(require('node:path').join(__dirname,'canal.js'),'utf8'):
 process.argv.includes('--silicone')?fs.readFileSync(require('node:path').join(__dirname,'silicone.js'),'utf8'):
 process.argv.includes('--bare-tissue')?fs.readFileSync(require('node:path').join(__dirname,'bare-tissue.js'),'utf8'):
 process.argv.includes('--pelvic-tissue')?fs.readFileSync(require('node:path').join(__dirname,'pelvic-tissue.js'),'utf8'):
 process.argv.includes('--mobile-view')?fs.readFileSync(require('node:path').join(__dirname,'mobile-view.js'),'utf8'):
 process.argv.includes('--cuffs')?fs.readFileSync(require('node:path').join(__dirname,'cuffs.js'),'utf8'):
 process.argv.includes('--coats')?fs.readFileSync(require('node:path').join(__dirname,'coats.js'),'utf8'):
 process.argv.includes('--millinery')?fs.readFileSync(require('node:path').join(__dirname,'millinery.js'),'utf8'):
 process.argv.includes('--locations')?fs.readFileSync(require('node:path').join(__dirname,'locations.js'),'utf8'):
 process.argv.includes('--leg-reflex')?fs.readFileSync(require('node:path').join(__dirname,'leg-reflex.js'),'utf8'):
 process.argv.includes('--bin-inventory')?fs.readFileSync(require('node:path').join(__dirname,'bin-inventory.js'),'utf8'):
 process.argv.includes('--lid-tape')?fs.readFileSync(require('node:path').join(__dirname,'lid-tape.js'),'utf8'):
 process.argv.includes('--slack-face')?['../training.js','slack-face.js'].map(file=>fs.readFileSync(require('node:path').join(__dirname,file),'utf8')).join('\n'):
 process.argv.includes('--neck-drive')?fs.readFileSync(require('node:path').join(__dirname,'neck-drive.js'),'utf8'):
 process.argv.includes('--skin-islands')?fs.readFileSync(require('node:path').join(__dirname,'skin-islands.js'),'utf8'):
 process.argv.includes('--entrances')?fs.readFileSync(require('node:path').join(__dirname,'entrances.js'),'utf8'):
 process.argv.includes('--inner-walls')?fs.readFileSync(require('node:path').join(__dirname,'inner-walls.js'),'utf8'):
 process.argv.includes('--pelvic-wall')?fs.readFileSync(require('node:path').join(__dirname,'pelvic-wall.js'),'utf8'):
 process.argv.includes('--seat-contact')?fs.readFileSync(require('node:path').join(__dirname,'seat-contact.js'),'utf8'):
 process.argv.includes('--release')?fs.readFileSync(require('node:path').join(__dirname,'release.js'),'utf8'):
 process.argv.includes('--cross-legs')?fs.readFileSync(require('node:path').join(__dirname,'cross-legs.js'),'utf8'):
 process.argv.includes('--apparatus')?['../training.js','../apparatus-ui.js','apparatus.js'].map(file=>fs.readFileSync(require('node:path').join(__dirname,file),'utf8')).join('\n'):
 process.argv.includes('--axilla')?fs.readFileSync(require('node:path').join(__dirname,'axilla.js'),'utf8'):
 process.argv.includes('--armhole-fit')?fs.readFileSync(require('node:path').join(__dirname,'armhole-fit.js'),'utf8'):
 process.argv.includes('--pin-worn')?fs.readFileSync(require('node:path').join(__dirname,'pin-worn.js'),'utf8'):
 process.argv.includes('--pin-locks')?fs.readFileSync(require('node:path').join(__dirname,'pin-locks.js'),'utf8'):
 process.argv.includes('--pin-body')?fs.readFileSync(require('node:path').join(__dirname,'pin-body.js'),'utf8'):
 process.argv.includes('--pin-sock')?fs.readFileSync(require('node:path').join(__dirname,'pin-sock.js'),'utf8'):
 process.argv.includes('--pin-part')?fs.readFileSync(require('node:path').join(__dirname,'pin-part.js'),'utf8'):
 process.argv.includes('--pin-outfits')?fs.readFileSync(require('node:path').join(__dirname,'pin-outfits.js'),'utf8'):
 process.argv.includes('--pin-objects')?fs.readFileSync(require('node:path').join(__dirname,'pin-objects.js'),'utf8'):
 process.argv.includes('--seam-profile')?fs.readFileSync(require('node:path').join(__dirname,'seam-profile.js'),'utf8'):
 process.argv.includes('--inseam-contact')?fs.readFileSync(require('node:path').join(__dirname,'inseam-contact.js'),'utf8'):
 process.argv.includes('--thigh-contact')?fs.readFileSync(require('node:path').join(__dirname,'thigh-contact.js'),'utf8'):
 process.argv.includes('--overhead')?fs.readFileSync(require('node:path').join(__dirname,'overhead.js'),'utf8'):
 process.argv.includes('--shoulder-load')?fs.readFileSync(require('node:path').join(__dirname,'shoulder-load.js'),'utf8'):
 process.argv.includes('--hair-slide')?fs.readFileSync(require('node:path').join(__dirname,'hair-slide.js'),'utf8'):
 process.argv.includes('--equipment')?fs.readFileSync(require('node:path').join(__dirname,'equipment.js'),'utf8'):
 process.argv.includes('--hip-transport')?fs.readFileSync(require('node:path').join(__dirname,'hip-transport.js'),'utf8'):
 process.argv.includes('--hip-reach')?fs.readFileSync(require('node:path').join(__dirname,'hip-reach.js'),'utf8'):
 process.argv.includes('--hip-bearing')?fs.readFileSync(require('node:path').join(__dirname,'hip-bearing.js'),'utf8'):
 process.argv.includes('--back-surface')?fs.readFileSync(require('node:path').join(__dirname,'back-surface.js'),'utf8'):
 process.argv.includes('--wardrobe')?fs.readFileSync(require('node:path').join(__dirname,'wardrobe.js'),'utf8'):
 process.argv.includes('--tights')?fs.readFileSync(require('node:path').join(__dirname,'tights.js'),'utf8'):
 process.argv.includes('--shoe-contact')?fs.readFileSync(require('node:path').join(__dirname,'shoe-contact.js'),'utf8'):
 process.argv.includes('--shoe-cuts')?fs.readFileSync(require('node:path').join(__dirname,'shoe-cuts.js'),'utf8'):
 process.argv.includes('--designs')?fs.readFileSync(require('node:path').join(__dirname,'designs.js'),'utf8'):
 process.argv.includes('--fabric')?fs.readFileSync(require('node:path').join(__dirname,'fabric.js'),'utf8'):
 process.argv.includes('--facings')?fs.readFileSync(require('node:path').join(__dirname,'facings.js'),'utf8'):
 process.argv.includes('--loose-grip')?fs.readFileSync(require('node:path').join(__dirname,'loose-grip.js'),'utf8'):
 process.argv.includes('--sock-sections')?fs.readFileSync(require('node:path').join(__dirname,'sock-sections.js'),'utf8'):
 process.argv.includes('--sock-hit')?fs.readFileSync(require('node:path').join(__dirname,'sock-hit.js'),'utf8'):
 process.argv.includes('--toe-load')?fs.readFileSync(require('node:path').join(__dirname,'toe-load.js'),'utf8'):
 process.argv.includes('--articulation')?fs.readFileSync(require('node:path').join(__dirname,'articulation.js'),'utf8'):
 process.argv.includes('--hinge')?fs.readFileSync(require('node:path').join(__dirname,'hinge.js'),'utf8'):
 process.argv.includes('--digit-clearance')?fs.readFileSync(require('node:path').join(__dirname,'digit-clearance.js'),'utf8'):
 process.argv.includes('--finger-gravity')?fs.readFileSync(require('node:path').join(__dirname,'finger-gravity.js'),'utf8'):
 process.argv.includes('--cuff-limit')?fs.readFileSync(require('node:path').join(__dirname,'cuff-limit.js'),'utf8'):
 process.argv.includes('--foot-grip')?fs.readFileSync(require('node:path').join(__dirname,'foot-grip.js'),'utf8'):
 process.argv.includes('--wear-recycler')?fs.readFileSync(require('node:path').join(__dirname,'wear-recycler.js'),'utf8'):
 process.argv.includes('--palm-contact')?fs.readFileSync(require('node:path').join(__dirname,'palm-contact.js'),'utf8'):
 process.argv.includes('--ball-contact')?fs.readFileSync(require('node:path').join(__dirname,'ball-contact.js'),'utf8'):
 process.argv.includes('--trims')?fs.readFileSync(require('node:path').join(__dirname,'trims.js'),'utf8'):
 process.argv.includes('--seams')?fs.readFileSync(require('node:path').join(__dirname,'seams.js'),'utf8'):
 process.argv.includes('--solution')?fs.readFileSync(require('node:path').join(__dirname,'solution.js'),'utf8'):
 process.argv.includes('--runoff')?fs.readFileSync(require('node:path').join(__dirname,'runoff.js'),'utf8'):
 process.argv.includes('--loose-wear')?fs.readFileSync(require('node:path').join(__dirname,'loose-wear.js'),'utf8'):
 process.argv.includes('--footwear')?fs.readFileSync(require('node:path').join(__dirname,'footwear.js'),'utf8'):
 process.argv.includes('--space')?fs.readFileSync(require('node:path').join(__dirname,'space.js'),'utf8'):
 process.argv.includes('--floor')?fs.readFileSync(require('node:path').join(__dirname,'floor.js'),'utf8'):
 process.argv.includes('--fragments')?fs.readFileSync(require('node:path').join(__dirname,'fragments.js'),'utf8'):
 process.argv.includes('--vault')?fs.readFileSync(require('node:path').join(__dirname,'vault.js'),'utf8'):
 process.argv.includes('--rolling')?fs.readFileSync(require('node:path').join(__dirname,'rolling.js'),'utf8'):
 process.argv.includes('--band-fit')?fs.readFileSync(require('node:path').join(__dirname,'band-fit.js'),'utf8'):
 process.argv.includes('--elastic')?fs.readFileSync(require('node:path').join(__dirname,'elastic.js'),'utf8'):
 process.argv.includes('--waste')?fs.readFileSync(require('node:path').join(__dirname,'waste.js'),'utf8'):
 process.argv.includes('--joint-fit')?fs.readFileSync(require('node:path').join(__dirname,'joint-fit.js'),'utf8'):
 process.argv.includes('--knees')?fs.readFileSync(require('node:path').join(__dirname,'knees.js'),'utf8'):
 process.argv.includes('--knee-motion')?fs.readFileSync(require('node:path').join(__dirname,'knee-motion.js'),'utf8'):
 process.argv.includes('--instep')?fs.readFileSync(require('node:path').join(__dirname,'instep.js'),'utf8'):
 process.argv.includes('--passive-load')?fs.readFileSync(require('node:path').join(__dirname,'passive-load.js'),'utf8'):
 process.argv.includes('--postures')?fs.readFileSync(require('node:path').join(__dirname,'postures.js'),'utf8'):
 process.argv.includes('--organ-cost')?fs.readFileSync(require('node:path').join(__dirname,'organ-cost.js'),'utf8'):
 process.argv.includes('--chain-rest')?fs.readFileSync(require('node:path').join(__dirname,'chain-rest.js'),'utf8'):
 process.argv.includes('--quiet-load')?fs.readFileSync(require('node:path').join(__dirname,'quiet-load.js'),'utf8'):
 process.argv.includes('--prop-wake')?fs.readFileSync(require('node:path').join(__dirname,'prop-wake.js'),'utf8'):
 process.argv.includes('--prop-cost')?fs.readFileSync(require('node:path').join(__dirname,'prop-cost.js'),'utf8'):
 process.argv.includes('--ground-rest')?fs.readFileSync(require('node:path').join(__dirname,'ground-rest.js'),'utf8'):
 process.argv.includes('--landed-cost')?fs.readFileSync(require('node:path').join(__dirname,'landed-cost.js'),'utf8'):
 process.argv.includes('--moved-cost')?fs.readFileSync(require('node:path').join(__dirname,'moved-cost.js'),'utf8'):
 process.argv.includes('--shoulder-bridge')?fs.readFileSync(require('node:path').join(__dirname,'shoulder-bridge.js'),'utf8'):
 process.argv.includes('--multi-cost')?fs.readFileSync(require('node:path').join(__dirname,'multi-cost.js'),'utf8'):
 process.argv.includes('--support-field')?fs.readFileSync(require('node:path').join(__dirname,'support-field.js'),'utf8'):
 process.argv.includes('--spine-joints')?fs.readFileSync(require('node:path').join(__dirname,'spine-joints.js'),'utf8'):
 process.argv.includes('--spine-input')?fs.readFileSync(require('node:path').join(__dirname,'spine-input.js'),'utf8'):
 process.argv.includes('--chest-fit')?fs.readFileSync(require('node:path').join(__dirname,'chest-fit.js'),'utf8'):
 process.argv.includes('--flex-load')?fs.readFileSync(require('node:path').join(__dirname,'flex-load.js'),'utf8'):
 process.argv.includes('--saw-cache')?fs.readFileSync(require('node:path').join(__dirname,'saw-cache.js'),'utf8'):
 process.argv.includes('--saw-cost')?fs.readFileSync(require('node:path').join(__dirname,'saw-cost.js'),'utf8'):
 process.argv.includes('--lift-cost')?fs.readFileSync(require('node:path').join(__dirname,'lift-cost.js'),'utf8'):
 process.argv.includes('--waste-props')?fs.readFileSync(require('node:path').join(__dirname,'waste-props.js'),'utf8'):
 process.argv.includes('--brows')?fs.readFileSync(require('node:path').join(__dirname,'brows.js'),'utf8'):
 process.argv.includes('--lock-layout')?fs.readFileSync(require('node:path').join(__dirname,'lock-layout.js'),'utf8'):
 process.argv.includes('--lock-gravity')?fs.readFileSync(require('node:path').join(__dirname,'lock-gravity.js'),'utf8'):
 process.argv.includes('--salon')?fs.readFileSync(require('node:path').join(__dirname,'salon.js'),'utf8'):
 process.argv.includes('--tresses')?fs.readFileSync(require('node:path').join(__dirname,'tresses.js'),'utf8'):
 process.argv.includes('--shoe-styles')?fs.readFileSync(require('node:path').join(__dirname,'shoe-styles.js'),'utf8'):
 process.argv.includes('--wear-fit')?fs.readFileSync(require('node:path').join(__dirname,'wear-fit.js'),'utf8'):
 process.argv.includes('--yarn')?fs.readFileSync(require('node:path').join(__dirname,'yarn.js'),'utf8'):
 process.argv.includes('--axial')?fs.readFileSync(require('node:path').join(__dirname,'axial.js'),'utf8'):
 process.argv.includes('--freed-digits')?fs.readFileSync(require('node:path').join(__dirname,'freed-digits.js'),'utf8'):
 process.argv.includes('--stream-flow')?fs.readFileSync(require('node:path').join(__dirname,'stream-flow.js'),'utf8'):
 process.argv.includes('--move-recycler')?fs.readFileSync(require('node:path').join(__dirname,'move-recycler.js'),'utf8'):
 process.argv.includes('--shoe-motion')?fs.readFileSync(require('node:path').join(__dirname,'shoe-motion.js'),'utf8'):
 process.argv.includes('--overhang')?fs.readFileSync(require('node:path').join(__dirname,'overhang.js'),'utf8'):
 process.argv.includes('--altitude')?fs.readFileSync(require('node:path').join(__dirname,'altitude.js'),'utf8'):
 process.argv.includes('--digest')?fs.readFileSync(require('node:path').join(__dirname,'digest.js'),'utf8'):
 process.argv.includes('--gaze')?fs.readFileSync(require('node:path').join(__dirname,'gaze.js'),'utf8'):
 process.argv.includes('--neck-rest')?fs.readFileSync(require('node:path').join(__dirname,'neck-rest.js'),'utf8'):
 process.argv.includes('--flip')?fs.readFileSync(require('node:path').join(__dirname,'flip.js'),'utf8'):
 process.argv.includes('--rails')?fs.readFileSync(require('node:path').join(__dirname,'rails.js'),'utf8'):
 process.argv.includes('--tape')?fs.readFileSync(require('node:path').join(__dirname,'tape.js'),'utf8'):
 process.argv.includes('--wrist')?fs.readFileSync(require('node:path').join(__dirname,'wrist.js'),'utf8'):
 process.argv.includes('--ledge')?fs.readFileSync(require('node:path').join(__dirname,'ledge.js'),'utf8'):
 process.argv.includes('--retained-wounds')?fs.readFileSync(require('node:path').join(__dirname,'retained-wounds.js'),'utf8'):
 process.argv.includes('--facepull')?fs.readFileSync(require('node:path').join(__dirname,'facepull.js'),'utf8'):
 process.argv.includes('--yarn-motion')?fs.readFileSync(require('node:path').join(__dirname,'yarn-motion.js'),'utf8'):
 process.argv.includes('--sock-drape')?fs.readFileSync(require('node:path').join(__dirname,'sock-drape.js'),'utf8'):
 process.argv.includes('--archived-body')?fs.readFileSync(require('node:path').join(__dirname,'archived-body.js'),'utf8'):
 process.argv.includes('--prone')?fs.readFileSync(require('node:path').join(__dirname,'prone.js'),'utf8'):
 process.argv.includes('--rope')?fs.readFileSync(require('node:path').join(__dirname,'rope.js'),'utf8'):
 process.argv.includes('--blouses')?fs.readFileSync(require('node:path').join(__dirname,'blouses.js'),'utf8'):
 process.argv.includes('--bottoms')?fs.readFileSync(require('node:path').join(__dirname,'bottoms.js'),'utf8'):
 process.argv.includes('--retained-joints')?fs.readFileSync(require('node:path').join(__dirname,'retained-joints.js'),'utf8'):
 process.argv.includes('--waist-perf')?fs.readFileSync(require('node:path').join(__dirname,'waist-perf.js'),'utf8'):
 process.argv.includes('--waist-support')?fs.readFileSync(require('node:path').join(__dirname,'waist-support.js'),'utf8'):
 process.argv.includes('--head-shell')?fs.readFileSync(require('node:path').join(__dirname,'head-shell.js'),'utf8'):
 process.argv.includes('--sock-spread')?fs.readFileSync(require('node:path').join(__dirname,'sock-spread.js'),'utf8'):
 process.argv.includes('--saddle')?fs.readFileSync(require('node:path').join(__dirname,'saddle.js'),'utf8'):
 process.argv.includes('--body-support')?fs.readFileSync(require('node:path').join(__dirname,'body-support.js'),'utf8'):
 process.argv.includes('--roll-fit')?fs.readFileSync(require('node:path').join(__dirname,'roll-fit.js'),'utf8'):
 process.argv.includes('--containment')?fs.readFileSync(require('node:path').join(__dirname,'containment.js'),'utf8'):
 process.argv.includes('--inversion')?fs.readFileSync(require('node:path').join(__dirname,'inversion.js'),'utf8'):
 process.argv.includes('--turn')?fs.readFileSync(require('node:path').join(__dirname,'body-motion.js'),'utf8'):
 process.argv.includes('--carrier')?fs.readFileSync(require('node:path').join(__dirname,'carrier.js'),'utf8'):
 process.argv.includes('--cavities')?fs.readFileSync(require('node:path').join(__dirname,'cavities.js'),'utf8'):
 process.argv.includes('--wall')?fs.readFileSync(require('node:path').join(__dirname,'wall_apertures.js'),'utf8'):
 process.argv.includes('--facial')?fs.readFileSync(require('node:path').join(__dirname,'facial.js'),'utf8'):
 process.argv.includes('--sections')?fs.readFileSync(require('node:path').join(__dirname,'sections.js'),'utf8'):
 process.argv.includes('--torso')?fs.readFileSync(require('node:path').join(__dirname,'torso.js'),'utf8'):
 process.argv.includes('--discard')?fs.readFileSync(require('node:path').join(__dirname,'discard.js'),'utf8'):
 process.argv.includes('--adhesive')?fs.readFileSync(require('node:path').join(__dirname,'adhesive.js'),'utf8'):
 process.argv.includes('--retained')?fs.readFileSync(require('node:path').join(__dirname,'retained.js'),'utf8'):
 process.argv.includes('--recovery')?fs.readFileSync(require('node:path').join(__dirname,'recovery.js'),'utf8'):
 process.argv.includes('--viscera')?fs.readFileSync(require('node:path').join(__dirname,'viscera.js'),'utf8'):
 process.argv.includes('--heat')?fs.readFileSync(require('node:path').join(__dirname,'heat.js'),'utf8'):
 process.argv.includes('--fibres')?fs.readFileSync(require('node:path').join(__dirname,'fibres.js'),'utf8'):
 process.argv.includes('--passages')?fs.readFileSync(require('node:path').join(__dirname,'passages.js'),'utf8'):
 process.argv.includes('--props')?fs.readFileSync(require('node:path').join(__dirname,'props.js'),'utf8'):
 process.argv.includes('--precision')?fs.readFileSync(require('node:path').join(__dirname,'precision.js'),'utf8'):
 process.argv.includes('--contacts')?fs.readFileSync(require('node:path').join(__dirname,'contacts.js'),'utf8'):`
for(let i=0;i<a.patient.vertexCount;i++){
 const p=(a.patient.locks.field[i]>0?'hair:':'skin:')+Array.from(rest.array.subarray(3*i,3*i+3)).join('/')
 if(idsByPosition.has(p))seams.push([idsByPosition.get(p),i])
 else idsByPosition.set(p,i)
}
function check(){
 for(let j=0;j<40;j++)simulate()
 a.render(2000)
 assert(position.array.every(Number.isFinite))
 assert(normal.array.every(Number.isFinite))
 for(const [u,v] of seams){
  for(let j=0;j<3;j++)assert(Math.abs(position.array[u*3+j]-position.array[v*3+j])<.0001,'Open UV seam at '+u+'/'+v)
 }
}
check()
// UV splits do not represent physical boundaries. Count edges after
// welding only vertices with identical original positions.
const idx=g.index.array,edges=new Map()
const welded=Array.from({length:a.patient.vertexCount},(_,i)=>i)
for(const [a,b] of seams)welded[b]=a
for(let j=0;j<g.drawRange.count;j++){
 const u=welded[idx[j]],v=welded[idx[j%3===2?j-2:j+1]]
 const k=Math.min(u,v)*rest.count+Math.max(u,v)
 edges.set(k,(edges.get(k)||0)+1)
}
const open=[...edges].filter(([k,n])=>n===1)
assert(open.length>0&&open.every(([k])=>a.patient.locks.field[Math.floor(k/rest.count)]>0&&a.patient.locks.field[k%rest.count]>0),'Only hair tips may have a free edge')
for(const id of [1,2,5,6]){
 const c=rig[id].main,e=c.edges[2]
 grab={c,n:e.a,edge:e,k:0,x:e.a.bx+side(id)*62,y:e.a.by-72,startX:e.a.bx,startY:e.a.by,raise:49,roll:.6}
 check()
 assert.equal(e.digits.length,5)
 assert(e.digits.every(chain=>chain.every(joint=>Number.isFinite(joint.bend))))
 grab=null
 check()
}
for(s.outfit of ['gym','classic','underwear','sailor'])check()
console.log('OK ',seams.length,'UV seam pairs, four lifts and four outfits')
`+fs.readFileSync(require('node:path').join(__dirname,'feet.js'),'utf8')+
 (process.argv.includes('--feet')?'':fs.readFileSync(require('node:path').join(__dirname,
  process.argv.includes('--fitmotion')?'fit-motion.js':
  process.argv.includes('--junctions')?'junctions.js':process.argv.includes('--garments')?'garments.js':process.argv.includes('--dynamics')?'dynamics.js':process.argv.includes('--expressions')?'expressions.js':process.argv.includes('--surfaces')?'surfaces.js':process.argv.includes('--simulation')?'simulation.js':process.argv.includes('--interactions')?'interactions.js':'regression.js'),'utf8'))))
