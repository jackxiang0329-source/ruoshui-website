"""Bounded close-delimited NDJSON batch streaming for the loopback lab."""
import json
import hashlib

def checkpoint_verifier(expected_environment, verify_result):
    expected_hash=hashlib.sha256(expected_environment.encode('utf-8')).hexdigest()
    def verify(record):
        if not isinstance(record,dict) or record.get('environmentJson')!=expected_environment or record.get('environmentSha256')!=expected_hash:
            raise ValueError('checkpoint environment differs; run a fresh batch')
        checked=verify_result(record)
        if checked.get('environmentVerified') is not True:
            raise ValueError('checkpoint environment was not verified')
        return checked
    return verify


def stream_batch(request, batch_module, execute, validate_project, start, write, session=None, verify=None):
    if not isinstance(request,dict) or set(request) not in ({'batch','workers'},{'batch','workers','prior'}):
        raise ValueError('invalid batch request')
    batch=request['batch']; workers=request['workers']
    prepared,total=batch_module.prepare_batch(batch,workers)
    prior=request.get('prior')
    if 'prior' in request:
        if not isinstance(prior,list) or not 1<=len(prior)<=17 or not callable(verify):raise ValueError('invalid batch checkpoint')
        if len(batch_module.encode(prior).encode('utf-8'))>8_000_000:raise ValueError('checkpoint exceeds browser budget; use CLI resume')
    for _,project,_ in prepared:
        validate_project(project)
        # Device concurrency policy is checked by prepare_batch for both CLI and HTTP.
    if prior is not None:batch_module.resume_rows(prior,prepared,total,verify)
    if session is not None:session.progress(len(prepared),0,0,None,'batch-running')
    start()
    def emit(row):
        data=(batch_module.encode(row)+'\n').encode('utf-8')
        if len(data)>5_100_000: raise ValueError('batch row exceeds streaming budget')
        try:write(data)
        except (BrokenPipeError,ConnectionResetError,TimeoutError):
            if session is not None:session.event.set()
            raise
        if session is not None and row.get('schema')=='rhmath-batch-project/1':
            session.progress(len(prepared),row['index'],row['index'],None,'batch-running')
    # A disconnected client cancels shared children; publication remains ordered.
    try:
        return batch_module.run_batch(batch,execute,emit,workers=workers,prior=prior,verify=verify,cancelled=session.cancelled if session is not None else None)
    except (BrokenPipeError,ConnectionResetError,TimeoutError):
        return None
    except Exception as exc:
        try:
            emit({'schema':'rhmath-batch-stream-error/1','error':str(exc)[:300]})
        except (BrokenPipeError,ConnectionResetError,TimeoutError):
            pass
        return None
