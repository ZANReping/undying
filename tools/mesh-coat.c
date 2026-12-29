// Independent staging memory shared by the worn layer and loose coats.
// No imports. No resident allocation until an outer layer is requested.
typedef unsigned int u32;
typedef unsigned char u8;
#define EXPORTED(f) __attribute__((export_name(#f)))
static inline double lo(double a,double b){return a<b?a:b;}
static inline double hi(double a,double b){return a>b?a:b;}
static inline double root(double x){return __builtin_sqrt(x);}

// The outer layer uses a bicubic stencil over a deformable cage. Apply
// local fold relaxation before interpolation, then derive normals from
// the same positions that are sent to the picker and shadow renderer.
EXPORTED(coatSurface)
void coatSurface(const double *cage,const unsigned short *idx,const float *wt,
 const u8 *degree,const float *offset,const float *relief,u32 count,
 const unsigned short *faces,u32 length,float *p,float *n,double *bounds){
 double x0=__builtin_inf(),y0=x0,z0=x0,x1=-x0,y1=-x0,z1=-x0;
 for(u32 j=0,k=0,i=0;j<count;j++,i+=3){
  double x=0,y=0,z=0,r=offset[j],f=relief[j];
  u32 end=k+degree[j];
  for(;k<end;k++){
   const double *s=cage+idx[k];
   double w=wt[k],h=r-f*s[6];
   x+=w*(s[0]+h*s[3]);y+=w*(s[1]+h*s[4]);z+=w*(s[2]+h*s[5]);
  }
  p[i]=x;p[i+1]=y;p[i+2]=z;
  x0=lo(x0,x);x1=hi(x1,x);y0=lo(y0,y);y1=hi(y1,y);z0=lo(z0,z);z1=hi(z1,z);
 }
 bounds[0]=x0;bounds[1]=y0;bounds[2]=z0;bounds[3]=x1;bounds[4]=y1;bounds[5]=z1;
 __builtin_memset(n,0,count*3*sizeof(float));
 for(u32 t=0;t<length;t+=3){
  u32 i=faces[t]*3,j=faces[t+1]*3,k=faces[t+2]*3;
  double x=(double)p[j]-p[i],y=(double)p[j+1]-p[i+1],z=(double)p[j+2]-p[i+2];
  double u=(double)p[k]-p[i],v=(double)p[k+1]-p[i+1],w=(double)p[k+2]-p[i+2];
  double nx=y*w-z*v,ny=z*u-x*w,nz=x*v-y*u;
  n[i]+=nx;n[i+1]+=ny;n[i+2]+=nz;
  n[j]+=nx;n[j+1]+=ny;n[j+2]+=nz;
  n[k]+=nx;n[k+1]+=ny;n[k+2]+=nz;
 }
 for(u32 i=0;i<count*3;i+=3){
  double x=n[i],y=n[i+1],z=n[i+2],l=x*x+y*y+z*z;
  if(l>1e-18){
   double inv=1/root(l);
   n[i]=x*inv;n[i+1]=y*inv;n[i+2]=z*inv;
  }else n[i+2]=1;
 }
}
