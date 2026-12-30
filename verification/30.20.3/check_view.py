"""Run a standalone boundary test on the actual native View<T> implementation.
Usage: python3 check_view.py PATH_TO_GAME   (GCC, Linux x86-64)
"""
import os,subprocess,sys,tempfile
from pathlib import Path
source=(Path(sys.argv[1])/'native/core/solver.cpp').read_text()
span=source[source.index('struct Bounds'):source.index('inline int checkedIndex')]
test=r'''
#include <cassert>
#include <cstdint>
#include <cstddef>
#include <cstdio>
#include <limits>
#include <vector>
''' + span + r'''
struct Row { double xyz[7]; };
static unsigned checks=0;
template<class F> void expect(bool valid, F action){
    ++checks;
    bool caught=false;
    try {action();} catch(Bounds&) {caught=true;}
    assert(caught!=valid);
}
template<class T> void test(){
    constexpr uint32_t a=heapBase;
    constexpr uint32_t max=std::numeric_limits<uint32_t>::max();
    std::vector<uint64_t> data(a/8+1024);
    auto *base=reinterpret_cast<uint8_t *>(data.data());
    for(uint32_t length: {0u,1u,2u,4u,7u,8u,12u,19u,27u,40u,56u,64u,89u,120u,512u,4096u}){
        uint32_t bytes=a+length;
        for(uint32_t offset:{0u,1u,a-1,a,a+1,a+4,a+8,a+16,bytes,bytes+1,max}){
            bool valid=!offset || (offset>=a&&offset<=bytes&&offset%alignof(T)==0);
            expect(valid,[&]{
                View<T> v(base,offset,bytes);
                assert(bool(v)==(offset!=0));
            });
            if(!valid)continue;
            View<T> v(base,offset,bytes);
            uint32_t total=offset?(bytes-offset)/sizeof(T):0u;
            for(uint32_t i:{0u,1u,total/2,total-1,total,total+1,0x80000000u,max}){
                expect(i<=total&&offset,[&]{
                    assert(reinterpret_cast<uint8_t *>(v.range(i))==base+offset);
                });
                expect(i<=total,[&]{
                    auto s=v+i;
                    assert(bool(s)==bool(v));
                });
                if(i>total)continue;
                auto s=v+i;
                auto pos=offset+uint64_t(i)*sizeof(T);
                expect(i<total,[&]{assert(reinterpret_cast<uint8_t *>(s.operator->())==base+pos);});
                uint32_t size=total-i;
                for(uint32_t j:{0u,1u,size/2,size-1,size,size+1,max}){
                    bool available=j<size;
                    expect(available,[&]{assert(reinterpret_cast<uint8_t *>(&s[j])==base+pos+uint64_t(j)*sizeof(T));});
                    for(size_t words:{size_t(1),size_t(3),size_t(4),size_t(8),size_t(max)}){
                        expect(available && uint64_t(j)+words<=size,[&]{
                            auto p=s.checked(j,words*sizeof(T));
                            assert(reinterpret_cast<uint8_t *>(p)==base+pos+uint64_t(j)*sizeof(T));
                        });
                    }
                }
                expect(i<total,[&]{auto t=s;t++;});
            }
        }
    }
}
int main(){
    test<uint8_t>();test<uint16_t>();test<float>();test<double>();test<Row>();
    std::printf("PASS %u span checks across five element types\n", checks);
}'''
with tempfile.TemporaryDirectory() as tmp:
    c=Path(tmp)/'view.cpp'
    c.write_text(test)
    exe=c.with_suffix('')
    subprocess.run(['g++','-std=c++17','-O1','-g','-no-pie','-fno-omit-frame-pointer',
                    '-fsanitize=address,undefined','-fno-sanitize-recover=all',c,'-o',exe],check=True)
    subprocess.run([exe],check=True,env=dict(os.environ,ASAN_OPTIONS='detect_leaks=0'))
