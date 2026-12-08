// Shared UTF-8 payload budgets for local mathematical inputs and computation plans.
export const MATH_INPUT_BYTES=12000;
const encoder=new TextEncoder();
export function mathUtf8Bytes(value){return typeof value==='string'?encoder.encode(value).byteLength:Infinity}
export function mathJsonBytes(value){return mathUtf8Bytes(JSON.stringify(value))}
