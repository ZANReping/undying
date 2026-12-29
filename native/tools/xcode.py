"""Make the unsigned, device-only Godot iOS project ready to open in Xcode.

The pinned V8 archive is arm64 iOS device code. Link the entry point as a
required symbol: Godot's default -U flag allows a missing optional extension.
"""
import argparse
from pathlib import Path
import plistlib
import re

HERE = Path(__file__).resolve().parents[1]
FLAG = "-Wl,-u,_undying_library_init -framework OpenGLES -framework CoreFoundation -lc++"
TEAM = "$(UNDYING_DEVELOPMENT_TEAM)"
ARCHIVE = "libundying.ios.arm64.a"

def prepare(folder):
    target = folder/'Undying.xcodeproj/project.pbxproj'
    text = target.read_text(encoding='utf-8')
    if not (folder/'Undying/bin'/ARCHIVE).is_file() or ARCHIVE not in text:
        raise ValueError("No iOS extension in Xcode export")
    if TEAM in text:
        text = re.sub(r"(?m)^[ \t]*DevelopmentTeam\s*=\s*"+re.escape(TEAM)+r";\n", "", text)
        text = text.replace(TEAM, '""')
    text = text.replace('-Wl,-U,_undying_library_init', FLAG)
    if text.count(FLAG)!=2:
        raise ValueError('Check the new Godot project template before building')
    if 'SUPPORTED_PLATFORMS' not in text:
        text = text.replace("SDKROOT = iphoneos;", "SDKROOT = iphoneos;\n\t\t\t\tSUPPORTED_PLATFORMS = iphoneos;")
    # Automatic signing builds with the development identity. The organizer
    # applies the distribution identity when exporting a signed archive.
    text = text.replace('CODE_SIGN_IDENTITY = "Apple Distribution";','CODE_SIGN_IDENTITY = "Apple Development";')
    # Keep the same name, version and identifier as Android and macOS.
    target.write_text(text,encoding='utf-8')
    opts = folder/'Undying/export_options.plist'
    if opts.exists():
        doc=plistlib.loads(opts.read_bytes())
        if doc.get('teamID')==TEAM:
            doc.pop('teamID')
            opts.write_bytes(plistlib.dumps(doc,sort_keys=False))
    check(folder)
    print('iOS device project ready:', target.parent)

def check(folder, parse=False):
    proj = folder/'Undying.xcodeproj/project.pbxproj'
    text = proj.read_text(encoding='utf-8')
    assert TEAM not in text and text.count(FLAG)==2
    assert text.count('SUPPORTED_PLATFORMS = iphoneos;')==2
    assert 'register_dynamic_symbol((char *)"undying_library_init"' in (folder/'Undying/dummy.cpp').read_text()
    assert (folder/'Undying.pck').stat().st_size > 15000000
    assert (folder/'Undying/bin'/ARCHIVE).read_bytes()[:8]==b'!<arch>\n'
    info = plistlib.loads((folder/'Undying/Undying-Info.plist').read_bytes())
    assert info.get('LSSupportsOpeningDocumentsInPlace') and info.get('UIFileSharingEnabled')
    for f in folder.rglob('*.plist'):
        assert TEAM not in f.read_text('utf-8',errors='ignore'),str(f)
        plistlib.loads(f.read_bytes())
    for name in ['Undying','MoltenVK']:
        base=folder/(name+'.xcframework')
        libs=plistlib.loads((base/'Info.plist').read_bytes())['AvailableLibraries']
        lib=next(l for l in libs if l['LibraryIdentifier']=='ios-arm64')
        assert 'arm64' in lib['SupportedArchitectures'] and lib['SupportedPlatform']=='ios'
        assert (base/'ios-arm64'/lib['LibraryPath']).is_file()
    if parse:
        from openstep_parser import OpenStepDecoder
        data=OpenStepDecoder.ParseFromString(text)
        objects=data['objects']
        target=objects[objects[data['rootObject']]['targets'][0]]
        assert target['name']=='Undying'
        phases=[objects[ref] for ref in target['buildPhases']]
        def asset_paths(phase):
            return [objects[objects[x]['fileRef']].get('path') for x in next(p for p in phases if p['isa']==phase)['files']]
        for name in ('Undying.xcframework','MoltenVK.xcframework','Undying/bin/'+ARCHIVE):
            assert name in asset_paths('PBXFrameworksBuildPhase'),name
        assert 'Undying.pck' in asset_paths('PBXResourcesBuildPhase')
        assert 'dummy.cpp' in asset_paths('PBXSourcesBuildPhase')
        print('Xcode references and build phases verified')

if __name__=='__main__':
    ap=argparse.ArgumentParser(description=__doc__)
    ap.add_argument('folder',type=Path,nargs='?',default=HERE/'out/ios')
    ap.add_argument('--check',action='store_true',help='Verify only, requires openstep-parser==2.0.3')
    opts=ap.parse_args()
    if opts.check:
        check(opts.folder,True)
    else:
        prepare(opts.folder)
