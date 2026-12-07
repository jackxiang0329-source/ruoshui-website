"""Real fixed MediaPipe weights, public-domain NASA astronaut sample, no production credentials."""
import base64, hashlib, io, json, os, subprocess, sys, tempfile
from pathlib import Path
import numpy as np
from PIL import Image
from skimage import data

worker=Path(__file__).resolve().with_name("professional_worker.py")
model=Path(os.environ["RHMATH_SELFIE_MODEL"]).resolve()
digest="191ac9529ae506ee0beefa6b2c945a172dab9d07d1e802a290a4e4038226658b"
assert model.stat().st_size==249537 and hashlib.sha256(model.read_bytes()).hexdigest()==digest
with tempfile.TemporaryDirectory() as tmp:
    root=Path(tmp)
    # NASA sample documented as public domain by scikit-image; no identity task.
    source=Image.fromarray(data.astronaut()).convert("RGBA")
    buf=io.BytesIO()
    source.save(buf,format="PNG")
    task={"op":"portrait-selfie","format":"png","data":base64.b64encode(buf.getvalue()).decode()}
    def call(path=str(model),request=task):
        dest=root/"result.json"
        subprocess.run([sys.executable,"-I","-B",str(worker),str(dest)],input=json.dumps(request).encode(),env=dict(os.environ,RHMATH_SELFIE_MODEL=path,OMP_NUM_THREADS="1"),check=True,timeout=90)
        return json.loads(dest.read_text())
    r=call()
    assert r.get("engine")=="LiteRT",r
    assert r["filename"]=="portrait-selfie.png" and digest in r["scope"]
    out=Image.open(io.BytesIO(base64.b64decode(r["data"])))
    assert out.mode=="RGBA" and out.size==source.size
    alpha=np.asarray(out)[:,:,3]
    assert np.array_equal(np.asarray(out)[:,:,:3],np.asarray(source)[:,:,:3])
    # Non-uniform meaningful prediction on a real portrait. This is not an IoU benchmark.
    print("Selfie alpha quantiles:",np.quantile(alpha,[0,.1,.5,.9,1]).tolist(),flush=True)
    assert np.mean(alpha<32)>.05 and np.mean(alpha>223)>.05, "degenerate alpha prediction"
    # Known face area and upper left background of the public fixture.
    fg=float(alpha[115:155,205:245].mean())
    bg=float(alpha[8:48,8:48].mean())
    print("Face-region mean alpha",fg,"background-region mean alpha",bg,flush=True)
    assert fg>180 and fg>bg+80,(fg,bg)
    broken=root/"bad.tflite"
    broken.write_bytes(model.read_bytes()[:-1]+bytes([model.read_bytes()[-1]^1]))
    assert "error" in call("")
    assert "error" in call(str(broken))
    assert "error" in call(request=dict(task,format="jpg"))
    assert "error" in call(request=dict(task,model="external"))
print("PASS real official selfie model, public-domain portrait foreground/background regions, PNG and digest guard")
