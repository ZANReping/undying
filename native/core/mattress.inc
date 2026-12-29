// Same chart and b-d diagonal as fixtures.sheetHeight in ward.js. Keep the
// current mesh alive only during a synchronous batch. Fixtures can be
// replaced, removed, or supplied by a test between any two invocations.
struct Mattress {
    std::shared_ptr<BackingStore> store;
    const float *pos=nullptr;
    double mattressTop=0, sheetZ=0;
    bool queried=false;

    void query(Local<Context> context,Local<Value> provider) {
        queried=true;
        if (!provider->IsFunction()) return;
        auto isolate=context->GetIsolate();
        HandleScope scope(isolate);
        Local<Value> chart;
        if (!provider.As<Function>()->Call(context,Undefined(isolate),0,nullptr).ToLocal(&chart))
            throw PendingException{};
        if (!chart->IsArray()) return;
        Local<Value> data, base, height;
        auto array=chart.As<Array>();
        if (!array->Get(context,0).ToLocal(&data) || !array->Get(context,1).ToLocal(&base) ||
            !array->Get(context,2).ToLocal(&height)) throw PendingException{};
        if (!data->IsFloat32Array() || !base->IsNumber() || !height->IsNumber()) return;
        auto view=data.As<Float32Array>();
        if (view->Length()!=45*99*3) return;
        auto buffer=view->Buffer();
        if (buffer->WasDetached() || buffer->IsSharedArrayBuffer()) return;
        store=buffer->GetBackingStore();
        pos=reinterpret_cast<float*>(static_cast<uint8_t*>(store->Data())+view->ByteOffset());
        mattressTop=base.As<Number>()->Value();
        sheetZ=height.As<Number>()->Value();
    }

    double sample(double x,double y) const {
        if (!(std::isfinite(x) && std::isfinite(y))) throw Bounds{};
        double edge=std::max(std::fabs(x-314)-88.5,std::fabs(y-303)-282.5);
        if (edge>0) return mattressTop-14+std::sqrt(std::max(0.,196-edge*edge));
        double u=(x-225)*44/178, v=(586-y)*98/566;
        int col=std::clamp(static_cast<int>(std::floor(u)),0,43);
        int row=std::clamp(static_cast<int>(std::floor(v)),0,97);
        double fx=u-col,fy=v-row;
        const float *p=pos+3*(row*45+col)+2;
        double z=fx+fy<1 ? p[0]*(1-fx-fy)+p[3]*fx+p[135]*fy
                         : p[138]*(fx+fy-1)+p[135]*(1-fx)+p[3]*(1-fy);
        return std::max(mattressTop,z+sheetZ);
    }
};
