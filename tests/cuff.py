"""Render the calf above a rolled welt. Sliver faces may show a dark back
at an oblique viewing angle even when they pass a winding-only check."""
from session import run, shot


def check(page, phone):
    page.set_default_timeout(90000)
    label = 'phone' if phone else 'desktop'
    stats = page.evaluate("""()=>{
        s.motion=true;s.detail=true;s.pixel=false
        useTool(12)
        const {controls,renderer}=avatar
        s.footwear=barePair()
        for(const p of s.footwear)p.sock='long'
        s.footwear[1].peel=.328
        for(let j=0;j<98;j++)simulate()
        controls.state.center.set(320,-459,2)
        Object.assign(controls.state,{distance:230,tilt:.31,turn:-.12,roll:.05})
        controls.place();avatar.render(4000)
        const v=renderer.domElement,w=renderer.getViewport(new THREE.Vector4()).z
        const c=surface2D(w)
        c.drawImage(v,0,v.height-w,w,w,0,0,w,w)
        const data=c.getImageData(0,0,w,w).data
        // Window immediately above the stripes in the gallery close-up.
        // Compare neighbouring pixels to cancel soft illumination changes.
        const unit=w/721,step=4*Math.max(1,Math.round(2*unit))
        let sum=0,samples=0,peak=0,dark=0
        for(let y=Math.ceil(348*unit);y<389*unit;y++){
            for(let x=Math.ceil(400*unit);x<529*unit;x++){
                const i=4*(y*w+x)
                const drop=.5*(data[i-step]+data[i+step])-data[i]
                peak=Math.max(peak,drop)
                if(drop>32)dark++
                sum+=data[i];samples++
            }
        }
        return {w,samples,mean:sum/samples,peak,dark}
    }""")
    shot(page, label+'-cuff-light')
    assert stats['samples'] > 450 and 140 < stats['mean'] < 250, stats
    assert stats['dark'] == 0, stats
    print('OK', label, 'continuous skin above the rolled cuff', stats)


run(check)
