"""Exercise release.py's editor environment without starting Godot."""
from pathlib import Path
import os, subprocess, sys, tempfile, runpy
from unittest.mock import patch
def main(repo):
    mod=runpy.run_path(str(Path(repo)/'native/tools/release.py'))
    before=dict(os.environ)
    caches=[]
    def fake(args,cwd,env,check):
        assert cwd==mod["N"] and check
        assert args[1:4]==['--headless','--path',str(cwd)]
        assert env['ADB_SERVER_SOCKET']=='tcp:127.0.0.1:'+env['ANDROID_ADB_SERVER_PORT']
        cache=Path(env['XDG_CACHE_HOME'])
        assert cache.exists() and cache.is_absolute()
        assert not list(cache.iterdir())
        assert all(env[k]==v for k,v in before.items() if k not in ('XDG_CACHE_HOME','ADB_SERVER_SOCKET','ANDROID_ADB_SERVER_PORT'))
        assert str(cache)!=before.get('XDG_CACHE_HOME')
        assert not any(c.exists() for c in caches)
        caches.append(cache)
        (cache/'cache.res').write_bytes(b'temporary')
        if args[-1]=='--test-failure':
            raise subprocess.CalledProcessError(42,args)
    with patch.object(subprocess,'run',side_effect=fake):
        mod['editor']('godot','--import')
        mod['editor']('godot','--export-release','Linux',Path('demo'))
        try:
            mod['editor']('godot','--test-failure')
        except subprocess.CalledProcessError as e:
            assert e.returncode==42
        else:
            raise AssertionError('Build failure was ignored')
    assert len(set(caches))==3 and all(not c.exists() for c in caches)
    assert os.environ==before
    print('PASS fresh cache, SDK paths preserved, error propagation and cleanup')
if __name__=='__main__':
    main(sys.argv[1])
