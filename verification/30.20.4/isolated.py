from pathlib import Path
import os,runpy,subprocess
root=Path(os.environ['B'])
cmp=runpy.run_path('native/core/tests/compare.py')
for mode,binary in [('native','old'),('wasm','latest'),('native','latest'),('native','latest'),('wasm','latest'),('native','old')]:
 code=cmp['script'](mode,'frame-cost',dict(CASE='wrist',LOOK='tee.denim.none.none',FRAMES=120,CHECK_KERNELS='1'))
 path=root/'isolated.js'
 path.write_text(code)
 ret=subprocess.run([os.environ['NODE'],'-e','process.exitCode = require(process.argv[1]).run(process.argv[2]) ? 0 : 1', root/(binary+'.node'),path],text=True,capture_output=True)
 if ret.returncode:raise ValueError(ret.stderr[-300:])
 print(mode,binary,ret.stdout.strip().splitlines()[-1],flush=True)
