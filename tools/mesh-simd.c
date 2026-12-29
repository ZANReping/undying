// Optional SIMD pass over the live mesh. The module imports the same
// linear memory and never allocates, grows it or writes a stack frame.
#include <wasm_simd128.h>
typedef unsigned int u32;

static inline void store3(float *dest,v128_t x){
 wasm_v128_store64_lane(dest,x,0);
 wasm_v128_store32_lane(dest+2,x,2);
}

__attribute__((export_name("surfaceBounds")))
void surfaceBounds(const float *pos,const u32 *vertices,const u32 *runs,
                   float *boxes,int count,u32 dirty){
 for(int i=0;i<count;i++,runs+=3,boxes+=6){
  if(!(runs[2]&dirty))continue;
  v128_t low=wasm_f32x4_splat(__builtin_inff()),high=wasm_f32x4_splat(-__builtin_inff());
  for(u32 j=runs[0];j<runs[1];j++){
   // The position buffer is followed by the equally sized normal
   // buffer. Lane 3 is padding and never escapes the reduction.
   v128_t p=wasm_v128_load(pos+vertices[j]);
   low=wasm_f32x4_pmin(low,p);
   high=wasm_f32x4_pmax(high,p);
  }
  store3(boxes,low);store3(boxes+3,high);
 }
}
