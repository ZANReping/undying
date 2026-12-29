"""Generate the core GL 3 / GLES 3 entry points. Only needed to edit the native API."""
import re,sys,xml.etree.ElementTree as ET,json
from pathlib import Path
dst=Path(__file__).parent
reg=ET.parse(sys.argv[1])
license='// GL declarations from gl.xml, Copyright 2013-2026 The Khronos Group Inc. Apache-2.0\n'
cmd={c.findtext('proto/name')[2:]: c for c in reg.findall('./commands/command')}
ids={e.get('name') for f in reg.findall('./feature[@api="gles2"]') if float(f.get('number'))<=3.0 for e in f.iter('enum')}
enum={e.get('name')[3:]:int(e.get('value'),0) for e in reg.findall('./enums/enum') if e.get('name') in ids and e.get('name')!='GL_TIMEOUT_IGNORED' and e.get('api','gles2')=='gles2'}
enum.update(UNPACK_FLIP_Y_WEBGL=37440,UNPACK_PREMULTIPLY_ALPHA_WEBGL=37441,UNPACK_COLORSPACE_CONVERSION_WEBGL=37443,CONTEXT_LOST_WEBGL=37442,BROWSER_DEFAULT_WEBGL=37444,MAX_TEXTURE_MAX_ANISOTROPY_EXT=34047,TEXTURE_MAX_ANISOTROPY_EXT=34046)
simple="""ActiveTexture AttachShader BindBuffer BindBufferBase BindRenderbuffer BindTexture BindVertexArray BlendColor BlendEquation BlendEquationSeparate BlendFunc BlendFuncSeparate BlitFramebuffer CheckFramebufferStatus Clear ClearColor ClearDepthf ClearStencil ColorMask CompileShader CopyTexSubImage2D CullFace CreateShader CreateProgram DeleteProgram DeleteShader DepthFunc DepthMask DetachShader Disable DisableVertexAttribArray DrawArrays DrawArraysInstanced Enable EnableVertexAttribArray Finish Flush FramebufferRenderbuffer FramebufferTexture2D FramebufferTextureLayer FrontFace GenerateMipmap GetError LineWidth LinkProgram PolygonOffset RenderbufferStorage RenderbufferStorageMultisample Scissor StencilFunc StencilFuncSeparate StencilMask StencilMaskSeparate StencilOp StencilOpSeparate TexParameterf TexParameteri TexStorage2D TexStorage3D UniformBlockBinding UseProgram ValidateProgram VertexAttribDivisor Viewport ReadBuffer""".split()
for n in range(1,5):
 simple+=[f'Uniform{n}{suffix}' for suffix in ['f','i','ui']]+[f'VertexAttrib{n}f']
extra="""BindFramebuffer BindAttribLocation GetIntegerv GetFloatv GetString GetStringi GetActiveAttrib GetActiveUniform GetAttribLocation GetUniformLocation GetProgramiv GetShaderiv ShaderSource GetProgramInfoLog GetShaderInfoLog GetUniformBlockIndex ReadPixels BufferData BufferSubData TexImage2D TexSubImage2D TexImage3D TexSubImage3D PixelStorei DrawElements DrawElementsInstanced DrawBuffers VertexAttribPointer VertexAttribIPointer ClearBufferiv ClearBufferuiv InvalidateFramebuffer GetShaderSource""".split()
for o in ['Buffer','Framebuffer','Renderbuffer','Texture','VertexArray']:
 extra+=['Gen'+o+'s','Delete'+o+'s']
for n in range(1,5):
 extra+=[f'Uniform{n}{suffix}v' for suffix in ['f','i','ui']]
 if n>1:extra+=[f'UniformMatrix{n}fv']
extra+=["FenceSync","WaitSync","DeleteSync"]
api=simple+extra
def typename(t):
 return ''.join(t.itertext()).replace(t.findtext("name"),'!').split('!')[0].strip() if not t.findtext('ptype') else re.sub(r'\s*'+re.escape(t.findtext('name'))+'$','',''.join(t.itertext())).strip()
def meth(n):
 return 'clearDepth' if n=='ClearDepthf' else n[0].lower()+n[1:]
code=license+"""#pragma once
#include <cstdint>
#include <cstddef>
namespace undy {
using GLenum=unsigned int; using GLbitfield=unsigned int; using GLuint=unsigned int; using GLint=int;
using GLsizei=int; using GLchar=char; using GLfloat=float; using GLboolean=unsigned char;
using GLubyte=unsigned char; using GLsizeiptr=intptr_t; using GLintptr=intptr_t;
using GLsync=struct __GLsync*; using GLuint64=uint64_t;
"""
for name in sorted(enum):
 if name in ('TRUE','FALSE','NONE','NO_ERROR','WAIT_FAILED','VERSION','RGB','DELETE_STATUS'):continue
 code+=f'inline constexpr GLenum GL_{name}={hex(enum[name])};\n'
code+='struct GLFunctions {\n'
mapping=[]
for name in sorted(api):
 c=cmd[name];r=typename(c.find('proto'))
 args=[typename(par) for par in c.findall('param')]
 code+=f' {r} (*{name})({",".join(args)})=nullptr;\n'
 mapping.append(f'  {name} = reinterpret_cast<decltype({name})>(load("gl{name}"));')
code+=' template<class Fn> bool resolve(Fn load){\n'+'\n'.join(mapping)+'\n  return GetString && CreateShader && GenVertexArrays && DrawArraysInstanced && BlitFramebuffer;\n }\n};\n}\n'
(dst/'gl_functions.hpp').write_text(code)
calls=license;js=license+'const GLConstants='+json.dumps(dict(sorted(enum.items())),separators=(',',':'))+';\nconst GLSimple=['
for k,name in enumerate(simple):
 c=cmd[name];r=typename(c.find('proto'))
 args=[typename(par) for par in c.findall('param')]
 expr='g.'+name+'('+','.join([('float(arg(a,%d))'%j if t=='GLfloat' else 'iv(a,%d)'%j) for j,t in enumerate(args)])+')'
 if r!='void':expr='a.GetReturnValue().Set('+expr+')'
 calls+=f'case {k}: {expr}; break;\n'
 js+=json.dumps(meth(name))+','
(dst/'gl_simple.inc').write_text(calls)
(dst/'gl_constants.js').write_text(js+'];\n')

