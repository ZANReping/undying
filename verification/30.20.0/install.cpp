#include "solver.h"
#include <node.h>
namespace v8::base::ieee754 {
double sin(double);
double cos(double);
double fdlibm_sin(double x) { return sin(x); }
double fdlibm_cos(double x) { return cos(x); }
}
NODE_MODULE_INIT() {
    install_solver(context->GetIsolate(),context);
}
