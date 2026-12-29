#pragma once
#include <v8.h>
#include <cmath>
#include <cstring>
#include <cstdint>
#include <algorithm>
#include <vector>
#include <string>
#include <memory>
#include <unordered_map>
namespace undy {
using Isolate=v8::Isolate;
using Val=v8::Local<v8::Value>;
using Obj=v8::Local<v8::Object>;
using Str=v8::Local<v8::String>;
using Info=const v8::FunctionCallbackInfo<v8::Value>&;
inline Str str(Isolate *i,const char *s,int n=-1) {
  return v8::String::NewFromUtf8(i,s,v8::NewStringType::kNormal,n).ToLocalChecked();
}
inline Str str(Isolate *i,const std::string &s) {return str(i,s.data(),int(s.size()));}
inline std::string utf(Isolate *i,Val arg){
  if (arg.IsEmpty()||arg->IsNullOrUndefined())return {};
  v8::String::Utf8Value t(i,arg); return *t?std::string(*t,t.length()):"";
}
inline Val get(Isolate* i,Obj o,const char *k){return o->Get(i->GetCurrentContext(),str(i,k)).FromMaybe<v8::Value>(v8::Undefined(i));}
inline void set(Isolate* i,Obj o,const char *k,Val v){o->Set(i->GetCurrentContext(),str(i,k),v).Check();}
inline intptr_t integer(Isolate *i, Val v){return v->IntegerValue(i->GetCurrentContext()).FromMaybe(0);}
inline double num(Isolate* i, Val v){return v->IsNumber()?v.As<v8::Number>()->Value():v->NumberValue(i->GetCurrentContext()).FromMaybe(0);}
inline double arg(Info a,int k,double fallback=0){return k<a.Length()&&!a[k]->IsNullOrUndefined()?num(a.GetIsolate(),a[k]):fallback;}
inline int iv(Info a,int k){return a[k]->Int32Value(a.GetIsolate()->GetCurrentContext()).FromMaybe(0);}
inline void fail(Isolate* i,const std::string &s){i->ThrowException(v8::Exception::Error(str(i,s)));}
inline void expose(Isolate*i,const char* name,v8::FunctionCallback fn,void *instance) {
 auto ctx=i->GetCurrentContext();
 set(i,ctx->Global(),name,v8::Function::New(ctx,fn,v8::External::New(i,instance)).ToLocalChecked());
}
template<class T> inline T& receiver(Info a) {return *static_cast<T*>(a.Data().As<v8::External>()->Value());}
struct Bytes {
 uint8_t *p=nullptr; size_t n=0; size_t step=1;
 Bytes()=default;
 Bytes(Val a){
  if(a->IsArrayBufferView()){
   auto view=a.As<v8::ArrayBufferView>(); auto b=view->Buffer();
   if(b->WasDetached())return;
   p=static_cast<uint8_t*>(b->Data())+view->ByteOffset(); n=view->ByteLength();
   if(a->IsTypedArray()&&a.As<v8::TypedArray>()->Length())step=n/a.As<v8::TypedArray>()->Length();
  }else if(a->IsArrayBuffer()){
   auto b=a.As<v8::ArrayBuffer>(); if(!b->WasDetached()){p=(uint8_t*)b->Data();n=b->ByteLength();}
  }
 }
 bool shift(size_t elements){if(elements>n/step)return false;p+=elements*step;n-=elements*step;return true;}
};
inline v8::Local<v8::ArrayBuffer> copy_buffer(Isolate *i,const uint8_t *ptr,size_t n){
 auto dest=v8::ArrayBuffer::New(i,n);if(n&&ptr)std::memcpy(dest->Data(),ptr,n);return dest;
}
}
