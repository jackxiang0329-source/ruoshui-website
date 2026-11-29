// SyncTeX points are in standard PDF points, measured from the top-left.
export function pointOnPage(point,width,height){
 return !!point&&[point.x,point.y,width,height].every(Number.isFinite)&&width>0&&height>0&&point.x>=0&&point.y>=0&&point.x<=width&&point.y<=height;
}
