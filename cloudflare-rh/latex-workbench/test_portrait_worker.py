"""Real CPU inference with a synthetic ONNX mask network, not a semantic portrait model."""
import base64, hashlib, io, json, os, subprocess, sys, tempfile
from pathlib import Path
import onnx
from onnx import helper, TensorProto
from PIL import Image

worker=Path(__file__).resolve().with_name("professional_worker.py")
with tempfile.TemporaryDirectory() as tmp:
    root=Path(tmp)
    model=helper.make_model(helper.make_graph(
        [helper.make_node("ReduceMean",["rgb"],["mask"],axes=[1],keepdims=1)],
        "synthetic-mask",
        [helper.make_tensor_value_info("rgb",TensorProto.FLOAT,[1,3,256,256])],
        [helper.make_tensor_value_info("mask",TensorProto.FLOAT,[1,1,256,256])]),
        opset_imports=[helper.make_opsetid("",17)],ir_version=9)
    model_file=root/"fixture.onnx"
    onnx.save(model,model_file)
    digest=hashlib.sha256(model_file.read_bytes()).hexdigest()
    im=Image.new("RGB",(32,32),"black")
    im.paste((255,255,255),(16,0,32,32))
    buf=io.BytesIO()
    im.save(buf,format="PNG")
    task={"op":"portrait-mask","format":"png","data":base64.b64encode(buf.getvalue()).decode()}
    def call(model_path=str(model_file),sha=digest,request=task):
        dest=root/"result.json"
        env=dict(os.environ,RHMATH_PORTRAIT_MODEL=model_path,RHMATH_PORTRAIT_SHA256=sha,OMP_NUM_THREADS="1")
        subprocess.run([sys.executable,"-I","-B",str(worker),str(dest)],input=json.dumps(request).encode(),env=env,check=True,timeout=90)
        return json.loads(dest.read_text())
    r=call()
    assert r.get("engine")=="ONNX Runtime",r
    assert r["filename"]=="portrait-mask.png" and digest in r["scope"]
    out=Image.open(io.BytesIO(base64.b64decode(r["data"])))
    assert out.mode=="RGBA" and out.size==(32,32)
    assert out.getpixel((2,16))[3]==0 and out.getpixel((30,16))==(255,255,255,255)
    assert "error" in call(model_path="")
    assert "error" in call(sha="0"*64)
    assert "error" in call(request=dict(task,format="jpg"))
    assert "error" in call(request=dict(task,model="untrusted"))
print("PASS actual ONNX CPU inference on synthetic probability network; PNG alpha, disabled, digest and format checks")
