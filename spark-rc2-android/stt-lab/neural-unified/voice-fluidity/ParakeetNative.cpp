// SPDX-License-Identifier: Apache-2.0
// Adapted from LiteRT Community's parakeet-redux redux_asr_runner_b.cc
// https://huggingface.co/litert-community/parakeet-redux/tree/5053f9f20c0d91ea98c6af4522db7c62830df776
// Modifications: one CPU bucket, JNI/RAII, bounded decoding, no CLI or audio files.
#include <jni.h>
#include <algorithm>
#include <cmath>
#include <cstdint>
#include <cstring>
#include <initializer_list>
#include <stdexcept>
#include <string>
#include <vector>
#include <memory>
#include "litert/c/litert_common.h"
#include "litert/c/litert_compiled_model.h"
#include "litert/c/litert_environment.h"
#include "litert/c/litert_environment_options.h"
#include "litert/c/litert_layout.h"
#include "litert/c/litert_model.h"
#include "litert/c/litert_model_types.h"
#include "litert/c/litert_options.h"
#include "litert/c/litert_tensor_buffer.h"
#include "litert/c/litert_tensor_buffer_requirements.h"
#include "litert/c/litert_tensor_buffer_types.h"
namespace {
void require(bool b){if(!b)throw std::runtime_error("contract");}
void check(LiteRtStatus s){require(s==kLiteRtStatusOk);}
struct Cancel{JNIEnv* j; jobject token; jmethodID get;
 void now() const {if(j->CallBooleanMethod(token,get)||j->ExceptionCheck())throw std::runtime_error("cancelled");}
};
struct Environment{LiteRtEnvironment env=nullptr;~Environment(){if(env)LiteRtDestroyEnvironment(env);}};
struct Tensor{std::string name;LiteRtRankedTensorType type{};size_t n=0;};
struct Sig{LiteRtParamIndex index=0;std::string key;std::vector<Tensor> inputs,outputs;std::vector<LiteRtTensorBuffer> in,out;};
struct Graph{
 LiteRtModel model=nullptr;LiteRtOptions options=nullptr;LiteRtCompiledModel compiled=nullptr;std::vector<Sig> sigs;
 Graph()=default;Graph(const Graph&)=delete;Graph& operator=(const Graph&)=delete;
 ~Graph(){for(auto& s:sigs){for(auto b:s.out)if(b)LiteRtDestroyTensorBuffer(b);for(auto b:s.in)if(b)LiteRtDestroyTensorBuffer(b);}if(compiled)LiteRtDestroyCompiledModel(compiled);if(options)LiteRtDestroyOptions(options);if(model)LiteRtDestroyModel(model);}
 void load(LiteRtEnvironment env,const std::string& path){
  check(LiteRtCreateModelFromFile(env,path.c_str(),&model));LiteRtParamIndex count=0;check(LiteRtGetNumModelSignatures(model,&count));require(count>=1&&count<=2);sigs.resize(count);
  for(LiteRtParamIndex i=0;i<count;++i){auto& s=sigs[i];s.index=i;LiteRtSignature sig=nullptr;check(LiteRtGetModelSignature(model,i,&sig));const char* key=nullptr;check(LiteRtGetSignatureKey(sig,&key));require(key);s.key=key;
   LiteRtParamIndex ni=0,no=0;check(LiteRtGetNumSignatureInputs(sig,&ni));check(LiteRtGetNumSignatureOutputs(sig,&no));require(ni>=1&&ni<=3&&no>=1&&no<=3);s.inputs.resize(ni);s.outputs.resize(no);s.in.resize(ni,nullptr);s.out.resize(no,nullptr);
   for(LiteRtParamIndex k=0;k<ni;++k){LiteRtTensor t=nullptr;const char* name=nullptr;check(LiteRtGetSignatureInputTensorByIndex(sig,k,&t));check(LiteRtGetSignatureInputName(sig,k,&name));require(name);auto& v=s.inputs[k];v.name=name;check(LiteRtGetRankedTensorType(t,&v.type));check(LiteRtGetNumLayoutElements(&v.type.layout,&v.n));require(v.n>0&&v.n<=200000);}
   for(LiteRtParamIndex k=0;k<no;++k){LiteRtTensor t=nullptr;const char* name=nullptr;check(LiteRtGetSignatureOutputTensorByIndex(sig,k,&t));check(LiteRtGetSignatureOutputName(sig,k,&name));require(name);auto& v=s.outputs[k];v.name=name;check(LiteRtGetRankedTensorType(t,&v.type));check(LiteRtGetNumLayoutElements(&v.type.layout,&v.n));require(v.n>0&&v.n<=200000);}
  }
  check(LiteRtCreateOptions(&options));check(LiteRtSetOptionsHardwareAccelerators(options,kLiteRtHwAcceleratorCpu));check(LiteRtCreateCompiledModel(env,model,options,&compiled));
  for(auto& s:sigs){for(size_t k=0;k<s.in.size();++k){LiteRtTensorBufferRequirements r=nullptr;check(LiteRtGetCompiledModelInputBufferRequirements(compiled,s.index,k,&r));check(LiteRtCreateManagedTensorBufferFromRequirements(env,&s.inputs[k].type,r,&s.in[k]));}for(size_t k=0;k<s.out.size();++k){LiteRtTensorBufferRequirements r=nullptr;check(LiteRtGetCompiledModelOutputBufferRequirements(compiled,s.index,k,&r));check(LiteRtCreateManagedTensorBufferFromRequirements(env,&s.outputs[k].type,r,&s.out[k]));}}
 }
 Sig& sig(const std::string& key){if(key.empty()){require(sigs.size()==1);return sigs[0];}for(auto& s:sigs)if(s.key==key)return s;throw std::runtime_error("signature");}
 void run(Sig& s,const Cancel& c){c.now();check(LiteRtRunCompiledModel(compiled,s.index,s.in.size(),s.in.data(),s.out.size(),s.out.data()));c.now();}
};
int pick(const std::vector<Tensor>& v,std::initializer_list<const char*> names,size_t n,LiteRtElementType type){
 for(auto name:names)for(size_t i=0;i<v.size();++i)if(v[i].name==name){require(v[i].n==n&&v[i].type.element_type==type);return static_cast<int>(i);}
 int found=-1;for(size_t i=0;i<v.size();++i)if(v[i].n==n&&v[i].type.element_type==type){require(found==-1);found=static_cast<int>(i);}require(found>=0);return found;
}
void write(LiteRtTensorBuffer b,const void* p,size_t bytes){void* q=nullptr;check(LiteRtLockTensorBuffer(b,&q,kLiteRtTensorBufferLockModeWrite));if(!q){LiteRtUnlockTensorBuffer(b);throw std::runtime_error("buffer");}std::memcpy(q,p,bytes);check(LiteRtUnlockTensorBuffer(b));}
void read(LiteRtTensorBuffer b,void* p,size_t bytes){void* q=nullptr;check(LiteRtLockTensorBuffer(b,&q,kLiteRtTensorBufferLockModeRead));if(!q){LiteRtUnlockTensorBuffer(b);throw std::runtime_error("buffer");}std::memcpy(p,q,bytes);check(LiteRtUnlockTensorBuffer(b));}
void finite(const std::vector<float>& x){for(float f:x)require(std::isfinite(f));}
struct Session{
 std::string directory; Environment e; Graph enc,mel,dec;
 Session(const std::string& dir,const Cancel& cancel):directory(dir){
  cancel.now();check(LiteRtCreateEnvironment(0,nullptr,&e.env));
  enc.load(e.env,dir+"/parakeet_redux_encoder_10s_i4.tflite");cancel.now();
  mel.load(e.env,dir+"/parakeet_redux_mel_10s.tflite");cancel.now();
  dec.load(e.env,dir+"/parakeet_redux_decoder_i8.tflite");cancel.now();
 }
};
thread_local std::unique_ptr<Session> cached;
std::vector<int32_t> infer(const std::string& dir,const std::vector<int16_t>& pcm,const Cancel& cancel,bool warm){
 constexpr size_t A=160000,T=125,TM=1000,D=640,H=1280,V=8193;constexpr int32_t BLANK=8192,EOS=3;
 require(pcm.size()>=320&&pcm.size()<=A);cancel.now();
 std::unique_ptr<Session> cold;
 if(warm){if(!cached||cached->directory!=dir){cached.reset();cached=std::make_unique<Session>(dir,cancel);}}
 else{cached.reset();cold=std::make_unique<Session>(dir,cancel);}
 Session& session=warm?*cached:*cold;Graph& enc=session.enc;Graph& mel=session.mel;Graph& dec=session.dec;
 auto& sm=mel.sig("");auto& se=enc.sig("");auto& sp=dec.sig("predict");auto& sj=dec.sig("joint");
 require(sm.inputs.size()==2&&sm.outputs.size()==3&&se.inputs.size()==2&&se.outputs.size()==1&&sp.inputs.size()==3&&sp.outputs.size()==3&&sj.inputs.size()==2&&sj.outputs.size()==1);
 auto f=kLiteRtElementTypeFloat32;auto i=kLiteRtElementTypeInt32;
 int ma=pick(sm.inputs,{"audio","args_0"},A,f),mv=pick(sm.inputs,{"n_valid","valid","num_samples","args_1"},1,i);
 int mf=pick(sm.outputs,{"features"},128*TM,f),mm=pick(sm.outputs,{"mel_mask"},TM,f),mt=pick(sm.outputs,{"frame_mask"},T,f);
 int ef=pick(se.inputs,{"features","args_0"},128*TM,f),em=pick(se.inputs,{"mel_mask","args_1"},TM,f),eo=pick(se.outputs,{"enc","output_0"},T*D,f);
 int pt=pick(sp.inputs,{"token","args_0"},1,i),ph=pick(sp.inputs,{"h","args_1"},H,f),pc=pick(sp.inputs,{"c","args_2"},H,f);
 int pd=pick(sp.outputs,{"dec_out","output_0"},D,f),oh=pick(sp.outputs,{"h_out","h1","new_h","output_1"},H,f),oc=pick(sp.outputs,{"c_out","c1","new_c","output_2"},H,f);
 int je=pick(sj.inputs,{"enc_frame","args_0"},D,f),jd=pick(sj.inputs,{"dec_out","args_1"},D,f),jl=pick(sj.outputs,{"logits","output_0"},V+5,f);require(ph!=pc&&oh!=oc&&je!=jd);
 std::vector<float> audio(A),feat(128*TM),mask(TM),frames(T),encoded(T*D),h(H),c(H),pred(D),logits(V+5);
 for(size_t n=0;n<pcm.size();++n)audio[n]=pcm[n]/32768.0f;int32_t n=static_cast<int32_t>(pcm.size());
 write(sm.in[ma],audio.data(),A*4);write(sm.in[mv],&n,4);mel.run(sm,cancel);read(sm.out[mf],feat.data(),feat.size()*4);read(sm.out[mm],mask.data(),TM*4);read(sm.out[mt],frames.data(),T*4);finite(feat);finite(mask);finite(frames);
 size_t valid=0;bool end=false;for(float v:frames){if(v>0.5f){require(!end);++valid;}else end=true;}if(!valid)return {};
 write(se.in[ef],feat.data(),feat.size()*4);write(se.in[em],mask.data(),TM*4);enc.run(se,cancel);read(se.out[eo],encoded.data(),encoded.size()*4);for(size_t k=0;k<valid*D;++k)require(std::isfinite(encoded[k]));
 auto predict=[&](int32_t tok){write(sp.in[pt],&tok,4);write(sp.in[ph],h.data(),H*4);write(sp.in[pc],c.data(),H*4);dec.run(sp,cancel);read(sp.out[pd],pred.data(),D*4);read(sp.out[oh],h.data(),H*4);read(sp.out[oc],c.data(),H*4);finite(pred);finite(h);finite(c);};predict(BLANK);
 std::vector<int32_t> tokens;size_t frame=0,steps=0,onFrame=0;
 while(frame<valid){cancel.now();require(++steps<=3750&&tokens.size()<1024);write(sj.in[je],encoded.data()+frame*D,D*4);write(sj.in[jd],pred.data(),D*4);dec.run(sj,cancel);read(sj.out[jl],logits.data(),logits.size()*4);finite(logits);
  int32_t tok=static_cast<int32_t>(std::max_element(logits.begin(),logits.begin()+V)-logits.begin());size_t duration=static_cast<size_t>(std::max_element(logits.begin()+V,logits.end())-(logits.begin()+V));if(tok==BLANK&&duration==0)duration=1;
  if(tok!=BLANK){if(tok==EOS)break;tokens.push_back(tok);predict(tok);}if(duration==0&&++onFrame>=10)duration=1;if(duration>0)onFrame=0;frame+=duration;
 }
 cancel.now();return tokens;
}
}
extern "C" JNIEXPORT jintArray JNICALL Java_ro_spark_memory_neural_lab_ParakeetEntry_nativeFluidTokens(JNIEnv* j,jclass,jstring directory,jshortArray samples,jobject cancel,jboolean warm){
 try{require(directory&&samples&&cancel);jclass cls=j->GetObjectClass(cancel);require(cls);jmethodID get=j->GetMethodID(cls,"get","()Z");j->DeleteLocalRef(cls);require(get);Cancel c{j,cancel,get};c.now();auto n=j->GetArrayLength(samples);require(n>=320&&n<=160000);
  const char* path=j->GetStringUTFChars(directory,nullptr);require(path);std::string dir;try{dir=path;}catch(...){j->ReleaseStringUTFChars(directory,path);throw;}j->ReleaseStringUTFChars(directory,path);
  std::vector<int16_t> pcm(n);j->GetShortArrayRegion(samples,0,n,reinterpret_cast<jshort*>(pcm.data()));require(!j->ExceptionCheck());auto tokens=infer(dir,pcm,c,warm==JNI_TRUE);std::fill(pcm.begin(),pcm.end(),0);auto result=j->NewIntArray(static_cast<jsize>(tokens.size()));require(result);if(!tokens.empty())j->SetIntArrayRegion(result,0,static_cast<jsize>(tokens.size()),reinterpret_cast<const jint*>(tokens.data()));return j->ExceptionCheck()?nullptr:result;
 }catch(...){cached.reset();if(!j->ExceptionCheck()){jclass ex=j->FindClass("java/lang/IllegalStateException");if(ex)j->ThrowNew(ex,"Parakeet inference failed or cancelled");}return nullptr;}
}

extern "C" JNIEXPORT void JNICALL Java_ro_spark_memory_neural_lab_ParakeetEntry_nativeReleaseWarm(JNIEnv*,jclass){cached.reset();}
