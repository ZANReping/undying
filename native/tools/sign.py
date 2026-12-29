"""Sign an exported Godot APK using an existing user-owned Android key.

Keep all keys outside the repository. Pass only the filename of the password
file to apksigner. No key material is saved in export presets or release logs.
"""
import argparse,os,subprocess,zipfile
from pathlib import Path
def run(*args):
    subprocess.run([str(a) for a in args], check=True)
def main():
    ap=argparse.ArgumentParser()
    ap.add_argument('unsigned',type=Path)
    ap.add_argument('signed',type=Path)
    ap.add_argument('--tools',type=Path,default=Path(os.environ.get('ANDROID_HOME','.'))/'build-tools/36.0.0')
    ap.add_argument('--keystore',required=True,type=Path)
    ap.add_argument('--password-file',required=True,type=Path)
    ap.add_argument('--alias',default='undying')
    a=ap.parse_args()
    if a.unsigned.resolve()==a.signed.resolve():
        ap.error('input and output must be different files')
    with zipfile.ZipFile(a.unsigned) as z:
        required=['assets/runtime/'+j+'.bin' for j in ['gameplay.js','font.ttf','assets/scan/mesh.bin','assets/scan/motion.bin','assets/scan/color.jpg','assets/scan/normal.jpg','canvas.js','gl.js','core.js','action.pcm']]
        required += ['lib/arm64-v8a/libundying.android.arm64.so','lib/x86_64/libundying.android.x86_64.so','assets/.godot/extension_list.cfg']
        missing=set(required)-set(z.namelist())
        if missing: raise ValueError('Missing resources: '+str(missing))
        if z.testzip() is not None: raise ValueError('Bad APK CRC')
    run(a.tools/'zipalign','-c','-P','16','4',a.unsigned)
    run(a.tools/'apksigner','sign','--ks',a.keystore,'--ks-pass','file:'+str(a.password_file),
        '--ks-key-alias',a.alias,'--v4-signing-enabled','false','--out',a.signed,a.unsigned)
    run(a.tools/'apksigner','verify','--verbose','--print-certs',a.signed)
    run(a.tools/'zipalign','-c','-P','16','4',a.signed)
if __name__=='__main__':
    main()

