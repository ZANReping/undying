#include "canvas.hpp"
#include <plutovg.h>
#include <climits>
#include <utility>
#if __has_include(<godot_cpp/classes/image.hpp>) && !defined(UNDY_CANVAS_STANDALONE)
#include <godot_cpp/classes/image.hpp>
#define UNDY_CANVAS_WEBP
#endif

namespace undy {
namespace {
using Matrix = plutovg_matrix_t;
using Point = plutovg_point_t;
using Color = plutovg_color_t;
using Surface = plutovg_surface_t;
using Canvas = plutovg_canvas_t;
using Path = plutovg_path_t;

bool extent(int w, int h) {
    return w>0 && h>0 && w<=16384 && h<=16384 && int64_t(w)*h<=64*1024*1024;
}

Surface *decode(Bytes bytes) {
    if(!bytes.p || !bytes.n || bytes.n>INT_MAX) return nullptr;
#ifdef UNDY_CANVAS_WEBP
    if(bytes.n>=12 && !std::memcmp(bytes.p,"RIFF",4) && !std::memcmp(bytes.p+8,"WEBP",4)) {
        godot::PackedByteArray data;
        data.resize(bytes.n);
        std::memcpy(data.ptrw(),bytes.p,bytes.n);
        godot::Ref<godot::Image> image;
        image.instantiate();
        if(image->load_webp_from_buffer(data)!=godot::OK) return nullptr;
        int w=image->get_width(), h=image->get_height();
        if(!extent(w,h)) return nullptr;
        image->convert(godot::Image::FORMAT_RGBA8);
        auto rgba=image->get_data();
        Surface *s=plutovg_surface_create(w,h);
        if(s) plutovg_convert_rgba_to_argb(plutovg_surface_get_data(s),rgba.ptr(),w,h,w*4);
        return s;
    }
#endif
    return plutovg_surface_load_from_image_data(bytes.p,int(bytes.n));
}

Color parse(Isolate *i,Val value) {
    Color result{0,0,0,1};
    std::string s=utf(i,value);
    if(!plutovg_color_parse(&result,s.data(),int(s.size()))) result={0,0,0,1};
    return result;
}

// The current path is independent of the paint state. Keep it in device
// coordinates so a transform between two segments never moves the first.
Point map(const Matrix &m,float x,float y) {
    return {m.a*x+m.c*y+m.e,m.b*x+m.d*y+m.f};
}
void ellipse(Path *path,const Matrix &m,float x,float y,float rx,float ry,
             float rotation,float from,float to,bool ccw) {
    constexpr float tau=6.283185307179586f;
    float delta=to-from;
    if(!std::isfinite(delta))return;
    if(delta>=tau&&!ccw)delta=tau;
    else if(delta<=-tau&&ccw)delta=-tau;
    else {
        delta=std::fmod(delta,tau);
        if(ccw&&delta>0)delta-=tau;
        if(!ccw&&delta<0)delta+=tau;
    }
    const float c=std::cos(rotation),s=std::sin(rotation);
    auto at=[&](float a,float t) {
        float u=rx*(std::cos(a)-t*std::sin(a)),v=ry*(std::sin(a)+t*std::cos(a));
        return map(m,x+c*u-s*v,y+s*u+c*v);
    };
    auto p=at(from,0);
    const plutovg_path_element_t *elements=nullptr;
    if(plutovg_path_get_elements(path,&elements))plutovg_path_line_to(path,p.x,p.y);
    else plutovg_path_move_to(path,p.x,p.y);
    int n=int(std::ceil(std::abs(delta)*4/tau));
    if(n<=0)return;
    float step=delta/n, k=4.f/3*std::tan(step/4);
    for(int j=0;j<n;++j){
        auto a=at(from,k);from+=step;
        auto b=at(from,-k),d=at(from,0);
        plutovg_path_cubic_to(path,a.x,a.y,b.x,b.y,d.x,d.y);
    }
}

// Canvas read/write ignores transform, clip and global alpha. Handle partial
// rectangles row by row because the source and destination strides can differ.
void pixels(Info a,Surface *s,bool put) {
    const int x=iv(a,2),y=iv(a,3),w=iv(a,4),h=iv(a,5);
    if(!extent(w,h))return fail(a.GetIsolate(),"Invalid pixel dimensions");
    const size_t bytes=size_t(w)*h*4;
    uint8_t *base;
    if(put){
        Bytes input(a[6]);
        if(!input.p||input.n<bytes)return fail(a.GetIsolate(),"Incomplete pixel data");
        base=input.p;
    }else{
        auto out=v8::ArrayBuffer::New(a.GetIsolate(),bytes);
        a.GetReturnValue().Set(v8::Uint8Array::New(out,0,bytes));
        base=static_cast<uint8_t*>(out->Data());
    }
    int W=plutovg_surface_get_width(s),H=plutovg_surface_get_height(s);
    if(x>=W||y>=H||x<=-w||y<=-h)return;
    int x0=std::max(0,-x),y0=std::max(0,-y),x1=std::min(W-x,w),y1=std::min(H-y,h);
    auto screen=plutovg_surface_get_data(s);
    for(int j=y0;j<y1;++j){
        uint8_t *rgba=base+4*(j*w+x0),*argb=screen+4*((y+j)*W+x+x0);
        if(put)plutovg_convert_rgba_to_argb(argb,rgba,x1-x0,1,w*4);
        else plutovg_convert_argb_to_rgba(rgba,argb,x1-x0,1,w*4);
    }
}
}

struct CanvasLibrary::Storage {
    struct Layer {
        Storage *owner;
        int id;
        v8::Global<v8::Object> ref;
        Path *path=plutovg_path_create();
        Surface *image=nullptr;
        Canvas *ctx=nullptr;
        int64_t bytes=0;
        Layer(Storage *o,int key,Obj obj):owner(o),id(key),ref(o->isolate,obj){
            ref.SetWeak(this,collect,v8::WeakCallbackType::kParameter);
        }
        static void collect(const v8::WeakCallbackInfo<Layer> &cb){
            auto l=cb.GetParameter();
            l->ref.Reset();
            // Do not call V8 allocation APIs from the first pass callback.
            l->owner->pending-=l->bytes;
            int key=l->id;
            l->owner->layers.erase(key);
        }
        void reset(){
            if(ctx)plutovg_canvas_destroy(ctx);
            if(image)plutovg_surface_destroy(image);
            ctx=nullptr;image=nullptr;
            plutovg_path_reset(path);
        }
        ~Layer(){reset();plutovg_path_destroy(path);}
        void replace(Surface *src) {
            reset();image=src;
            if(src)ctx=plutovg_canvas_create(src);
            const int64_t n=src?int64_t(plutovg_surface_get_width(src))*plutovg_surface_get_height(src)*4:0;
            owner->pending+=n-bytes;
            bytes=n;
            owner->syncMemory();
        }
    };
    Isolate *isolate;
    int serial=0;
    int64_t pending=0;
    std::unordered_map<int,std::unique_ptr<Layer>> layers;
    std::vector<uint8_t> fontData;
    plutovg_font_face_t *font=nullptr;
    explicit Storage(Isolate *i):isolate(i){}
    ~Storage(){
        for(auto &entry:layers)pending-=entry.second->bytes;
        layers.clear();
        syncMemory();
        if(font)plutovg_font_face_destroy(font);
    }
    void syncMemory(){
        const auto change=std::exchange(pending,int64_t(0));
        if(change)isolate->AdjustAmountOfExternalAllocatedMemory(change);
    }
    Layer *layer(Val value){
        if(!value->IsObject())return nullptr;
        int key=int(integer(isolate,get(isolate,value.As<v8::Object>(),"_handle")));
        auto it=layers.find(key);
        return it==layers.end()?nullptr:it->second.get();
    }
    void command(Info a);
    void style(Info a,Canvas *c);
    void drawText(Info a,Canvas *c);
};

void CanvasLibrary::Storage::style(Info a,Canvas *c) {
    if(a[2]->IsString()){
        auto color=parse(isolate,a[2]);
        plutovg_canvas_set_color(c,&color);
        return;
    }
    if(!a[2]->IsObject())return;
    auto obj=a[2].As<v8::Object>();
    auto texture=layer(get(isolate,obj,"image"));
    if(texture&&texture->image){
        auto type=get(isolate,obj,"repeat")->IsTrue()?PLUTOVG_TEXTURE_TYPE_TILED:PLUTOVG_TEXTURE_TYPE_PLAIN;
        plutovg_canvas_set_texture(c,texture->image,type,1,nullptr);
        return;
    }
    auto coords=get(isolate,obj,"coords"),data=get(isolate,obj,"stops");
    if(!coords->IsArray()||!data->IsArray())return;
    auto points=coords.As<v8::Array>(),stops=data.As<v8::Array>();
    auto ctx=isolate->GetCurrentContext();
    float p[6]={};
    for(unsigned j=0;j<points->Length()&&j<6;++j)p[j]=float(num(isolate,points->Get(ctx,j).ToLocalChecked()));
    std::vector<plutovg_gradient_stop_t> colors;
    for(unsigned j=0;j+1<stops->Length();j+=2){
        float offset=float(num(isolate,stops->Get(ctx,j).ToLocalChecked()));
        colors.push_back({offset,parse(isolate,stops->Get(ctx,j+1).ToLocalChecked())});
    }
    std::stable_sort(colors.begin(),colors.end(),[](const auto&a,const auto&b){return a.offset<b.offset;});
    if(colors.empty())plutovg_canvas_set_rgba(c,0,0,0,0);
    else if(colors.size()==1)plutovg_canvas_set_color(c,&colors.front().color);
    else if(points->Length()==4)plutovg_canvas_set_linear_gradient(c,p[0],p[1],p[2],p[3],
        PLUTOVG_SPREAD_METHOD_PAD,colors.data(),int(colors.size()),nullptr);
    else plutovg_canvas_set_radial_gradient(c,p[3],p[4],p[5],p[0],p[1],p[2],
        PLUTOVG_SPREAD_METHOD_PAD,colors.data(),int(colors.size()),nullptr);
}

void CanvasLibrary::Storage::drawText(Info a,Canvas *c) {
    if(!font)return;
    auto value=utf(isolate,a[2]);
    const int size=int(value.size()),mode=iv(a,3);
    float x=float(arg(a,4)),y=float(arg(a,5)),px=float(arg(a,6)),limit=float(arg(a,7));
    auto align=utf(isolate,a[8]),baseline=utf(isolate,a[9]);
    plutovg_canvas_set_font(c,font,px);
    const auto encoding=PLUTOVG_TEXT_ENCODING_UTF8;
    float w=plutovg_canvas_text_extents(c,value.data(),size,encoding,nullptr);
    a.GetReturnValue().Set(w);
    if(!mode||w<=0)return;
    float top=0,bottom=0;
    plutovg_canvas_font_metrics(c,&top,&bottom,nullptr,nullptr);
    if(baseline=="middle")y+=(top+bottom)*.5f;
    if(baseline=="top"||baseline=="hanging")y+=top;
    if(baseline=="bottom")y+=bottom;
    plutovg_canvas_save(c);
    plutovg_canvas_translate(c,x,y);
    if(limit>0&&w>limit)plutovg_canvas_scale(c,limit/w,1);
    float start=align=="center"?-w*.5f:(align=="right"||align=="end")?-w:0;
    plutovg_canvas_add_text(c,value.data(),size,encoding,start,0);
    if(mode==2)plutovg_canvas_stroke(c);
    else{
        if(a[10]->IsTrue()){
            plutovg_canvas_set_line_width(c,px*.025f);
            plutovg_canvas_stroke_preserve(c);
        }
        plutovg_canvas_fill(c);
    }
    plutovg_canvas_restore(c);
}

void CanvasLibrary::Storage::command(Info a) {
    auto op=utf(isolate,a[1]);
    if(op=="new"){
        if(!a[0]->IsObject())return;
        int key=++serial;
        layers.emplace(key,std::make_unique<Layer>(this,key,a[0].As<v8::Object>()));
        a.GetReturnValue().Set(key);
        return;
    }
    if(op=="font"){
        Bytes b(a[2]);
        if(!font&&b.n&&b.n<=INT_MAX) {
            fontData.assign(b.p,b.p+b.n);
            font=plutovg_font_face_load_from_data(fontData.data(),unsigned(b.n),0,nullptr,nullptr);
        }
        a.GetReturnValue().Set(font!=nullptr);
        return;
    }
    auto l=layer(a[0]);
    if(!l)return fail(isolate,"Unknown canvas");
    if(op=="size"){
        int w=iv(a,2),h=iv(a,3);
        if(!extent(w,h))return fail(isolate,"Invalid canvas size");
        auto s=plutovg_surface_create(w,h);
        if(!s)return fail(isolate,"Canvas allocation failed");
        l->replace(s);return;
    }
    if(op=="decode"){
        Surface *s=decode(Bytes(a[2]));
        l->replace(s);
        if(!s)return;
        int w=plutovg_surface_get_width(s),h=plutovg_surface_get_height(s);
        a.GetReturnValue().Set(w*32768+h);
        return;
    }
    if(op=="release"){l->replace(nullptr);return;}
    if(op=="svg"){
        auto d=utf(isolate,a[2]);
        plutovg_path_parse(l->path,d.data(),int(d.size()));
        return;
    }
    if(op=="read"||op=="write"){
        if(l->image)pixels(a,l->image,op=="write");
        return;
    }
    auto c=l->ctx;
    auto path=l->path;
    Matrix m{1,0,0,1,0,0};
    if(c)plutovg_canvas_get_matrix(c,&m);
    auto v=[&](int j){return float(arg(a,j+2));};
    auto xy=[&](int j){return map(m,v(j),v(j+1));};
    if(op=="begin")plutovg_path_reset(path);
    else if(op=="close")plutovg_path_close(path);
    else if(op=="move"){auto p=xy(0);plutovg_path_move_to(path,p.x,p.y);}
    else if(op=="line"){auto p=xy(0);plutovg_path_line_to(path,p.x,p.y);}
    else if(op=="quad"){
        auto p=xy(0),q=xy(2);
        plutovg_path_quad_to(path,p.x,p.y,q.x,q.y);
    }else if(op=="cubic"){
        auto p=xy(0),q=xy(2),r=xy(4);
        plutovg_path_cubic_to(path,p.x,p.y,q.x,q.y,r.x,r.y);
    }else if(op=="ellipse")ellipse(path,m,v(0),v(1),v(2),v(3),v(4),v(5),v(6),a[9]->IsTrue());
    else if(op=="rect"){
        auto p=xy(0),q=map(m,v(0)+v(2),v(1)),r=map(m,v(0)+v(2),v(1)+v(3)),t=map(m,v(0),v(1)+v(3));
        plutovg_path_move_to(path,p.x,p.y);plutovg_path_line_to(path,q.x,q.y);
        plutovg_path_line_to(path,r.x,r.y);plutovg_path_line_to(path,t.x,t.y);plutovg_path_close(path);
    }else if(op=="add"){
        auto other=layer(a[2]);if(other&&other!=l)plutovg_path_add_path(path,other->path,&m);
    }else if(!c)return;
    else if(op=="save")plutovg_canvas_save(c);
    else if(op=="restore")plutovg_canvas_restore(c);
    else if(op=="set"||op=="transform"){
        Matrix matrix={v(0),v(1),v(2),v(3),v(4),v(5)};
        if(op=="set")plutovg_canvas_set_matrix(c,&matrix);
        else plutovg_canvas_transform(c,&matrix);
    }else if(op=="translate")plutovg_canvas_translate(c,v(0),v(1));
    else if(op=="rotate")plutovg_canvas_rotate(c,v(0));
    else if(op=="scale")plutovg_canvas_scale(c,v(0),v(1));
    else if(op=="style")style(a,c);
    else if(op=="alpha")plutovg_canvas_set_opacity(c,v(0));
    else if(op=="width")plutovg_canvas_set_line_width(c,v(0));
    else if(op=="cap")plutovg_canvas_set_line_cap(c,plutovg_line_cap_t(std::clamp(iv(a,2),0,2)));
    else if(op=="join")plutovg_canvas_set_line_join(c,plutovg_line_join_t(std::clamp(iv(a,2),0,2)));
    else if(op=="miter")plutovg_canvas_set_miter_limit(c,v(0));
    else if(op=="dash"){
        std::vector<float> dashes;
        for(int j=0;j<a.Length()-3;++j)dashes.push_back(v(j+1));
        plutovg_canvas_set_dash(c,v(0),dashes.data(),int(dashes.size()));
    }else if(op=="composite")plutovg_canvas_set_operator(c,plutovg_operator_t(std::clamp(iv(a,2),0,11)));
    else if(op=="text")drawText(a,c);
    else if(op=="clear"){
        plutovg_canvas_save(c);
        plutovg_canvas_set_operator(c,PLUTOVG_OPERATOR_CLEAR);
        plutovg_canvas_set_rgba(c,0,0,0,1);
        plutovg_canvas_set_opacity(c,1);
        plutovg_canvas_fill_rect(c,v(0),v(1),v(2),v(3));
        plutovg_canvas_restore(c);
    }else if(op=="box")plutovg_canvas_fill_rect(c,v(0),v(1),v(2),v(3));
    else if(op=="border")plutovg_canvas_stroke_rect(c,v(0),v(1),v(2),v(3));
    else if(op=="blit"){
        auto source=layer(a[2]);
        if(!source||!source->image||!v(3)||!v(4)||!v(7)||!v(8))return;
        float x=v(5),y=v(6),w=v(7),h=v(8),sx=w/v(3),sy=h/v(4);
        Matrix texture={sx,0,0,sy,x-v(1)*sx,y-v(2)*sy};
        auto src=source->image;
        // A self-copy must read the original frame, including overlapping pixels.
        if(src==l->image){
            int W=plutovg_surface_get_width(src),H=plutovg_surface_get_height(src);
            src=plutovg_surface_create(W,H);
            if(!src)return;
            std::memcpy(plutovg_surface_get_data(src),plutovg_surface_get_data(l->image),W*H*4);
        }
        plutovg_canvas_save(c);
        plutovg_canvas_set_texture(c,src,PLUTOVG_TEXTURE_TYPE_PLAIN,1,&texture);
        plutovg_canvas_fill_rect(c,x,y,w,h);
        plutovg_canvas_restore(c);
        if(src!=source->image)plutovg_surface_destroy(src);
    }else if(op=="stroke"||op=="fill"||op=="clip"){
        auto other=layer(a[2]);
        plutovg_canvas_new_path(c);
        if(other)plutovg_canvas_add_path(c,other->path);
        else{
            Matrix inv;
            if(!plutovg_matrix_invert(&m,&inv))return;
            plutovg_path_add_path(plutovg_canvas_get_path(c),path,&inv);
        }
        plutovg_canvas_set_fill_rule(c,a[3]->IsTrue()?PLUTOVG_FILL_RULE_EVEN_ODD:PLUTOVG_FILL_RULE_NON_ZERO);
        if(op=="stroke")plutovg_canvas_stroke(c);
        else if(op=="fill")plutovg_canvas_fill(c);
        else plutovg_canvas_clip(c);
    }
}

void CanvasLibrary::install(v8::Isolate *i) {
    shutdown();
    data=new Storage(i);
    expose(i,"__canvas",[](Info args){receiver<Storage>(args).command(args);},data);
}
void CanvasLibrary::shutdown(){delete data;data=nullptr;}
}
