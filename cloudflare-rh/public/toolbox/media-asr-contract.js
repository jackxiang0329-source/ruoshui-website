// 固定本地 Whisper ONNX 候选版本；与资源路由共享契约。
export const ASR_PREFIX='/static/asr-engine/';
export const ASR_VERSION='3.8.1';
export const ASR_MODEL='Xenova/whisper-tiny';
export const ASR_REVISION='ce70c25689c3694faf5ec8206517cd53f0cfb03f';
export const ASR_RELEASE='transformers-3.8.1-whisper-tiny-ce70c25-q8';
export const ASR_MAX_WAV=16000*120*2+65536;
export const ASR_LANGUAGES=Object.freeze(['auto','chinese','english','japanese','korean','french','german','spanish','russian']);
export const ASR_FILES=Object.freeze([
 'runtime/transformers.web.js','runtime/ort-wasm-simd-threaded.jsep.mjs','runtime/ort-wasm-simd-threaded.jsep.wasm',
 ...['config.json','generation_config.json','preprocessor_config.json','tokenizer.json','tokenizer_config.json','added_tokens.json','special_tokens_map.json','normalizer.json','merges.txt','vocab.json','quant_config.json','onnx/encoder_model_quantized.onnx','onnx/decoder_model_merged_quantized.onnx'].map(n=>'models/'+ASR_MODEL+'/'+n)
]);
export function validAsrManifest(m){return m?.enabled===true&&m.release===ASR_RELEASE&&m.version===ASR_VERSION&&m.model===ASR_MODEL&&m.revision===ASR_REVISION&&Number.isSafeInteger(m.bytes)&&m.bytes>0&&m.bytes<=160*1024*1024}
