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

// Each independent plate has its own contiguous triangle and vertex
// ranges. Keep face order and the JS path's double intermediates, with
// a single Float32 rounding on each store. No lane reads past a plate.
static inline v128_t pair64(const float *p){
 return wasm_f64x2_promote_low_f32x4(wasm_v128_load64_zero(p));
}
static inline void pairStore(float *p,v128_t v){
 wasm_v128_store64_lane(p,wasm_f32x4_demote_f64x2_zero(v),0);
}
static inline void accumulate(float *n,v128_t xy,double z){
 pairStore(n,wasm_f64x2_add(pair64(n),xy));
 n[2]=(float)((double)n[2]+z);
}

// Two adjacent coordinates follow the same warp filter. Accumulate in
// double precision in increasing radius order, then round once, just as
// in the scalar cloth solver. Source and destination never overlap.
__attribute__((export_name("hemCourses")))
void hemCourses(const float *p,float *out,const float *kernel,int step,int span,int radius){
 for(int j=1;j<2*span;j++){
  int width=j<span?j:2*span-j;
  if(width>radius)width=radius;
  const float *c=kernel+j*12,*src=p+j*step;
  float *dst=out+j*step;
  int i=0;
  for(;i+1<step;i+=2){
   v128_t sum=wasm_f64x2_mul(pair64(src+i),wasm_f64x2_splat(c[0]));
   for(int a=1;a<=width;a++){
    v128_t v=wasm_f64x2_add(pair64(src+i-a*step),pair64(src+i+a*step));
    sum=wasm_f64x2_add(sum,wasm_f64x2_mul(v,wasm_f64x2_splat(c[a])));
   }
   pairStore(dst+i,sum);
  }
  if(i<step){
   double value=(double)src[i]*c[0];
   for(int a=1;a<=width;a++)value+=c[a]*((double)src[i-a*step]+src[i+a*step]);
   dst[i]=(float)value;
  }
 }
}

__attribute__((export_name("plateNormals")))
void plateNormals(const float *p,float *n,const unsigned short *faces,
                  u32 per,u32 stride,u32 dirty){
 for(u32 i=0;dirty;i++,dirty>>=1,faces+=per){
  if(!(dirty&1))continue;
  u32 start=i*stride;
  __builtin_memset(n+start,0,stride*sizeof(float));
  for(u32 j=0;j<per;j+=3){
   u32 a=3*faces[j],b=3*faces[j+1],c=3*faces[j+2];
   double x=(double)p[c]-p[b],y=(double)p[c+1]-p[b+1],z=(double)p[c+2]-p[b+2];
   double u=(double)p[a]-p[b],v=(double)p[a+1]-p[b+1],w=(double)p[a+2]-p[b+2];
   v128_t xy=wasm_f64x2_make(y*w-z*v,z*u-x*w);
   double nz=x*v-y*u;
   accumulate(n+a,xy,nz);
   accumulate(n+b,xy,nz);
   accumulate(n+c,xy,nz);
  }
  for(u32 k=start;k<start+stride;k+=3){
   double x=n[k],y=n[k+1],z=n[k+2];
   double l=__builtin_sqrt(x*x+y*y+z*z),f=l>0?1/l:1;
   pairStore(n+k,wasm_f64x2_mul(pair64(n+k),wasm_f64x2_splat(f)));
   n[k+2]=(float)(z*f);
  }
 }
}
