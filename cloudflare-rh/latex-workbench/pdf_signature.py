"""Offline PDF signing and limited cryptographic validation. No key upload endpoint."""
import argparse
import getpass
import hashlib
import io
import json
from pathlib import Path

MAX_INPUT = 4 * 1024 * 1024
MAX_OUTPUT = 8 * 1024 * 1024

def inspect_pdf(data):
    from pyhanko.pdf_utils.reader import PdfFileReader
    from pyhanko.sign.validation import validate_pdf_signature
    from pyhanko_certvalidator import ValidationContext
    if not isinstance(data, bytes) or not 5 <= len(data) <= MAX_OUTPUT or not data.startswith(b"%PDF-"):
        raise ValueError("invalid PDF")
    reader = PdfFileReader(io.BytesIO(data), strict=True)
    if reader.encrypted:
        raise ValueError("encrypted PDF not supported")
    signatures = reader.embedded_signatures
    if len(signatures) > 20:
        raise ValueError("signature count limit")
    rows = []
    for i, embedded in enumerate(signatures, 1):
        entry = {"index": i, "field": str(embedded.field_name)[:200]}
        if str(embedded.sig_object.get("/Type", "")) == "/DocTimeStamp":
            rows.append({**entry, "status": "unsupported-timestamp"})
            continue
        try:
            # No trust anchors or network fetch. Do not claim identity or revocation verification.
            context = ValidationContext(trust_roots=[], allow_fetching=False, revocation_mode="soft-fail")
            status = validate_pdf_signature(embedded, signer_validation_context=context, ts_validation_context=context, skip_diff=True)
            coverage = status.coverage.name if status.coverage is not None else None
            intact, valid = bool(status.intact), bool(status.valid)
            rows.append({**entry, "status": "checked", "intact": intact, "valid": valid,
                         "coverage": coverage, "wholeFileCryptographicallyValid": intact and valid and coverage == "ENTIRE_FILE",
                         "certificateTrust": "not-established", "certificateSha256": hashlib.sha256(status.signing_cert.dump()).hexdigest(),
                         "digestAlgorithm": status.md_algorithm, "postSignatureChangePolicy": "not-evaluated"})
        except Exception:
            rows.append({**entry, "status": "unresolved"})
    return {"schema": "rhmath-pdf-signature-v1", "fileSha256": hashlib.sha256(data).hexdigest(),
            "signatureCount": len(rows), "signatures": rows, "scope": "Offline integrity and coverage only; no identity, revocation, timestamp, legal validity or modification-policy certification."}

def sign_pdf_local(data, pfx, password):
    from pyhanko.pdf_utils.reader import PdfFileReader
    from pyhanko.pdf_utils.incremental_writer import IncrementalPdfFileWriter
    from pyhanko.sign import signers
    if not isinstance(data, bytes) or not 5 <= len(data) <= MAX_INPUT or not data.startswith(b"%PDF-"):
        raise ValueError("invalid source PDF")
    reader = PdfFileReader(io.BytesIO(data), strict=True)
    if reader.encrypted or reader.embedded_signatures or "/Perms" in reader.root:
        raise ValueError("only unsigned unencrypted PDFs are supported")
    if not pfx.is_file() or not 1 <= pfx.stat().st_size <= 256 * 1024:
        raise ValueError("PKCS#12 size limit")
    signer = signers.SimpleSigner.load_pkcs12(str(pfx), passphrase=password)
    if signer is None:
        raise ValueError("PKCS#12 unavailable or incorrect password")
    out = io.BytesIO()
    signers.sign_pdf(IncrementalPdfFileWriter(io.BytesIO(data)),
                     signature_meta=signers.PdfSignatureMetadata(field_name="RHMathSignature", md_algorithm="sha256"),
                     signer=signer, output=out)
    result = out.getvalue()
    report = inspect_pdf(result)
    if report["signatureCount"] != 1 or not report["signatures"][0].get("wholeFileCryptographicallyValid"):
        raise ValueError("signature reopen verification failed")
    return result

def main():
    parser = argparse.ArgumentParser(description=__doc__)
    sub = parser.add_subparsers(dest="action", required=True)
    check = sub.add_parser("verify")
    check.add_argument("pdf", type=Path)
    sign = sub.add_parser("sign")
    sign.add_argument("pdf", type=Path)
    sign.add_argument("pkcs12", type=Path)
    sign.add_argument("output", type=Path)
    args = parser.parse_args()
    with args.pdf.open("rb") as stream:
        data = stream.read(MAX_OUTPUT + 1)
    if args.action == "verify":
        print(json.dumps(inspect_pdf(data), ensure_ascii=False, indent=2))
    else:
        if args.output.exists():
            raise FileExistsError("output already exists")
        password = getpass.getpass("Local PKCS#12 password: ").encode("utf-8")
        result = sign_pdf_local(data, args.pkcs12, password)
        with args.output.open("xb") as stream:
            stream.write(result)
        print("Signed PDF written; cryptographic coverage checked, identity and legal validity not certified.")

if __name__ == "__main__":
    main()
