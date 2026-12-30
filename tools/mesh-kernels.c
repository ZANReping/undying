// Numeric hot loops for the live mesh. No allocation or external resources.
// Use host maths and the live mattress sampler. Keep double intermediates and the
// original order of Float32 writes to match the JavaScript path.
typedef unsigned int u32;
typedef unsigned char u8;
#define EXPORTED(f) __attribute__((export_name(#f)))
static inline double lo(double a,double b){return a<b?a:b;}
static inline double hi(double a,double b){return a>b?a:b;}

static inline __attribute__((always_inline)) double drawTri(
 float *depth,float *bottom,int width,int hair,double peak,int xa,int xb,int ya,int yb,
 double x,double ax,double bx,double y,double ay,double by,double z,double za,double zb){
  double dx=ax-x,dy=ay-y,ex=bx-x,ey=by-y,det=dx*ey-dy*ex;
  if(__builtin_fabs(det)<1e-8)return peak;
  double du=ey/det,dv=-dy/det;
  double upper=hi(z,hi(za,zb));
  peak=hi(peak,upper);
  // Two barycentric weights may each reach -1e-5 at a seam. Include
  // the full extrapolation margin plus rounding before rejecting a
  // sample hidden under a higher hair layer.
  double bound=upper+.00003*(upper-lo(z,lo(za,zb)))+1e-7;
  for(int j=ya;j<=yb;j++){
   double u=(xa-x)*du-(j-y)*ex/det,v=(xa-x)*dv+(j-y)*dx/det;
   for(int k=j*width+xa,end=j*width+xb;k<=end;k++,u+=du,v+=dv){
    if(hair){
     if(depth[k]>bound)continue;
     if((u<-.00001)|(v<-.00001)|(u+v>1.00001))continue;
    }else if(u<-.00001||v<-.00001||u+v>1.00001)continue;
    double value=z+u*(za-z)+v*(zb-z);
    if(value>depth[k])depth[k]=(float)value;
    if(bottom&&value<bottom[k])bottom[k]=(float)value;
   }
  }
 return peak;
}

// Same ordered, clipped barycentric walk as makeSupport.raster(). Front
// and underside grids share the edge rules, including the half-unit map.
static inline __attribute__((always_inline)) double fillMap(const u32 *tri,u32 count,const float *p,u32 length,
              float *depth,float *bottom,int width,int height,int min_y,
              double low,double factor,double offset,double X,double Y,int hair,const double *clip){
 double peak=-48;
 for(u32 i=0;i+2<count;i+=3){
  u32 a=tri[i],b=tri[i+1],c=tri[i+2];
  if(a>=length-2||b>=length-2||c>=length-2)continue;
  // A hand often occupies only the fringe of the head map. Cull
  // whole triangles, never trim an edge or change a sample weight.
  // Leave a full unit around the bilinear footprint (two texels).
  if(clip&&((p[a+1]<clip[2]-1&&p[b+1]<clip[2]-1&&p[c+1]<clip[2]-1)||
             (p[a+1]>clip[3]+1&&p[b+1]>clip[3]+1&&p[c+1]>clip[3]+1)||
             (p[a]<clip[0]-1&&p[b]<clip[0]-1&&p[c]<clip[0]-1)||
             (p[a]>clip[1]+1&&p[b]>clip[1]+1&&p[c]>clip[1]+1)))continue;
  double z=p[a+2]+offset,za=p[b+2]+offset,zb=p[c+2]+offset;
  if(z<low&&za<low&&zb<low)continue;
  double x=p[a]*factor-X,ax=p[b]*factor-X,bx=p[c]*factor-X;
  int xa=(int)hi(0,__builtin_ceil(lo(x,lo(ax,bx))));
  double right=lo(width-1,hi(x,hi(ax,bx)));
  if(xa>right)continue;
  double y=p[a+1]*factor-Y,ay=p[b+1]*factor-Y,by=p[c+1]*factor-Y;
  int ya=(int)hi(min_y,__builtin_ceil(lo(y,lo(ay,by))));
  double last=lo(height-1,hi(y,hi(ay,by)));
  if(ya>last)continue;
  int xb=(int)right,yb=(int)last;
  peak=drawTri(depth,bottom,width,hair,peak,xa,xb,ya,yb,x,ax,bx,y,ay,by,z,za,zb);
 }
 return peak;
}

EXPORTED(raster)
double raster(const u32 *tri,u32 count,const float *p,u32 length,
              float *depth,float *bottom,int width,int height,int min_y,
              double low,double factor,double offset,double X,double Y,const double *clip){
 // Common head and rotating torso layouts. Fold out the scale and
 // chart tests, retaining the exact sample order on both surfaces.
 if(!bottom&&width==241&&height==241&&!min_y&&factor==2&&offset==0&&X==-120&&Y==-120&&low==-48)
  return fillMap(tri,count,p,length,depth,0,241,241,0,-48,2,0,-120,-120,1,clip);
 if(bottom&&factor==1&&!min_y&&low==-48)
  return fillMap(tri,count,p,length,depth,bottom,width,height,0,-48,1,offset,X,Y,0,0);
 return fillMap(tri,count,p,length,depth,bottom,width,height,min_y,low,factor,offset,X,Y,0,0);
}

#ifndef RASTER_ONLY
static inline double root(double x){return __builtin_sqrt(x);}
static inline double unit(double x){return lo(1,hi(0,x));}
static inline double blend(double x,double y,double t){return x+(y-x)*t;}

typedef struct {
 double x,y,z,dx,dy,dz,inv,r,rolloff;
} Capsule;

static void clothContact(float *p,const float *seed,const float *inv,
                         const double *settle,const float *neutral,
                         const float *planes,const u8 *active,
                         const Capsule *solid,int stride,int n){
 for(int k=2*stride;k<n;k+=3){
  double wt=inv[k/3],b=settle[k/3];
  double x=blend(p[k],seed[k],b),y=blend(p[k+1],seed[k+1],b),z=blend(p[k+2],seed[k+2],b);
  for(int i=0;i<3;i++){
   const Capsule *s=&solid[i];
   double u=x-s->x,v=y-s->y,h=z-s->z;
   double t=unit((s->dx*u+s->dy*v+s->dz*h)*s->inv);
   double r=lo(neutral[k+i],s->r+3.25)-s->rolloff*t*t,radial=1;
   if(active[i]){
    const float *q=planes+8*(k/3)+4*(i-1);
    if(q[3]>0){
     double d=r-(u*q[0]+v*q[1]+h*q[2]);
     if(d>0){
      double f=d*q[3]*wt*.95;
      x+=f*q[0];y+=f*q[1];z+=f*q[2];
      radial=1.-q[3];
      if(!radial)continue;
     }
    }
   }
   double dx=u-t*s->dx,dy=v-t*s->dy,dz=h-t*s->dz,l=dx*dx+dy*dy+dz*dz;
   if(l>=r*r||l<.0001)continue;
   double e=(r/root(l)-1)*wt*.84*radial;
   x+=dx*e;y+=dy*e;z+=dz*e;
  }
  p[k]=x;p[k+1]=y;p[k+2]=hi(z,-30.6);
 }
}

// The sweep directions and iteration count are shared with skirtPanels.
// Gauss-Seidel updates make reordering even neighbouring edges unsafe.
EXPORTED(lining)
void lining(float *p,const float *seed,const float *inv,const double *settle,
            const float *neutral,const float *planes,const u8 *active,
            const Capsule *solid,int stride,int n,const float *edges,int length,int passes){
 if(active[1]||active[2])clothContact(p,seed,inv,settle,neutral,planes,active,solid,stride,n);
 for(int pass=0;pass<passes;pass++){
  int dir=(pass&1)?-5:5;
  for(int i=dir>0?0:length-5;i>=0&&i<length;i+=dir){
   int a=(int)edges[i],b=(int)edges[i+1];
   double x=(double)p[b]-p[a],y=(double)p[b+1]-p[a+1],z=(double)p[b+2]-p[a+2];
   double diff=1-edges[i+2]/root(.000001+x*x+y*y+z*z);
   double u=edges[i+3]*diff,v=edges[i+4]*diff;
   p[a]+=x*u;p[a+1]+=y*u;p[a+2]+=z*u;
   p[b]-=x*v;p[b+1]-=y*v;p[b+2]-=z*v;
  }
  clothContact(p,seed,inv,settle,neutral,planes,active,solid,stride,n);
 }
}

// Limit extension on the finest welded edges and wake only the incident
// blocks, just as in fabricStrain(). Reuse for both sleeves and the hem.
EXPORTED(strain)
int strain(float *p,const float *edges,int length,const u32 *ids,const u32 *around,
           const u32 *wake,u8 *live,int count,int block,int passes){
 int moved=0;
 for(int i=0;i<count;i++)live[i]=1;
 for(int pass=0;pass<passes;pass++){
  int back=pass&1,step=back?-1:1;
  double excess=0;
  for(int g=back?count-1:0;g>=0&&g<count;g+=step){
   if(!live[g])continue;
   live[g]=0;
   int low=4*g*block,high=low+4*block;
   if(high>length)high=length;
   for(int j=back?high-4:low;j>=low&&j<high;j+=4*step){
    int a=(int)edges[j],b=(int)edges[j+1];
    double x=(double)p[b]-p[a],y=(double)p[b+1]-p[a+1],z=(double)p[b+2]-p[a+2];
    double l=x*x+y*y+z*z;
    if(l<=edges[j+2])continue;
    double k=1-root(edges[j+2]/l),u=edges[j+3]*k,v=k-u;
    p[a]+=x*u;p[a+1]+=y*u;p[a+2]+=z*u;
    p[b]-=x*v;p[b+1]-=y*v;p[b+2]-=z*v;
    u32 ia=ids[j>>1],ib=ids[(j>>1)+1];
    for(u32 t=around[ia];t<around[ia+1];t++)live[wake[t]]=1;
    for(u32 t=around[ib];t<around[ib+1];t++)live[wake[t]]=1;
    excess=hi(excess,k*k*l);
    moved=1;
   }
  }
  if(excess<.0036)break;
 }
 return moved;
}

// Resolve the fabric in its compact local coordinates. Both smoothing
// passes operate on offsets only, retaining sharp authored pleats.
EXPORTED(relaxCloth)
void relaxCloth(float *p,const float *reference,const float *weights,
                const float *layer,const u32 *rows,const u32 *start,
                const u32 *neighbors,const double *rate,const Capsule *solid,
                float *correction,float *tmp,u32 count,double motion){
 for(u32 i=0;i<count;i++){
  u32 j=3*i;
  double x=p[j],y=p[j+1],z=p[j+2],lining=1.87*layer[rows[i]/3],w=weights[i]*motion*.48;
  if(reference[j+1]>=237)for(int q=0;q<3;q++){
   const Capsule *s=&solid[q];
   double u=x-s->x,v=y-s->y,h=z-s->z,t=unit((s->dx*u+s->dy*v+s->dz*h)*s->inv);
   double dx=u-t*s->dx,dy=v-t*s->dy,dz=h-t*s->dz;
   double l=dx*dx+dy*dy+dz*dz,r=s->r-s->rolloff*t*t+lining;
   if(l>=r*r||l<.001)continue;
   double shift=(r/root(l)-1)*w;
   x+=dx*shift;y+=dy*shift;z+=dz*shift;
  }
  correction[j]=x-p[j];correction[j+1]=y-p[j+1];correction[j+2]=z-p[j+2];
 }
 for(int pass=0;pass<2;pass++){
  for(u32 i=0;i<count;i++){
   u32 j=3*i;
   double x=0,y=0,z=0;
   for(u32 a=start[i];a<start[i+1];a++){
    u32 k=neighbors[a];
    x+=correction[k];y+=correction[k+1];z+=correction[k+2];
   }
   double f=rate[i];
   tmp[j]=.39*correction[j]+f*x;
   tmp[j+1]=.39*correction[j+1]+f*y;
   tmp[j+2]=.39*correction[j+2]+f*z;
  }
  float *old=correction;correction=tmp;tmp=old;
 }
 for(u32 j=0;j<3*count;j++)p[j]=(double)p[j]+correction[j];
}

// Shading on the stitched pleats uses a sparse subset with UV seam
// copies. Keep the same winding and per-triangle Float32 additions.
EXPORTED(drapeNormals)
void drapeNormals(const float *p,float *n,const u32 *rows,u32 count,
                  const unsigned short *tri,u32 length,const float *weights,
                  float *acc,double amount){
 for(u32 k=0;k<count*3;k++)acc[k]=0;
 for(u32 i=0;i+2<length;i+=3){
  u32 a=rows[tri[i]],b=rows[tri[i+1]],c=rows[tri[i+2]];
  double x=(double)p[b]-p[a],y=(double)p[b+1]-p[a+1],z=(double)p[b+2]-p[a+2];
  double dx=(double)p[c]-p[a],dy=(double)p[c+1]-p[a+1],dz=(double)p[c+2]-p[a+2];
  double u=y*dz-z*dy,v=z*dx-x*dz,w=x*dy-y*dx;
  for(u32 j=i;j<i+3;j++){
   float *q=acc+3*tri[j];
   q[0]+=u;q[1]+=v;q[2]+=w;
  }
 }
 for(u32 i=0;i<count;i++,acc+=3){
  double x=acc[0],y=acc[1],z=acc[2],l=root(x*x+y*y+z*z);
  if(l<.00001)continue;
  double f=1/l,t=amount*weights[i]*.83;
  float *m=n+rows[i];
  m[0]=blend(m[0],x*f,t);m[1]=blend(m[1],y*f,t);m[2]=blend(m[2],z*f,t);
 }
}

// Batch the four bone influences in makeFootSkin.project. One contiguous
// range shares the ankle basis. The separate soleContact pass samples
// material pads and keeps the same cushion/floor law as the JS solver.
static inline double transform(const double *m,double x,double y,double z){
 return m[0]*x+m[1]*y+m[2]*z+m[3];
}
static inline double soft(double a,double b,double x){
 double q=unit((x-a)/(b-a));
 return q*q*(3-2*q);
}

// Interpolate displacement and the two moving frame axes together.
// The authored offsets remain normal to each crease under a deep fold.
EXPORTED(pleats)
void pleats(float *out,const float *rest,const float *anchors,const float *influence,
            const float *p,const float *rotation,int stride,int count){
 for(int i=0;i<count;i++){
  const float *a=anchors+i*8;
  double dx=a[6],dz=a[7],x=0,y=0,z=0;
  for(int j=0;j<4;j++){
   int k=(int)a[j&1]+(j>=2?stride:0);
   const float *r=rotation+2*k;
   double w=a[j+2];
   x+=w*(p[k]+dx*r[0]+dz*r[3]);
   y+=w*(p[k+1]+dx*r[1]+dz*r[4]);
   z+=w*(p[k+2]+dx*r[2]+dz*r[5]);
  }
  double w=influence[i];
  int k=3*i;
  out[k]=rest[k]+x*w;out[k+1]=rest[k+1]+y*w;out[k+2]=rest[k+2]+z*w;
  double sink=-33.15-out[k+2];
  if(sink>0)out[k+2]+=sink*.74;
 }
}

// Test the loaded side of the hem in the femur frame. Keep the paired
// offsets and the independent column from the opposite thigh intact.
EXPORTED(hemContact)
int hemContact(float *p,const float *front,int length,const Capsule *s,
               double inv,double flex,double hyp,double ny,double nz,double move,double rise){
 const double tx=s->dx*inv,ty=s->dy*inv,tz=s->dz*inv;
 int moved=0;
 for(int j=0;j<length;j+=2){
  int k=(int)front[j];
  double x=p[k]-s->x,y=p[k+1]-s->y,z=p[k+2]-s->z;
  double t=(tx*x+ty*y+tz*z)*inv;
  if(t<-.1||t>1.32)continue;
  double glide=soft(.14,.714,t)*soft(1.13,.78,t);
  double side=__builtin_fabs(hyp*x-tx*(y*nz-z*ny)-move*glide);
  if(side>41)continue;
  double r=27.6-5.28*soft(.45,.94,t)+1.75*soft(.58,.86,t)*soft(1.1,.88,t);
  double h=ny*y+nz*z-rise*glide,gap=r-.346*side*side/r-h;
  if(gap< -6||h< -36)continue;
  double w=flex*front[j+1]*soft(41,19,side)*soft(-.1,.16,t)*soft(1.32,1.018,t)*soft(-19,2,ny*y+nz*z+16*soft(.51,.88,t));
  double d=w*.5*(gap+root(gap*gap+4))*soft(-6,-1,gap);
  p[k+1]+=ny*d;p[k+2]+=nz*d;
  moved|=d>.04;
 }
 return moved;
}

typedef struct {double x,y,z,left,right,vol,squeeze,sag;} ToeRow;
EXPORTED(footPose)
int footPose(double *out,const float *points,const float *parents,const float *weights,
             const u8 *joint,const float *pad,const double *matrix,const double *arch,
             const ToeRow *row,int first,int end,double ct,double st,double c,double s,
             double cp,double sp,double U,double V,int side){
 for(int i=first;i<end;i++){
  int k=3*i;
  double by=pad[k+1];
  if(!(by>=559&&by<578))return 0;
  double u=points[k],v=points[k+1],w=points[k+2];
  double x=u,y=v,z=w;
  if(parents[k+2]){
   const double *m=arch+12*(int)parents[k];
   double t=parents[k+1],total=parents[k+2],a=total*(1-t),b=total*t;
   x+=a*transform(m,u,v,w)+b*transform(m+12,u,v,w);
   y+=a*transform(m+4,u,v,w)+b*transform(m+16,u,v,w);
   z+=a*transform(m+8,u,v,w)+b*transform(m+20,u,v,w);
  }
  for(int j=i*4;j<i*4+4;j++){
   double a=weights[j];
   if(!a)break;
   const double *m=matrix+12*joint[j];
   x+=a*transform(m,u,v,w);
   y+=a*transform(m+4,u,v,w);
   z+=a*transform(m+8,u,v,w);
  }
  int h=(int)by;
  const ToeRow *a=row+(h-559),*b=a+1;
  double t=by-h,keep=1-soft(4.29,8.71,(y-43)*U+(z-19)*V+.34*x+(side>0?1.38:0));
  x*=side;
  if(keep){
   double X=pad[k],Z=pad[k+2];
   double lip=X<0?blend(a->left,b->left,t):blend(a->right,b->right,t);
   double p=lip*lo(1,__builtin_fabs(X)/17);
   double vol=blend(a->vol,b->vol,t),q=blend(a->squeeze,b->squeeze,t);
   x+=keep*((X*vol+(X<0?-p:X>0?p:0))*(1+q*.38)-X);
   z+=keep*(Z*(vol-q-.025*p)+blend(a->sag,b->sag,t)-Z);
  }
  double dy=y+518-by,dx=x*ct-z*st,dz=x*st+z*ct,tilt=sp*dz-cp*dy;
  out[k]=blend(a->x,b->x,t)+c*dx+s*tilt;
  out[k+1]=blend(a->y,b->y,t)+s*dx-c*tilt;
  out[k+2]=blend(a->z,b->z,t)+cp*dz+sp*dy;
 }
 return 1;
}

// A welded material island uses one representative per UV seam.
// The first sweep gathers from its actual neighbours. Later sweeps read
// the compact chart. Only the last pass scatters to the visible mesh.
static inline void average(float *dest,int v,const float *src,u32 k,const u32 *nb,
                           u32 start,u32 end,double self,double weight){
 double x=0,y=0,z=0;
 for(u32 i=start;i<end;i++){
  u32 h=nb[i];
  x+=src[h];y+=src[h+1];z+=src[h+2];
 }
 dest[v]=src[k]*self+x*weight;
 dest[v+1]=src[k+1]*self+y*weight;
 dest[v+2]=src[k+2]*self+z*weight;
}

static inline void copy3(float *dst,u32 d,const float *src,u32 s){
 dst[d]=src[s];dst[d+1]=src[s+1];dst[d+2]=src[s+2];
}

EXPORTED(fairSkin)
void fairSkin(float *p,float *n,int first,int limit,const u32 *offset,const u32 *to,
              const u32 *end,const u32 *from,const u32 *dense,
              const double *active,const double *weight,float *tmp,float *mid,float *shade){
 for(int i=first;i<limit;i++){
  int v=3*i;
  u32 k=to[offset[i]];
  double a=active[i],b=weight[i],x=0,y=0,z=0,nx=0,ny=0,nz=0;
  for(u32 j=end[i];j<end[i+1];j++){
   u32 h=from[j];
   x+=p[h];y+=p[h+1];z+=p[h+2];
   nx+=n[h];ny+=n[h+1];nz+=n[h+2];
  }
  tmp[v]=a*p[k]+b*x;tmp[v+1]=a*p[k+1]+b*y;tmp[v+2]=a*p[k+2]+b*z;
  shade[v]=a*n[k]+b*nx;shade[v+1]=a*n[k+1]+b*ny;shade[v+2]=a*n[k+2]+b*nz;
 }
 for(int pass=0;pass<2;pass++){
  float *dest=pass?tmp:mid,*src=pass?mid:tmp;
  for(int i=first;i<limit;i++)
   average(dest,3*i,src,3*i,dense,end[i],end[i+1],active[i],weight[i]);
 }
 for(int i=first;i<limit;i++){
  for(u32 j=offset[i];j<offset[i+1];j++){
   copy3(p,to[j],tmp,3*i);copy3(n,to[j],shade,3*i);
  }
 }
}

// A split seam skips the disabled rows and reads from their original
// copies each pass. On intact panels the lower island can remain asleep.
EXPORTED(fairSeams)
void fairSeams(float *p,int count,int limit,int jump,int original,int whole,
               const u8 *enabled,const u32 *offset,const u32 *to,const u32 *end,
               const u32 *from,const u32 *inside,const double *coeff,const double *last,
               float *scratch,float *interim){
 for(int pass=0;pass<4;pass++){
  int dense=whole&&pass>0;
  const double *weights=pass==3?last:coeff;
  const float *src=dense?(pass&1?interim:scratch):p;
  float *dest=whole&&!(pass&1)?interim:scratch;
  const u32 *index=dense?inside:from;
  for(int i=0;i<limit;i++){
   if(i==jump){i=original;if(i>=limit)break;}
   if(!enabled[i])continue;
   u32 k=dense?(u32)(3*i):to[offset[i]];
   average(dest,3*i,src,k,index,end[i],end[i+1],weights[2*i],weights[2*i+1]);
  }
  if(whole&&pass!=3)continue;
  for(int i=0;i<count;i++){
   if(!enabled[i])continue;
   for(u32 j=offset[i];j<offset[i+1];j++)copy3(p,to[j],scratch,3*i);
  }
 }
}

// Four sweeps of the shoulder/hip rest-length lattice in makeFixedFit.
// Keep double intermediates even for subtracting or multiplying two
// Float32 values. The fitted reference and border stay in JS.
EXPORTED(panelFit)
void panelFit(float *p,const u32 *from,int count,const u32 *offset,
              const unsigned short *map,const float *weight,const float *power,
              const float *inv,int nodes,float *a,float *q,const float *edge,
              int length,double compression,double ease,double scale){
 for(int i=0;i<nodes*3;i++)a[i]=0;
 for(int i=0;i<count;i++){
  u32 k=from[i];
  double x=p[k]-314.,y=p[k+1]-207.,z=p[k+2];
  for(u32 j=offset[i];j<offset[i+1];j++){
   u32 u=map[j];
   double f=weight[j];
   a[u]+=x*f;a[u+1]+=y*f;a[u+2]+=z*f;
  }
 }
 for(int i=0;i<nodes;i++){
  double f=inv[i];
  for(int j=3*i;j<3*i+3;j++)q[j]=a[j]=(float)(a[j]*f);
 }
 for(int pass=0;pass<4;pass++){
  int step=(pass&1)?-5:5;
  for(int k=step>0?0:length-5;k>=0&&k<length;k+=step){
   int i=(int)edge[k],j=(int)edge[k+1];
   double x=(double)q[j]-q[i],y=(double)q[j+1]-q[i+1],z=(double)q[j+2]-q[i+2];
   double t=1-edge[k+2]/root(.0001+x*x+y*y+z*z);
   double s=t<0?t*compression:t;
   double l=s*edge[k+3],r=s*edge[k+4];
   q[i]+=l*x;q[i+1]+=l*y;q[i+2]+=l*z;
   q[j]-=r*x;q[j+1]-=r*y;q[j+2]-=r*z;
  }
 }
 for(int i=0;i<3*nodes;i++)q[i]-=a[i];
 for(int i=0;i<count;i++){
  if(!power[i])continue;
  double x=0,y=0,z=0;
  for(u32 j=offset[i];j<offset[i+1];j++){
   u32 u=map[j];
   double f=weight[j];
   x+=q[u]*f;y+=q[u+1]*f;z+=q[u+2]*f;
  }
  u32 k=from[i];
  double v=power[i]*ease*scale;
  p[k]+=x*v;p[k+1]+=y*v;p[k+2]+=z*v;
 }
}

__attribute__((import_module("math"),import_name("tanh")))
extern double hostTanh(double);

// A 241 x 241 hair map fits both integer sample limits into bytes.
// Store ceil(lower), floor(upper)+1 for each axis. A vertex outside
// the padded clip can never supply that extreme of an accepted
// triangle. Sentinels 0 and 241 reject only wholly clipped triangles.
typedef unsigned short u16;
static inline int mn(int a,int b){return a<b?a:b;}
static inline int mx(int a,int b){return a>b?a:b;}
static inline void pixels(u8 *b,double coord,double lower,double upper){
 double u=lo(241,hi(0,coord*2+120));
 int q=(int)u;
 b[0]=coord>upper?241:q+(u>q);
 b[1]=(q+1)*((q<241)&(coord>=lower));
}
EXPORTED(headGrid)
double headGrid(const u16 *tri,u32 count,const float *p,float *depth){
 double peak=-48;
 const int width=241,hair=1;
 float *bottom=0;
 for(u32 i=0;i+2<count;i+=3){
  int a=4*tri[i],b=4*tri[i+1],c=4*tri[i+2];
  const u8 *u=(const u8*)(p+a+3),*v=(const u8*)(p+b+3),*w=(const u8*)(p+c+3);
  int xa=mn(u[0],mn(v[0],w[0])),xb=mx(u[1],mx(v[1],w[1]))-1;
  int ya=mn(u[2],mn(v[2],w[2])),yb=mx(u[3],mx(v[3],w[3]))-1;
  if((xa>xb)|(ya>yb))continue;
  double z=p[a+2],za=p[b+2],zb=p[c+2];
  if(z< -48&&za< -48&&zb< -48)continue;
  double x=p[a]*2.+120,ax=p[b]*2.+120,bx=p[c]*2.+120;
  double y=p[a+1]*2.+120,ay=p[b+1]*2.+120,by=p[c+1]*2.+120;
  peak=drawTri(depth,bottom,width,hair,peak,xa,xb,ya,yb,x,ax,bx,y,ay,by,z,za,zb);
 }
 return peak;
}

// Contact charts rotate around the origin. This is the headOffset
// transform with a single Float32 store per final coordinate.
EXPORTED(projectHead)
void projectHead(float *p,const float *t,int count,const float *flow,u32 flowLength,
 double a,double b,double d,double e,double h,double k,double u,double st,double v,double lag,double open,
 float *packed,const double *clip){
 double left=clip?clip[0]-1:-60,right=clip?clip[1]+1:60,top=clip?clip[2]-1:-60,bottom=clip?clip[3]+1:60;
 for(int j=0;j<count;j++,t+=9){
  u32 i=(u32)t[0];
  double x0=t[1],swing=t[4]*lag,jaw=t[5]*open;
  double x=(x0+t[6])*.956-swing*16;
  double y=(t[2]-52.+t[7])*.955+swing*x0*.16+jaw*1.88;
  double z=((double)t[3]+t[8])*.935-jaw*.86;
  if(i+2<flowLength){x+=flow[i];y+=flow[i+1];z+=flow[i+2];}
  // Four output slots replace nine already consumed input slots.
  // Round coordinates to Float32 before quantising their footprint.
  float *q=packed?packed+4*j:p+i;
  q[0]=a*x+b*y+d*z;
  q[1]=e*x+h*y+k*z;
  q[2]=u*x+st*y+v*z;
  if(packed){
   u8 *box=(u8 *)(q+3);
   pixels(box,q[0],left,right);
   pixels(box+2,q[1],top,bottom);
  }
 }
}

// The packed shell contains the latest eye, mouth and hat edits. Write
// directly into the shared live positions; never touch the neck blend.
EXPORTED(poseHead)
void poseHead(float *p,float *n,const float *b,const float *flow,int flowCount,const double *m,
              const u32 *runs,int count,double lag,double open,int cushion){
 const double xx=m[0],xy=m[4],xz=m[8],yx=m[1],yy=m[5],yz=m[9],zx=m[2],zy=m[6],zz=m[10];
 const double ox=m[12],oy=m[13],oz=m[14];
 for(int r=0,j=0;r<count;r+=3){
  int end=3*runs[r+2];
  for(int k=3*runs[r+1];k<end;k+=3,j+=9){
   double dx=b[j]-b[j+6]*lag+(k<flowCount?flow[k]:0),jaw=b[j+8]*open;
   double dy=b[j+1]+b[j+7]*lag+jaw*1.88+(k<flowCount?flow[k+1]:0),dz=b[j+2]-jaw*.86+(k<flowCount?flow[k+2]:0);
   double a=b[j+3],v=b[j+4],c=b[j+5];
   double x=xx*dx+xy*dy+xz*dz+ox,y=yx*dx+yy*dy+yz*dz+oy,z=zx*dx+zy*dy+zz*dz+oz;
   n[k]=xx*a+xy*v+xz*c;n[k+1]=yx*a+yy*v+yz*c;n[k+2]=zx*a+zy*v+zz*c;
   if(cushion&&z< -24&&z> -91&&__builtin_fabs(x-314)<102&&__builtin_fabs(y-303)<296)
    z=-24-5*hostTanh((-24-z)/5);
   p[k]=x;p[k+1]=y;p[k+2]=z;
  }
 }
}


// A face in both welded extremity stencils stores float offsets, not
// vertex indices. A wrist can mask out one or two corners of a triangle.
// Keep the reduction order of the source exactly, including each f32 sum.
static inline void addNormal(float *n,double x,double y,double z){
 n[0]+=x;n[1]+=y;n[2]+=z;
}
static inline void accumulateFaces(const float *p,float *n,const u32 *faces,int length,
                                    const u8 *open,const u8 *write){
 for(int j=0;j<length;j+=3){
  if(open&&open[j/3])continue;
  int a=faces[j],b=faces[j+1],c=faces[j+2];
  double ax=p[a],ay=p[a+1],az=p[a+2];
  double x=p[b]-ax,y=p[b+1]-ay,z=p[b+2]-az;
  double u=p[c]-ax,v=p[c+1]-ay,w=p[c+2]-az;
  double nx=y*w-z*v,ny=z*u-x*w,nz=x*v-y*u;
  if(!write||write[j])addNormal(n+a,nx,ny,nz);
  if(!write||write[j+1])addNormal(n+b,nx,ny,nz);
  if(!write||write[j+2])addNormal(n+c,nx,ny,nz);
 }
}
EXPORTED(palmNormals)
void palmNormals(float *p,float *n,float *scratch,int start,int end,
                 const u32 *at,const u32 *ends,const u32 *neighbors,const double *kernel,
                 const u8 *skip,int count,const u32 *faces,const u8 *open,
                 const u8 *write,int length){
 for(int pass=0;pass<4;pass++){
  for(int i=0;i<count;i++){
   int k=at[i],j=3*i;
   if(skip[i]){
    scratch[j]=p[k];scratch[j+1]=p[k+1];scratch[j+2]=p[k+2];
    continue;
   }
   double x=0,y=0,z=0;
   for(u32 r=ends[i];r<ends[i+1];r++){
    int q=neighbors[r];
    x+=p[q];y+=p[q+1];z+=p[q+2];
   }
   double f=kernel[2*i],w=kernel[2*i+1];
   scratch[j]=p[k]*f+w*x;
   scratch[j+1]=p[k+1]*f+w*y;
   scratch[j+2]=p[k+2]*f+w*z;
  }
  for(int i=0;i<count;i++){
   int k=at[i],j=3*i;
   p[k]=scratch[j];p[k+1]=scratch[j+1];p[k+2]=scratch[j+2];
  }
 }
 __builtin_memset(n+start,0,(end-start)*sizeof(float));
 accumulateFaces(p,n,faces,length,open,write);
}
EXPORTED(footNormals)
void footNormals(const float *p,float *n,float *out,const u32 *vertices,int count,
                 const double *rim,int nr,const u32 *faces,int length){
 for(int j=1;j<nr;j+=3){
  int k=rim[j];n[k]=n[k+1]=n[k+2]=0;
 }
 for(int j=0;j<count;j++){
  int k=vertices[j];n[k]=n[k+1]=n[k+2]=0;
 }
 accumulateFaces(p,n,faces,length,0,0);
 for(int j=0;j<count;j++){
  int k=vertices[j];
  double x=n[k],y=n[k+1],z=n[k+2],len=root(x*x+y*y+z*z),scale=len?1/len:1;
  out[k]=x*scale;out[k+1]=y*scale;out[k+2]=z*scale;
 }
}

// Packed light occluders are refreshed from the same five digit tracks
// as the JS path. Do not bake the contact term into the texture.
static inline double shadowAt(const float *p,const float *n,const double *row,int size){
 double closest=0;
 for(int k=0;k<size;k+=9){
  const double *a=row+k;
  double dx=p[0]-a[0],dy=p[1]-a[1],dz=p[2]-a[2];
  double t=unit((dx*a[3]+dy*a[4]+dz*a[5])*a[6]);
  double x=a[3]*t-dx,y=a[4]*t-dy,z=a[5]*t-dz;
  double dot=x*n[0]+y*n[1]+z*n[2];
  if(dot<=-.94)continue;
  double d=x*x+y*y+z*z+.06;
  if(d>=a[8])continue;
  d=root(d);
  double f=unit((dot+1.02)/(d+.96));
  closest=hi(closest,.664*soft(a[7]+3.68,a[7]-.06,d)*f);
 }
 return closest;
}
EXPORTED(footShade)
void footShade(const float *p,const float *n,float *out,const u32 *vertices,int count,
               const float *field,int start,const double *flush,const double *rows,
               const u32 *offset){
 for(int i=0;i<count;i++){
  int k=vertices[i],index=k/3;
  const float *v=field+6*(index-start);
  int j=__builtin_floor((double)v[0]+.5);
  double w=v[1],q=0;
  if(w>0){
   if(j>0&&j<=5)q+=shadowAt(p+k,n+k,rows+offset[j-1],offset[j]-offset[j-1]);
   if(j>=-1&&j<4)q+=shadowAt(p+k,n+k,rows+offset[j+1],offset[j+2]-offset[j+1]);
  }
  out[4*index+3]=v[4]+w*((j>=0&&j<5)?flush[j]:0);
  out[4*index]=-3-lo(.71,q*w+.34*v[4]*(1-w));
 }
}


__attribute__((import_module("math"),import_name("sin")))
extern double hostSin(double);
__attribute__((import_module("math"),import_name("cos")))
extern double hostCos(double);
__attribute__((import_module("math"),import_name("atan2")))
extern double hostAtan2(double,double);
__attribute__((import_module("surface"),import_name("bed")))
extern double hostBed(double,double);
static const double pi=3.14159265358979323846;

typedef struct {
 double x,y,z,yaw,pitch,twist,c,s,cp,sp,ct,st,vol,left,right,squeeze,sag,heel,outer;
} SkinRow;
typedef struct {double c,s,cp,sp,ct,st,vol,left,right,squeeze,sag;} Section;
typedef struct {float index,by,lx,lz,nx,ny,nz,pad,tuck,weight;} Shaft;
typedef struct {double base,t,amount;} Influence;
static inline void smallAngle(double *c,double *s,double ca,double sa,double d){
 double sine=d*(1+d*d*(d*d/120-1.0/6)),cosine=1+d*d*(d*d/24-.5);
 *s=sa*cosine+ca*sine;*c=ca*cosine-sa*sine;
}
static inline double wrapAngle(double d){
 return __builtin_fabs(d)<pi?d:hostAtan2(hostSin(d),hostCos(d));
}
// Interpolate in the local continuous chart. The two Euler axes change
// branches together at a vertical limb, just as in patient.bendRow().
static inline Section sectionAt(const SkinRow *a,const SkinRow *b,double t,int curved){
 Section r={a->c,a->s,a->cp,a->sp,a->ct,a->st,a->vol,a->left,a->right,a->squeeze,a->sag};
 if(!curved||!t)return r;
 r.vol=blend(a->vol,b->vol,t);r.left=blend(a->left,b->left,t);r.right=blend(a->right,b->right,t);
 r.squeeze=blend(a->squeeze,b->squeeze,t);r.sag=blend(a->sag,b->sag,t);
 if(a->yaw==b->yaw&&a->pitch==b->pitch&&a->twist==b->twist)return r;
 int flip=a->cp<.2&&b->cp<.2&&a->sp*b->sp>0&&a->c*b->c+a->s*b->s<0;
 double pitch=flip?(b->sp<0?-pi:pi)-b->pitch:b->pitch;
 double dp=pitch-a->pitch,dy=b->yaw-a->yaw,dt=b->twist-a->twist;
 if(!flip&&__builtin_fabs(dp)<.08&&__builtin_fabs(dy)<.08&&__builtin_fabs(dt)<.08){
  smallAngle(&r.cp,&r.sp,a->cp,a->sp,t*dp);
  smallAngle(&r.c,&r.s,a->c,a->s,t*dy);
  smallAngle(&r.ct,&r.st,a->ct,a->st,t*dt);
 }else{
  if(a->pitch!=pitch){
   double q=a->pitch+dp*t;r.cp=hostCos(q);r.sp=hostSin(q);
  }
  if(flip||a->yaw!=b->yaw){
   double q=a->yaw+wrapAngle(dy+(flip?pi:0))*t;r.c=hostCos(q);r.s=hostSin(q);
  }
  if(flip||a->twist!=b->twist){
   double q=a->twist+wrapAngle(dt+(flip?pi:0))*t;r.ct=hostCos(q);r.st=hostSin(q);
  }
 }
 return r;
}
static inline double padZ(double x,double y,double z,double by,int arm,double floor,int bed){
 if(bed&&z< -24&&z> -91){
  double edge=hi(__builtin_fabs(x-314)-102,__builtin_fabs(y-303)-296);
  if(edge<0){
   double old=-24-5*hostTanh((-24-z)/5);
   if(arm){
    if(z> -51)z=blend(z,old,soft(-51,-32,z)*soft(0,-9,edge));
   }else if(by>518){
    double level=hostBed(x,y),gap=z-level;
    z=blend(old,level+.5*(gap+root(gap*gap+.044)),soft(518,528,by));
   }else z=old;
  }
 }
 if(!arm&&z<floor+3){
  double gap=z-floor;
  z=floor+.5*(gap+root(gap*gap+.024))*(1-.002/3);
 }
 return z;
}

EXPORTED(poseShaft)
void poseShaft(float *p,float *n,const Shaft *v,int count,const SkinRow *table,
               const Influence *rays,const double *matrix,int arm,int dir,int skirt,int turned,double floor,int bed){
 for(int i=0;i<count;i++,v++){
  int h=(int)v->by,k=3*(int)v->index;
  double by=v->by,u=by-h;
  const SkinRow *a=table+h,*b=a+1;
  int curved=arm?(h>=168&&h<=277):(h>=494||(h>=320&&h<464));
  Section r=sectionAt(a,b,u,curved);
  double pad=(v->lx<0?r.left:r.right)*v->pad;
  double lx=(v->lx*r.vol+(v->lx<0?-pad:(v->lx>0?pad:0)))*(1+r.squeeze*.38);
  double lz=v->lz*(r.vol-r.squeeze-.025*pad)+r.sag,dy=0;
  if(!arm){
   if(skirt){lx*=v->tuck;lz*=v->tuck;}
   if(by<551&&lz< -4&&a->heel==a->heel){
    double w=blend(a->heel,a->outer,soft(-3,3,dir*lx));
    lx*=1+.021*w*soft(522,534,by)*soft(551,542,by)*soft(-4,-11,lz);
   }
  }
  if(matrix&&v->weight>=0){
   const Influence *slot=rays+(int)v->weight;
   const double *m=matrix+(int)slot->base;
   double wa=slot->amount*(1-slot->t),wb=slot->amount*slot->t;
   double x=dir*(double)v->lx,y=by-(arm?263:518),z=v->lz;
   lx+=dir*(wa*transform(m,x,y,z)+wb*transform(m+12,x,y,z));
   dy=wa*transform(m+4,x,y,z)+wb*transform(m+16,x,y,z);
   lz+=wa*transform(m+8,x,y,z)+wb*transform(m+20,x,y,z);
  }
  double dx=lx*r.ct-lz*r.st,dz=lx*r.st+lz*r.ct,tilt=r.sp*dz-r.cp*dy;
  double x=blend(a->x,b->x,u)+r.c*dx+r.s*tilt;
  double y=blend(a->y,b->y,u)+r.s*dx-r.c*tilt;
  double z=blend(a->z,b->z,u)+r.cp*dz+r.sp*dy;
  p[k]=x;p[k+1]=y;p[k+2]=turned?z:padZ(x,y,z,by,arm,floor,bed);
  double nx=v->nx*r.ct-v->nz*r.st,nz=v->nx*r.st+v->nz*r.ct,t=r.sp*nz-r.cp*v->ny;
  n[k]=nx*r.c+r.s*t;n[k+1]=nx*r.s-r.c*t;n[k+2]=r.sp*v->ny+r.cp*nz;
 }
}

// Sole hull in material-cell order. Reuse the ankle row interpolation
// from poseShaft, including compliant heel pressure. Only gaps use
// Float32 rounding, exactly as in the reference solver.
EXPORTED(soleContact)
int soleContact(double *data,int count,const SkinRow *rows,int dir,double softness,double floor,int onFloor,int bed){
 float gaps[12];
 for(int j=0;j<12;j++)gaps[j]=__builtin_inff();
 int index=-1;
 double depth=0;
 const double *p=data;
 for(int i=0;i<count;i++,p+=8){
  double by=p[0],x=p[2],z=p[3],keep=p[7];
  int h=(int)by,cell=(int)p[1];
  double f=by-h;
  const SkinRow *a=rows+h,*b=a+1;
  Section r=sectionAt(a,b,f,1);
  double lx,lz;
  if(keep){
   double pad=(x<0?r.left:r.right)*lo(1,__builtin_fabs(x)/17);
   lx=(x*r.vol+(x<0?-pad:x>0?pad:0))*(1+r.squeeze*.38);
   lz=z*(r.vol-r.squeeze-.025*pad)+r.sag;
   if(by<551&&lz< -4&&a->heel==a->heel){
    double weight=blend(a->heel,a->outer,soft(-3,3,dir*lx));
    double w=soft(522,534,by)*soft(551,542,by)*soft(-4,-11,lz);
    lx*=1+.021*weight*w;
   }
   if(keep>0){lx=p[4]+keep*(lx-x);lz=p[6]+keep*(lz-z);}
   else{lx+=p[4];lz+=p[6];}
  }else{lx=p[4];lz=p[6];}
  double dz=lx*r.st+lz*r.ct,dy=p[5];
  double Z=blend(a->z,b->z,f)+r.cp*dz+r.sp*dy;
  if(Z> -26)continue;
  double dx=lx*r.ct-lz*r.st,tilt=r.sp*dz-r.cp*dy;
  double X=blend(a->x,b->x,f)+r.c*dx+r.s*tilt;
  double Y=blend(a->y,b->y,f)+r.s*dx-r.c*tilt;
  int low=!bed||Z< -91||__builtin_fabs(X-314)>102||__builtin_fabs(Y-303)>296;
  if(low&&!onFloor)continue;
  double gap=Z-(low?floor:hostBed(X,Y));
  if(gap>=gaps[cell])continue;
  gaps[cell]=gap;
  double force=-gap-(low?.065:softness*(cell<2?.67:cell<4?.48:cell<7?.27:.25));
  if(force>depth){depth=force;index=i;}
 }
 data[0]=depth;
 for(int j=0;j<12;j++)data[j+1]=gaps[j];
 return index;
}

// Material probes use the same fractional bone frames as the skin, but
// preserve the exact double-precision pressure weights. The input order
// breaks ties when two neighbouring finger pads reach the same height.
typedef struct {
 double by,lx,lz,at,digit,base,t,amount;
} ArmProbe;
typedef struct {double x,y,z;} ProbePoint;
typedef struct {double index,k;} Candidate;

static inline ProbePoint armPoint(const ArmProbe *v,const SkinRow *table,const float *placed,
                                  const double *matrix,int dir){
 int digit=(int)v->digit,h=digit?283:(int)v->by;
 const SkinRow *a=table+h,*b=a+1;
 double by=v->by,u=digit?0:by-h;
 Section r=sectionAt(a,b,u,h>=168&&h<=277);
 double lx=v->lx,lz=v->lz,dy=0;
 if(!digit){
  double pad=(lx<0?r.left:r.right)*lo(1,__builtin_fabs(lx)/10);
  lx=(lx*r.vol+(lx<0?-pad:(lx>0?pad:0)))*(1+r.squeeze*.38);
  lz=lz*(r.vol-r.squeeze-.025*pad)+r.sag;
 }
 if(v->at>=0){
  const float *p=placed+(int)v->at;
  if(digit){
   lx=p[0];lz=p[2];dy=263+(double)p[1]-283;
  }else{
   double t=soft(269,278,by);
   lx=blend(lx,p[0],t);lz=blend(lz,p[2],t);dy=t*(263+(double)p[1]-by);
  }
 }
 if(matrix&&v->amount){
  const double *m=matrix+(int)v->base;
  double wa=v->amount*(1-v->t),wb=v->amount*v->t;
  double x=dir*v->lx,y=by-263,z=v->lz;
  lx+=dir*(wa*transform(m,x,y,z)+wb*transform(m+12,x,y,z));
  dy+=wa*transform(m+4,x,y,z)+wb*transform(m+16,x,y,z);
  lz+=wa*transform(m+8,x,y,z)+wb*transform(m+20,x,y,z);
 }
 double dx=lx*r.ct-lz*r.st,dz=lx*r.st+lz*r.ct,tilt=r.sp*dz-r.cp*dy;
 return (ProbePoint){
  (digit?a->x:blend(a->x,b->x,u))+r.c*dx+r.s*tilt,
  (digit?a->y:blend(a->y,b->y,u))+r.s*dx-r.c*tilt,
  (digit?a->z:blend(a->z,b->z,u))+r.cp*dz+r.sp*dy
 };
}

enum LevelKind { SURFACE, FABRIC, HAIR, HAIR_TIP };
static inline double contactLevel(const float *grid,int w,int h,double x,double y,enum LevelKind kind){
 if(!(x>=0&&x<w-1&&y>=0&&y<h-1))return -48;
 int i=(int)x,j=(int)y;
 const float *p=grid+j*w+i;
 x-=i;y-=j;
 double a=p[0],b=p[1],c=p[w],d=p[w+1];
 double z=blend(blend(a,b,x),blend(c,d,x),y);
 if(kind==SURFACE)return z;
 double low=lo(lo(a,b),lo(c,d)),high=hi(hi(a,b),hi(c,d)),span=high-low;
 int hair=kind>=HAIR;
 // Follow layerHeight exactly at a lock's silhouette. The halo only
 // applies inside the mixed bilinear cell, not across an empty cell.
 if(hair&&(a==-48||b==-48||c==-48||d==-48)){
  if(high<=-48)return -48;
  double rim=high-2.4;
  return blend(blend(a==-48?rim:a,b==-48?rim:b,x),blend(c==-48?rim:c,d==-48?rim:d,x),y);
 }
 if(kind==HAIR||low<=-48||span<(hair?2.7:5))return z;
 double wa=(1-x)*(1-y)*soft(3.6,1.75,high-a),wb=x*(1-y)*soft(3.6,1.75,high-b);
 double wc=(1-x)*y*soft(3.6,1.75,high-c),wd=x*y*soft(3.6,1.75,high-d);
 double coverage=wa+wb+wc+wd;
 if(coverage<=.08)return z;
 double upper=(a*wa+b*wb+c*wc+d*wd)/coverage;
 double weight=hair?soft(2.7,5,span)*soft(.08,.4,coverage):soft(5,10,span)*soft(.23,.68,coverage);
 return blend(z,upper,weight);
}

EXPORTED(armContact)
int armContact(double *out,const Candidate *active,int count,const ArmProbe *probes,
              const SkinRow *rows,const float *placed,const double *matrix,int dir,
              const float *grid,int width,int height,double left,double top,
              double ox,double oy,double oz,const float *levels,const float *swivel,
              double turn,double cs,double sn,double breath,int full,
              double za,double zb,double barrier,double ceiling,double best,
              const float *peaks,int stride,int sweep,
              int projected,double offset,double bottom,int head,const double *clip){
 int winner=-1,retained=0;
 double radius=0;
 for(int i=0;i<count;i++){
  int below=blend(za,zb,active[i].k)<barrier;
  if(!peaks&&below)continue;
  const ArmProbe *v=probes+(int)active[i].index;
  ProbePoint p=armPoint(v,rows,placed,matrix,dir);
  if(peaks){
   // Rebuild exactly the same four-unit swept neighbourhood. All
   // points count towards the radius, even the ones below the link.
   if(sweep){
    const SkinRow *r=rows+(v->digit?283:(int)v->by);
    double a=p.x-r->x,b=p.y-r->y,d=p.z-r->z;
    radius=hi(radius,a*a+b*b+d*d);
   }
   if(p.z>=ceiling+2.5)continue;
   // The skull can move under a hand during a solver tick. Only its
   // global ceiling is conservative across passes.
   if(!head){
    double x=p.x-ox,y=p.y-oy;
    if(levels&&__builtin_fabs(turn)>.00001){
     double w=swivel[(int)lo(height-1,hi(0,y-top))],dx=x-314,dy=y-230;
     x+=w*((cs-1)*dx+sn*dy);y+=w*((cs-1)*dy-sn*dx);
    }
    x-=left;y-=top;
    if(x< -3||x>width+2||y< -3||y>height+2)continue;
    int h=(int)lo(height-1,hi(y,0)),w=(int)lo(width-1,hi(x,0));
    double z=peaks[(h>>2)*stride+(w>>2)];
    if(z<=-48)continue;
    if(levels&&breath>0)z+=breath*(1+.026*hi(0,z));
    // A projected map was captured in world space at a different
    // carrier origin. Match the JS subtraction and addition order.
    double high=projected?z-offset+oz+offset-160:z+oz;
    if(p.z>=high+2.5)continue;
   }
   out[5+retained++]=i;
  }
  if(below||p.z>ceiling-best)continue;
  double x=p.x-ox,y=p.y-oy,level;
  if(levels){
   if(!(y>=top-10&&y<top+height-1&&x>=left-10&&x<=left+width+10))continue;
   double w=swivel[(int)hi(0,y-top)];
   if(w&&__builtin_fabs(turn)>.00001){
    double dx=x-314,dy=y-230;
    x+=w*((cs-1)*dx+sn*dy);y+=w*((cs-1)*dy-sn*dx);
   }
   x-=left;y-=top;
   double z=contactLevel(grid,width,height,x,y,FABRIC);
   if(z<=-48)continue;
   level=z+oz+breath*levels[(int)y]*(full?.89+.0255*z:.95+.021*z);
  }else if(projected){
   double from=blend(za,zb,active[i].k);
   if(from<oz+bottom)continue;
   double z=contactLevel(grid,width,height,x-left,y-top,FABRIC);
   if(z<=-48)continue;
   level=z-160+oz;
   if(from<lo(oz,level-17))continue;
  }else{
   // The broad phase is only a hint. If an exact skin probe escaped
   // its predicted box, discard this tentative result and request a
   // complete chart. No impulses have been applied at this point.
   if(clip&&(x<clip[0]||x>clip[1]||y<clip[2]||y>clip[3])&&
      x>=-60&&x<60&&y>=-60&&y<60)return -2;
   level=head?contactLevel(grid,width,height,2*x-left,2*y-top,head==2&&v->digit?HAIR_TIP:HAIR)
             :contactLevel(grid,width,height,x-left,y-top,SURFACE);
   if(level<=-48)continue;
   level+=oz;
  }
  double gap=level-p.z;
  if(gap<=best)continue;
  best=gap;winner=i;out[0]=best;out[1]=p.x;out[2]=p.y;
 }
 out[3]=retained;out[4]=radius;
 return winner;
}
// A split torso can place several flat charts under a single hand.
// Pack only potentially winning probes and aperture candidates back
// into the shared scratch buffer. Curved walls stay in the JS solver.
// Keep the original probe order for ties and use double coordinates.
EXPORTED(armBands)
int armBands(double *out,const double *input,int count,const ArmProbe *probes,
             const SkinRow *rows,const float *placed,const double *matrix,int dir,
             const float *grid,int width,int height,double left,double top,
             const float *levels,const float *swivel,double turn,double cs,double sn,
             double breath,int full,double za,double zb,double ceiling,double best,
             const double *bands,int pieces,const double *ports,int holes){
 int retained=0;
 for(int i=0;i<count;i++,input+=3){
  const ArmProbe *v=probes+(int)input[0];
  ProbePoint p=armPoint(v,rows,placed,matrix,dir);
  if(p.z>ceiling-best)continue;
  double from=blend(za,zb,input[1]),gap=-__builtin_inf();
  int mask=0;
  for(int j=0;j<pieces;j++){
   const double *d=bands+5*j;
   if(from<d[2]||p.y<d[3]||p.y>d[4])continue;
   double x=p.x-d[0],y=p.y-d[1];
   if(y<top-10||y>=top+height-1||x<left-10||x>left+width+10)continue;
   double w=swivel[(int)hi(0,y-top)];
   if(w&&__builtin_fabs(turn)>.00001){
    double dx=x-314,dy=y-230;
    x+=w*((cs-1)*dx+sn*dy);y+=w*((cs-1)*dy-sn*dx);
   }
   x-=left;y-=top;
   double z=contactLevel(grid,width,height,x,y,FABRIC);
   if(z<=-48)continue;
   double level=z+d[2]+breath*levels[(int)y]*(full?.89+.0255*z:.95+.021*z);
   gap=hi(gap,level-p.z);
  }
  for(int j=0;j<holes;j++){
   const double *b=ports+6*j;
   if(p.x<b[0]||p.x>b[1]||p.y<b[2]||p.y>b[3])continue;
   if(p.z>=b[4]&&p.z<=b[5])mask|=1;
   if(from>=b[4]&&from<=b[5])mask|=2;
  }
  if(!mask){
   if(gap<=best)continue;
   best=gap;
  }
  double *q=out+6*retained++;
  q[0]=input[2];q[1]=p.x;q[2]=p.y;q[3]=p.z;q[4]=gap;q[5]=mask;
 }
 return retained;
}
// The tailored blocks share the same garment courses in every frame.
// All dynamic input comes from the current pressure curves and transported
// limb frames. The reference silhouette, cuts and regrowth stay in JS.
typedef struct {
 double x,y,z,c,s,cp,sp,ct,st,left,right,squeeze,sag;
} GarmentRow;
typedef struct {
 double y,breathing,pressure,turn,radius,sign,pad,fraction;
} Course;
typedef struct {
 double x,y,z,width,pelvis,weight;
} ClothAxes;

EXPORTED(dress)
void dress(float *out,int count,const Course *course,const ClothAxes *fit,const float *shape,
           const u8 *part,const u8 *driver,const float *relief,const float *girdle,
           const float *fan,const float *transport,const double *bridge,
           const GarmentRow *frames,int stride,const double *roots,
           const float *pads,int samples,double tc,double ts,double breath,
           int moving,double sx,double sy,double sz,int reuse,const u8 *owners,const double *offsets){
 double band=-1,st=0,ct=1,overhead=0,cx=0,cy=0,cz=0;
 int limb=0;
 for(int i=0;i<count;i++,course++,fit++,shape+=3,out+=3,relief+=3){
  double y=course->y;
  if(reuse&&y>=249)continue;
  int id=part[i],hint=driver[i];
  double x=(double)shape[0]-314,z=shape[2],a=course->breathing,t=course->turn;
  double sign=course->sign,u=course->pad;
  int l=(int)u;
  const float *d=pads+(sign<0?0:samples+1);
  double force=blend(d[l],d[l<samples?l+1:l],u-l)*course->radius;
  double w=x*(1+.005*breath*a)+sign*force*course->pressure;
  double X=314+w+(tc*w-ts*(y-230)-w)*t;
  double Y=(id==3?shape[1]:id>=5?y+shape[1]:y)+(ts*w+(tc-1)*(y-230))*t;
  double Z=z*(1+.021*breath*a)+breath*.95*a;
  if(id==3){
   double drift=lo(1.45,hi(-1.45,ts*5.7+sign*force*.22));
   X+=relief[0]*(drift+.21*sign*breath)+sign*relief[2]*.178*breath;
   Z+=breath*(relief[0]*.18+relief[1]*.47)-relief[0]*__builtin_fabs(drift)*.34;
  }
  if(y>237&&girdle[i]>0){
   double f=fit->pelvis,h=y-278,d=z+3;
   X+=f*(bridge[0]+bridge[1]*h+bridge[2]*d);
   Y+=f*(bridge[3]+bridge[4]*h+bridge[5]*d);
   Z+=f*(bridge[6]+bridge[7]*h+bridge[8]*d);
  }
  if(owners){
   const double *shift=offsets+3*owners[i];
   X+=shift[0];Y+=shift[1];Z+=shift[2];
  }else if(moving){X+=sx;Y+=sy;Z+=sz;}
  if(hint){
   const GarmentRow *r=frames+hint*stride+(int)y;
   const double *origin=roots+4*hint;
   if(hint!=limb||y!=band){
    limb=hint;band=y;
    double f=course->fraction;
    cx=blend(r->x,r[1].x,f);cy=blend(r->y,r[1].y,f);cz=blend(r->z,r[1].z,f);
    st=r->st;ct=r->ct;
    double turn=origin[3]*transport[i];
    if(__builtin_fabs(turn)>.00001){
     double c=hostCos(turn),s=hostSin(turn);
     st=r->st*c+r->ct*s;ct=r->ct*c-r->st*s;
    }
    overhead=hint<3?soft(.58,-.57,r->c*r->cp):0;
   }
   double push=(fit->x<0?r->left:r->right)*fit->width,pad=fit->x<0?-push:push;
   double lx=(fit->x+push)*(1+r->squeeze*.38);
   double lz=fit->z*(1-r->squeeze-.023*pad)+r->sag;
   double dx=lx*ct-lz*st,dz=lx*st+lz*ct;
   double tx=cx+r->c*dx+r->s*(r->sp*dz-r->cp*fit->y);
   double ty=cy+r->s*dx-r->c*(r->sp*dz-r->cp*fit->y);
   double tz=cz+r->cp*dz+r->sp*fit->y;
   double f=fit->weight,lift=overhead*girdle[i];
   if(lift>0)f-=f*(1-f)*.75*lift*unit(.71+z*.045);
   if(f>=.99999){X=tx;Y=ty;Z=tz;}
   else{
    double ux=X-origin[0],uy=Y-origin[1],uz=Z-origin[2];
    double vx=tx-origin[0],vy=ty-origin[1],vz=tz-origin[2];
    double ax=blend(ux,vx,f),ay=blend(uy,vy,f),az=blend(uz,vz,f);
    double size=blend(ux*ux+uy*uy+uz*uz,vx*vx+vy*vy+vz*vz,f);
    double scale=1+.76*lo(.49,hi(0,root(size/hi(.01,ax*ax+ay*ay+az*az))-1));
    X=origin[0]+ax*scale;Y=origin[1]+ay*scale;Z=origin[2]+az*scale;
   }
   if(lift>0){
    X+=sign*3.64*fan[i]*overhead;Y-=lift*4.58;
    Z+=lift*(z+2.2)*.048;
   }
  }
  out[0]=X;out[1]=Y;out[2]=Z;
 }
}

// Keep each canonical triangle in its bind bin, including its seam
// copies. Only the extents change while the skin is in motion.
EXPORTED(surfaceBounds)
void surfaceBounds(const float *pos,const u32 *vertices,const u32 *runs,
                   float *boxes,int count,u32 dirty){
 for(int i=0;i<count;i++,runs+=3,boxes+=6){
  if(!(runs[2]&dirty))continue;
  float x=__builtin_inff(),y=x,z=x,X=-x,Y=-x,Z=-x;
  for(u32 j=runs[0];j<runs[1];j++){
   const float *v=pos+vertices[j];
   x=v[0]<x?v[0]:x; X=v[0]>X?v[0]:X;
   y=v[1]<y?v[1]:y; Y=v[1]>Y?v[1]:Y;
   z=v[2]<z?v[2]:z; Z=v[2]>Z?v[2]:Z;
  }
  boxes[0]=x;boxes[1]=y;boxes[2]=z;
  boxes[3]=X;boxes[4]=Y;boxes[5]=Z;
 }
}

// The plain and curved sections share the same run list. Runs never
// cross a material boundary affecting compression or arm support.
__attribute__((import_module("surface"),import_name("rail")))
extern double railSupport(double,double);

static inline double floorPad(double z,double floor){
 double d=z-floor;
 return floor+.5*(d+__builtin_sqrt(d*d+.024))*(1.-.002/3.);
}

static inline double bedEdge(double x,double y){
 return hi(__builtin_fabs(x-314.)-102.,__builtin_fabs(y-303.)-296.);
}

// Transform upper and lower rigid rows after posing in the socket frame.
// Only use the more expensive original arc mapping on the few vertices
// near the discontinuity at the support boundary.
EXPORTED(carryRigid)
void carryRigid(float *p,float *n,const u32 *runs,int count,const double *b,
                int vertical,int curved,int bed,double floor){
 const double dx=b[0],dy=b[1],dz=b[2],base=b[3];
 const double ox=b[4],oy=b[5],oz=b[6];
 const double xx=b[7],xy=b[8],xz=b[9],yx=b[10],yy=b[11],yz=b[12],zx=b[13],zy=b[14],zz=b[15];
 for(int j=0;j<count;j+=3){
  int flags=runs[j+2];
  for(u32 k=runs[j];k<runs[j+1];k+=3){
   double x=p[k]-314.-dx,y=p[k+1]-dy-base,z=p[k+2]-dz;
   double px,py,h;
   if(vertical){
    px=p[k];py=oy+yy*y+yz*z;h=oz+zy*y+zz*z;
   }else{
    px=ox+xx*x+xy*y+xz*z;py=oy+yx*x+yy*y+yz*z;h=oz+zx*x+zy*y+zz*z;
   }
   if(h< -24.&&h> -91.-1e-8){
    double edge=bed?bedEdge(px,py):1780.;
    if(curved&&!vertical&&(__builtin_fabs(edge)<1e-8||h< -91.+1e-8)){
     double r=b[26]*x+b[27]*z,d=b[28]+(b[30]-1)*r+b[31]*y;
     double X=x+d*b[26],Y=b[29]+b[30]*y-b[31]*r-b[25],Z=z+d*b[27];
     px=314.+dx+b[16]*X+b[19]*Y+b[22]*Z;
     py=b[25]+dy+b[17]*X+b[20]*Y+b[23]*Z;
     h=dz+b[18]*X+b[21]*Y+b[24]*Z;
     if(bed)edge=bedEdge(px,py);
    }
    if(h< -24.&&h> -91.&&edge<0&&!(flags&2)){
     if(!(flags&1))h=-24.-4.5*hostTanh((-24.-h)/4.5);
     else if(h> -51.)h+=(-24.-5.*hostTanh((-24.-h)/5.)-h)*(soft(-51.,-32.,h)*soft(0.,-9.,edge));
    }
   }
   p[k]=px;p[k+1]=py;p[k+2]=h<floor+3.&&!(flags&2)?floorPad(h,floor):h;
   double a=n[k],c=n[k+1],e=n[k+2];
   if(vertical){
    n[k+1]=yy*c+yz*e;n[k+2]=zy*c+zz*e;
   }else{
    n[k]=xx*a+xy*c+xz*e;n[k+1]=yx*a+yy*c+yz*e;n[k+2]=zx*a+zy*c+zz*e;
   }
  }
 }
}


// The lookup table is arcAt()'s material frame at each of the 127
// stations. Keep the Float32 normal rounding before the carrier turn.
EXPORTED(carryCurve)
void carryCurve(float *p,float *n,const u32 *runs,int count,const double *b,
                const double *rows,int vertical,int bed,double floor){
 const double dx=b[0],dy=b[1],dz=b[2],cy=b[3];
 const double ox=314.+dx,oy=cy+dy,nx=b[4],nz=b[5];
 const double xx=b[6],xy=b[9],xz=b[12],yx=b[7],yy=b[10],yz=b[13],zx=b[8],zy=b[11],zz=b[14];
 for(int j=0;j<count;j+=3){
  int flags=runs[j+2];
  for(u32 k=runs[j];k<runs[j+1];k+=3){
   double y=p[k+1]-dy,z=p[k+2]-dz;
   const double *f=rows+630;
   double fy,fu,fv,fc,fs;
   if((flags&4)&&y>132.&&y<258.){
    double i=y-132.;int q=(int)i;double d=i-q;
    f=rows+5*q;
    fy=y;fu=f[1]+(f[6]-f[1])*d;fv=f[2]+(f[7]-f[2])*d;
    double a=f[3]+(f[8]-f[3])*d,c=f[4]+(f[9]-f[4])*d;
    double norm=1./__builtin_sqrt(a*a+c*c);
    fc=a*norm;fs=c*norm;
   }else{
    if((flags&4)&&y<=132.)f=rows;
    fy=f[0];fu=f[1];fv=f[2];fc=f[3];fs=f[4];
   }
   double Y=y-fy,u=n[k],v=n[k+1],w=n[k+2];
   if(vertical){
    double h=dz-fu+fc*z-fs*Y;
    if(h>=10||h< -91.000001){
     p[k+1]=dy+fv+fc*Y+fs*z;p[k+2]=h<floor+3.&&!(flags&2)?floorPad(h,floor):h;
     n[k+1]=fc*v+fs*w;n[k+2]=fc*w-fs*v;
     continue;
    }
   }
   double X=p[k]-314.-dx,r=nx*X+nz*z,delta=fu+(fc-1.)*r+fs*Y;
   double px=X+delta*nx,bend=fv+fc*Y-fs*r-cy,pz=z+delta*nz;
   double x=ox+xx*px+xy*bend+xz*pz,h=dz+zx*px+zy*bend+zz*pz;
   y=oy+yx*px+yy*bend+yz*pz;
   if(bed&&h< -24.&&h> -91.&&bedEdge(x,y)<0&&!(flags&2))h=-24.-4.5*hostTanh((-24.-h)/4.5);
   double radial=nx*u+nz*w,offset=(fc-1.)*radial+fs*v;
   double A=(float)(u+offset*nx),B=(float)(fc*v-fs*radial),C=(float)(w+offset*nz);
   double normalZ=zx*A+zy*B+zz*C;
   if(bed&&h<10&&h> -21&&(flags&8)&&__builtin_fabs(bedEdge(x,y))<14&&normalZ<.04){
    double load=railSupport(x,y)-1.2-h;
    if(load>0&&load<8)h+=load*soft(8,5.9,load)*soft(.04,-.28,normalZ);
   }
   p[k]=x;p[k+1]=y;p[k+2]=h<floor+3.&&!(flags&2)?floorPad(h,floor):h;
   n[k]=xx*A+xy*B+xz*C;n[k+1]=yx*A+yy*B+yz*C;n[k+2]=normalZ;
  }
 }
}

// Compress the rendered seat against load-bearing surfaces. The sheet
// sampler is shared with heels and fingers. Call it only inside the bed
// and close enough to touch even the highest point of the quilt.
__attribute__((import_module("surface"),import_name("sheet")))
extern double sheetZ(double,double);
static inline double contactRoom(double depth,double edge,double back){
 double room=lo(.85*edge,back);
 if(room>=1.16*depth)return depth;
 if(room<=.84*depth)return room;
 double d=1.16*depth-room;
 return depth-d*d/(.64*depth);
}
typedef struct {
 double x0,x1,y0,y1,z0,z1,cx,cy,hx,hy,xx,xy,yx,yy;
} Shelf;
EXPORTED(seat)
void seat(float *p,float *n,const u32 *rows,const float *material,int count,
          int skirt,int bed,double sheet,double floor,double high,const Shelf *table,int decks,
          int loaded,double sx,double sy,double *out){
 double low=__builtin_inf(),peak=0,side=0;
 int points=0;
 for(int j=0;j<count;j++){
  u32 i=rows[j];
  double z=p[i+2];
  if(loaded&&z<low&&material[j]<313&&material[j]>236){
   double x=p[i]-sx,y=p[i+1]-sy;
   if(x*x+y*y<43*43)low=z;
  }
  if(z>=high)continue;
  double x=p[i],y=p[i+1],level=floor,yield=.018;
  if(bed&&z>sheet-38&&z<sheet+2){
   double edge=lo(102-__builtin_fabs(x-314),296-__builtin_fabs(y-303));
   if(edge>0){
    double top=sheetZ(x,y);
    if(z<top){
     double depth=top-z,back=z-sheet+38;
     double rise=skirt?contactRoom(depth,edge,.45*back):depth*soft(0,lo(16,depth+.08),lo(edge,back));
     level=z+rise;yield=.64;
    }
   }
  }
  for(int h=0;h<decks;h++){
   const Shelf *v=table+h;
   if(v->z1<=level||z<=v->z0||z>=v->z1||x<v->x0||x>v->x1||y<v->y0||y>v->y1)continue;
   double u=x-v->cx,w=y-v->cy;
   double edge=lo(v->hx-__builtin_fabs(u*v->xx+w*v->xy),v->hy-__builtin_fabs(u*v->yx+w*v->yy));
   if(edge<=0)continue;
   double top=z+contactRoom(v->z1-z,edge,.9*(z-v->z0));
   if(top>level){level=top;yield=.068;}
  }
  double depth=level-z;
  if(depth<=0)continue;
  double indent=depth-yield*hostTanh(depth/yield);
  double nx=n[i],ny=n[i+1],nz=n[i+2];
  double slide=1.85*hostTanh(indent*.27)*soft(.18,-.35,nz)*soft(299,281,material[j]);
  p[i]=x+slide*nx;p[i+1]=y+slide*ny;p[i+2]=z+indent;
  double a=soft(0,3.6,indent)*soft(-.06,-.43,nz);
  if(a){
   double w=nz-.95*a,inv=1/root(nx*nx+ny*ny+w*w);
   n[i]=nx*inv;n[i+1]=ny*inv;n[i+2]=w*inv;
  }
  points++;peak=hi(peak,indent);side=hi(side,slide*slide*(nx*nx+ny*ny));
 }
 out[0]=points;out[1]=peak;out[2]=side;out[3]=low;
}

// Preserve face order and round the accumulator to Float32 after each
// addition. Vertices shared with the original scan own separate normals.
EXPORTED(panelNormals)
void panelNormals(const float *p,float *n,const u32 *faces,int length,u32 start){
 for(int j=0;j<length;j+=3){
  u32 a=3*faces[j],b=3*faces[j+1],c=3*faces[j+2];
  double ax=p[a],ay=p[a+1],az=p[a+2];
  double x=p[b]-ax,y=p[b+1]-ay,z=p[b+2]-az;
  double u=p[c]-ax,v=p[c+1]-ay,w=p[c+2]-az;
  double tx=y*w-z*v,ty=z*u-x*w,tz=x*v-y*u;
  if(a>=start)addNormal(n+a,tx,ty,tz);
  if(b>=start)addNormal(n+b,tx,ty,tz);
  if(c>=start)addNormal(n+c,tx,ty,tz);
 }
}

EXPORTED(normalizePanels)
void normalizePanels(float *n,u32 start,u32 end){
 for(u32 k=start;k<end;k+=3){
  double x=n[k],y=n[k+1],z=n[k+2],len=root(x*x+y*y+z*z);
  if(len<1e-6){n[k]=0;n[k+1]=0;n[k+2]=1;}
  else{n[k]=x/len;n[k+1]=y/len;n[k+2]=z/len;}
 }
}
#endif
