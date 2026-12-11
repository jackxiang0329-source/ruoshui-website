"""按逻辑字节面积绘制分层容量矩形图；不估算可清理容量。"""
def rectangles(entries, width, height):
    if width<=0 or height<=0:
        return []
    items=sorted((dict(e) for e in entries if e["logical_bytes"]>0),
                 key=lambda e:-e["logical_bytes"])
    result=[]
    def layout(seq,x,y,w,h):
        if not seq:
            return
        if len(seq)==1:
            result.append(dict(seq[0],x=x,y=y,w=w,h=h))
            return
        total=sum(e["logical_bytes"] for e in seq)
        half=total/2
        n=1
        left=seq[0]["logical_bytes"]
        while n<len(seq)-1 and abs(left+seq[n]["logical_bytes"]-half)<abs(left-half):
            left+=seq[n]["logical_bytes"]
            n+=1
        f=left/total
        if w>=h:
            cut=w*f
            layout(seq[:n],x,y,cut,h)
            layout(seq[n:],x+cut,y,w-cut,h)
        else:
            cut=h*f
            layout(seq[:n],x,y,w,cut)
            layout(seq[n:],x,y+cut,w,h-cut)
    layout(items,0,0,float(width),float(height))
    return result
