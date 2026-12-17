"""Source-level Siglum ICU repair candidate; exact upstream source, no production binary."""
import hashlib
import sys
from pathlib import Path

SOURCE_BLOB="448e4fbdfb4efe89baea2d81ae146e06d55d9018"
ICU_SIZE=21953264
ORIGINAL=r'''    UErrorCode err = U_ZERO_ERROR;
    macRomanConv = ucnv_open("macintosh", &err);
    utf16beConv = ucnv_open("UTF16BE", &err);
    utf8Conv = ucnv_open("UTF8", &err);
    if (err != 0) {
        fprintf(stderr, "internal error; cannot read font names\n");
        exit(3);
    }'''
HELPER=r'''
#ifdef __EMSCRIPTEN__
// The candidate worker supplies and hashes this exact ICU 78 common data file.
// Retain aligned storage for the complete lifetime of this WASM module.
static unsigned char* rhmathIcuData = NULL;
static void rhmathRegisterIcuData()
{
    if (rhmathIcuData != NULL)
        return;
    const char* path = "/rhmath-icu/icudt78l.dat";
    FILE* file = fopen(path, "rb");
    if (file == NULL) {
        fprintf(stderr, "[RHMATH ICU] common data file missing\n");
        exit(3);
    }
    const size_t size = 21953264;
    unsigned char* data = static_cast<unsigned char*>(malloc(size));
    if (data == NULL || reinterpret_cast<uintptr_t>(data) % 8 != 0) {
        fclose(file);
        fprintf(stderr, "[RHMATH ICU] common data allocation/alignment failure\n");
        exit(3);
    }
    size_t count = fread(data, 1, size, file);
    int extra = fgetc(file);
    int failed = ferror(file);
    fclose(file);
    if (failed || count != size || extra != EOF || data[2] != 0xda || data[3] != 0x27) {
        free(data);
        fprintf(stderr, "[RHMATH ICU] invalid common data file\n");
        exit(3);
    }
    u_setDataDirectory("/rhmath-icu");
    UErrorCode status = U_ZERO_ERROR;
    udata_setCommonData(data, &status);
    fprintf(stderr, "[RHMATH ICU] udata_setCommonData: %s (%d)\n", u_errorName(status), static_cast<int>(status));
    if (U_FAILURE(status)) {
        free(data);
        exit(3);
    }
    rhmathIcuData = data;
}
#endif

static UConverter* rhmathOpenConverter(const char* name)
{
    UErrorCode status = U_ZERO_ERROR;
    UConverter* conv = ucnv_open(name, &status);
    fprintf(stderr, "[RHMATH ICU] ucnv_open %s: %s (%d), handle=%s\n",
            name, u_errorName(status), static_cast<int>(status), conv ? "yes" : "no");
    // ICU warnings are successful statuses, not failures. Never accept a null
    // converter or a positive error, and never reuse another converter's status.
    if (U_FAILURE(status) || conv == NULL) {
        if (conv != NULL)
            ucnv_close(conv);
        fprintf(stderr, "internal error; cannot read font names\n");
        exit(3);
    }
    return conv;
}
'''
def replace_once(text, before, after):
    if text.count(before)!=1:
        raise ValueError("Upstream source patch anchor changed: "+before[:80])
    return text.replace(before,after)

def patch(text):
    text=replace_once(text,"#include <unicode/ucnv.h>","#include <unicode/ucnv.h>\n#include <unicode/udata.h>\n#include <unicode/putil.h>\n#include <stdint.h>\n#include <cstdlib>\n#include <cstdio>")
    text=replace_once(text,"static UConverter* macRomanConv = NULL;",HELPER+"\nstatic UConverter* macRomanConv = NULL;")
    text=replace_once(text,"XeTeXFontMgr_FC::initialize()\n{","XeTeXFontMgr_FC::initialize()\n{\n#ifdef __EMSCRIPTEN__\n    rhmathRegisterIcuData();\n#endif")
    return replace_once(text,ORIGINAL,'    macRomanConv = rhmathOpenConverter("macintosh");\n    utf16beConv = rhmathOpenConverter("UTF16BE");\n    utf8Conv = rhmathOpenConverter("UTF8");')

def main(root):
    source=root/"source/texlive/texk/web2c/xetexdir/XeTeXFontMgr_FC.cpp"
    raw=source.read_bytes()
    if hashlib.sha1(f"blob {len(raw)}\0".encode()+raw,usedforsecurity=False).hexdigest()!=SOURCE_BLOB:
        raise ValueError("Pinned XeTeX source blob mismatch")
    source.write_text(patch(raw.decode("utf-8")),encoding="utf-8")
    # Match the known-working TeXlyre packaging treatment: disable unsupported
    # ICU generated assembly after configure, before rebuilding data.
    makefile=root/"Makefile"
    text=makefile.read_text()
    anchor="\techo \"all install:\" > build/$*/texlive/libs/icu/icu-build/test/Makefile\n"
    text=replace_once(text,anchor,anchor+"\tsed -i 's/GENCCODE_ASSEMBLY_TYPE=-a gcc/GENCCODE_ASSEMBLY_TYPE=/' build/$*/texlive/libs/icu/icu-build/data/icupkg.inc\n")
    makefile.write_text(text)
    print("Patched pinned XeTeX ICU converter initialization and data packaging; source candidate only",flush=True)


FORMAT_BLOB="d5c9a4512be67001c1ef6a3b9a648b805214deae"

def patch_formats(root):
    script=root/"regen-formats.sh"
    raw=script.read_bytes()
    if hashlib.sha1(f"blob {len(raw)}\0".encode()+raw,usedforsecurity=False).hexdigest()!=FORMAT_BLOB:
        raise ValueError("Pinned format generator blob mismatch")
    anchor="    preRun: [function(mod) {\n"
    injection=r'''      // Mount the exact ICU common data before the rebuilt XeTeX initializes.
      var icu = fs.readFileSync(process.env.RHMATH_ICU_DATA);
      var icuBlob = require('crypto').createHash('sha1')
        .update('blob ' + icu.length + '\0').update(icu).digest('hex');
      if (icu.length !== 21953264 || icuBlob !== '49fcbac3ae8a124900f7ff530e9e898e5275e47e' ||
          icu[2] !== 0xda || icu[3] !== 0x27) throw new Error('Invalid pinned ICU format input');
      mod.FS.mkdirTree('/rhmath-icu');
      mod.FS.writeFile('/rhmath-icu/icudt78l.dat', icu);
      mod.ENV['ICU_DATA'] = '/rhmath-icu';
'''
    script.write_text(replace_once(raw.decode("utf-8"),anchor,anchor+injection),encoding="utf-8")
    print("Patched exact upstream format generator to mount verified ICU input",flush=True)

if __name__=="__main__":
    if len(sys.argv)==3 and sys.argv[1]=="--formats":
        patch_formats(Path(sys.argv[2]).resolve())
    elif len(sys.argv)==2:
        main(Path(sys.argv[1]).resolve())
    else:
        raise SystemExit("usage: patch-rh-siglum-icu-source.py [--formats] UPSTREAM_ROOT")
