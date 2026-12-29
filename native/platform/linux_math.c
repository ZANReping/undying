/* Recent GNU libc defaults to GLIBC_2.38 versions of fmod. Keep the same
 * math semantics on x86-64 installations with older glibc (22.04 / Debian 12).
 * This also affects references inside the pinned V8 static archive. */
extern double compatible_fmod(double, double);
extern float compatible_fmodf(float, float);
__asm__(".symver compatible_fmod,fmod@GLIBC_2.2.5");
__asm__(".symver compatible_fmodf,fmodf@GLIBC_2.2.5");
double __wrap_fmod(double a, double b) { return compatible_fmod(a,b); }
float __wrap_fmodf(float a, float b) { return compatible_fmodf(a,b); }
