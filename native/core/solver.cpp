#ifndef NOMINMAX
#define NOMINMAX
#endif
#include "solver.h"
#include <cmath>
#include <algorithm>
#include <memory>
#include <cstdint>
#include <cstring>
#include <limits>
#include <type_traits>

#if defined(__ARM_NEON) || defined(__ARM_NEON__)
#include <arm_neon.h>
#elif defined(__SSE2__) || defined(_M_X64)
#include <emmintrin.h>
#endif

// The pinned V8 12.4.254.21 monoliths contain the same fdlibm entry points
// as JS Math. Using them here avoids crossing into JS for every vertex.
// Other V8 variants use public callbacks.
#if V8_MAJOR_VERSION == 12 && V8_MINOR_VERSION == 4 && V8_BUILD_NUMBER == 254 && V8_PATCH_LEVEL == 21 && !defined(SOLVER_MATH_CALLBACKS)
#define SOLVER_V8_MATH 1
namespace v8::base::ieee754 {
double fdlibm_sin(double);
double fdlibm_cos(double);
double tanh(double);
double atan2(double, double);
}
#endif

namespace {
using namespace v8;
using Args = FunctionCallbackInfo<Value>;
struct Bounds {};
struct PendingException {};
constexpr uint32_t heapBase = 66560;
constexpr uint32_t bodySize = 38u << 20;
constexpr uint32_t coatSize = 2u << 20;

// Validate the base once per argument. A per-element access then needs
// only one unsigned comparison, even for a malformed triangle index.
// Keep byte arithmetic within the pinned backing store. A zero offset
// remains the ABI sentinel for a missing optional chart.
template<class T> struct View {
private:
    uint8_t *ptr = nullptr;
    uint32_t count = 0;

public:
    View(std::nullptr_t) {}
    View(uint8_t *base, uint32_t offset, size_t bytes) {
        if (!offset) return;
        if (offset < heapBase || offset > bytes || offset % alignof(T) ||
            bytes > std::numeric_limits<uint32_t>::max()) throw Bounds{};
        ptr = base + offset;
        count = static_cast<uint32_t>((bytes - offset) / sizeof(T));
    }
    explicit operator bool() const { return ptr != nullptr; }
    View operator+(uint32_t i) const {
        auto next = *this;
        next += i;
        return next;
    }
    void operator+=(uint32_t i) {
        if (i > count) throw Bounds{};
        if (i) ptr += size_t(i) * sizeof(T);
        count -= i;
    }
    void operator++(int) { *this += 1; }
    T *checked(uint32_t i, size_t bytes = sizeof(T)) const {
        if (i >= count || bytes > size_t(count - i) * sizeof(T)) throw Bounds{};
        return reinterpret_cast<T *>(ptr + size_t(i) * sizeof(T));
    }
    T *range(uint64_t length) const {
        if (!ptr || length > count) throw Bounds{};
        return reinterpret_cast<T *>(ptr);
    }
    T &operator[](uint32_t i) const {
        if (i >= count) throw Bounds{};
        return *reinterpret_cast<T *>(ptr + size_t(i) * sizeof(T));
    }
    T *operator->() const {
        if (!count) throw Bounds{};
        return reinterpret_cast<T *>(ptr);
    }
};

inline int checkedIndex(double x) {
    if (!(x>=-2147483648. && x<2147483648.)) throw Bounds{};
    return static_cast<int>(x);
}

void clearBytes(View<float> dst, int, size_t bytes) {
    if (bytes) std::memset(dst.checked(0, bytes), 0, bytes);
}

// Ordered comparisons retain the first operand on ties (including signed
// zero) and unordered inputs, matching the pmin/pmax reduction in mesh-simd.
#if defined(__ARM_NEON) || defined(__ARM_NEON__)
using Float4 = float32x4_t;
inline Float4 splat(float x) { return vdupq_n_f32(x); }
inline Float4 load4(float *p) { return vld1q_f32(p); }
inline Float4 pmin(Float4 a, Float4 b) { return vbslq_f32(vcltq_f32(b, a), b, a); }
inline Float4 pmax(Float4 a, Float4 b) { return vbslq_f32(vcgtq_f32(b, a), b, a); }
#elif defined(__SSE2__) || defined(_M_X64)
using Float4 = __m128;
inline Float4 splat(float x) { return _mm_set1_ps(x); }
inline Float4 load4(float *p) { return _mm_loadu_ps(p); }
inline Float4 pmin(Float4 a, Float4 b) { return _mm_min_ps(b, a); }
inline Float4 pmax(Float4 a, Float4 b) { return _mm_max_ps(b, a); }
#else
struct Float4 { float lane[4]; };
inline Float4 splat(float x) { return {{x,x,x,x}}; }
inline Float4 load4(float *p) { Float4 v; std::memcpy(&v, p, 16); return v; }
inline Float4 pmin(Float4 a, Float4 b) {
    for (int i=0; i<3; ++i) if (b.lane[i]<a.lane[i]) a.lane[i]=b.lane[i];
    return a;
}
inline Float4 pmax(Float4 a, Float4 b) {
    for (int i=0; i<3; ++i) if (b.lane[i]>a.lane[i]) a.lane[i]=b.lane[i];
    return a;
}
#endif
inline void storeXYZ(float *p, Float4 v) { std::memcpy(p, &v, 3*sizeof(float)); }

struct Pool {
    Isolate *isolate;
    Local<Context> context;
    Local<Array> data;
    void set(Local<Object> obj, const char *name, Local<Value> value) {
        auto key = String::NewFromUtf8(isolate, name, NewStringType::kInternalized).ToLocalChecked();
        if (!obj->CreateDataProperty(context,key,value).FromMaybe(false)) throw PendingException{};
    }
    void add(Local<Object> obj, const char *name, int arity, FunctionCallback cb) {
        Local<Function> fn;
        if (!Function::New(context,cb,data,arity,ConstructorBehavior::kThrow).ToLocal(&fn))
            throw PendingException{};
        set(obj,name,fn);
    }
};

#include "mattress.inc"

// Function data holds a private array of V8 references per avatar. There
// are no persistent handles or static pool pointers. Pin the allocation for
// the duration of a call, including across nested surface queries and GC.
struct Call {
    const Args &info;
    Isolate *isolate;
    Local<Context> context;
    Local<Array> data;
    std::shared_ptr<BackingStore> store;
    Local<Function> functions[8];
    explicit Call(const Args &args) :
        info(args), isolate(args.GetIsolate()), context(isolate->GetCurrentContext()),
        data(args.Data().As<Array>()) {
        auto buffer = get(0).As<ArrayBuffer>();
        if (buffer->WasDetached()) throw Bounds{};
        store = buffer->GetBackingStore();
    }
    Local<Value> get(unsigned index) {
        Local<Value> value;
        if (!data->Get(context,index).ToLocal(&value)) throw PendingException{};
        return value;
    }
    template<class T> T number(int index) const {
        if (!info[index]->IsNumber()) throw Bounds{};
        double d = info[index].As<Number>()->Value();
        if constexpr (std::is_integral_v<T>) {
            if (!(d >= std::numeric_limits<T>::lowest() && d <= std::numeric_limits<T>::max()))
                throw Bounds{};
        }
        return static_cast<T>(d);
    }
    template<class T> View<T> view(int index) const {
        return {static_cast<uint8_t *>(store->Data()), number<uint32_t>(index), store->ByteLength()};
    }
    template<unsigned index, class... Values> double host(Values... values) {
        if (functions[index].IsEmpty()) functions[index]=get(index).As<Function>();
        HandleScope scope(isolate);
        Local<Value> argv[] = { Number::New(isolate,values)... };
        Local<Value> result;
        if (!functions[index]->Call(context,Undefined(isolate),sizeof...(values),argv).ToLocal(&result))
            throw PendingException{};
        if (!result->IsNumber()) throw Bounds{};
        return result.As<Number>()->Value();
    }
#ifdef SOLVER_V8_MATH
    double hostTanh(double x) { return v8::base::ieee754::tanh(x); }
    double hostSin(double x) { return v8::base::ieee754::fdlibm_sin(x); }
    double hostCos(double x) { return v8::base::ieee754::fdlibm_cos(x); }
    double hostAtan2(double y,double x) { return v8::base::ieee754::atan2(y,x); }
#else
    double hostTanh(double x) { return host<1>(x); }
    double hostSin(double x) { return host<2>(x); }
    double hostCos(double x) { return host<3>(x); }
    double hostAtan2(double y,double x) { return host<4>(y,x); }
#endif
    Mattress mattress;
    template<unsigned fallback> double sample(double x,double y) {
        if (!mattress.queried) mattress.query(context,get(8));
        return mattress.pos ? mattress.sample(x,y) : host<fallback>(x,y);
    }
    double hostBed(double x,double y) { return sample<5>(x,y); }
    double railSupport(double x,double y) { return host<6>(x,y); }
    double sheetZ(double x,double y) { return sample<7>(x,y); }
};

void fail(Isolate *isolate) {
    isolate->ThrowException(Exception::RangeError(String::NewFromUtf8Literal(
        isolate,"Invalid native mesh buffer, index or argument")));
}

template<class Kernel, class FunctionBody>
void invoke(const Args &info, FunctionBody run) {
    try {
        Kernel call(info);
        if constexpr (std::is_void_v<decltype(run(call))>) run(call);
        else info.GetReturnValue().Set(run(call));
    } catch (PendingException &) {
        // The V8 callback has already thrown.
    } catch (...) { fail(info.GetIsolate()); }
}

#include "generated.inc"
#include "hands.inc"
#include "contacts.inc"
#include "surfaces.inc"
#include "shadow.inc"
#include "shoulders.inc"
#include "fabric.inc"
#include "hair.inc"

void createPool(const Args &args) {
    auto isolate = args.GetIsolate();
    try {
        bool coat = args[0]->IsTrue();
        auto buffer = ArrayBuffer::New(isolate,coat ? coatSize : bodySize);
        Local<Value> values[9] = {buffer};
        values[8]=args[8];
        if (!coat) for (int i=1; i<8; ++i) {
            if (!args[i]->IsFunction()) throw Bounds{};
            values[i]=args[i];
        }
        Pool pool{isolate,isolate->GetCurrentContext(),Array::New(isolate,values,coat ? 1 : 9)};
        auto exports = Object::New(isolate);
        auto memory = Object::New(isolate);
        auto heap = Object::New(isolate);
        pool.set(heap,"value",Integer::NewFromUnsigned(isolate,heapBase));
        pool.set(exports,"__heap_base",heap);
        pool.set(memory,"buffer",buffer);
        pool.set(exports,"memory",memory);
        if (coat) Coat::bind(pool,exports);
        else {
            Kernels::bind(pool,exports);
            HandKernels::bind(pool,exports);
            auto vector = Object::New(isolate);
            Simd::bind(pool,vector);
            pool.set(exports,"vector",vector);
        }
        args.GetReturnValue().Set(exports);
    } catch (PendingException &) {
    } catch (...) { fail(isolate); }
}
} // namespace

void install_solver(v8::Isolate *isolate, v8::Local<v8::Context> context) {
    v8::HandleScope scope(isolate);
    auto add = [&](const char *name,v8::FunctionCallback callback) {
        auto fn = v8::Function::New(context,callback).ToLocalChecked();
        auto key=v8::String::NewFromUtf8(isolate,name).ToLocalChecked();
        fn->SetName(key);
        context->Global()->CreateDataProperty(context,key,fn).Check();
    };
    add("__capsulePair",contacts::solve);
    add("__surfaceNormals",surfaces::normals);
    add("__shadowMask",shadows::cast);
    add("__shadowPixels",shadows::filter);
    add("__foldKnee",surfaces::fold);
    add("__fabricPanel",fabric::panel);
    add("__poseGarment",fabric::garment);
#ifdef SOLVER_V8_MATH
    add("__poseShoulder",shoulders::pose);
#endif
    add("__strandPose",strands::pose);
    add("__scalpShade",strands::shade);
    add("__meshPool",createPool);
}
