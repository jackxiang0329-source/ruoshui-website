// 独立 D1 全站预算；不存储 IP、口令、链接或用户标识。
export const MEDIA_MINUTE_LIMIT=10,MEDIA_DAY_LIMIT=300;
export const MEDIA_BUDGET_SQL=`UPDATE rhmath_media_budget
SET minute_count=CASE WHEN minute_slot=?1 THEN minute_count+1 ELSE 1 END,
    day_count=CASE WHEN day_slot=?2 THEN day_count+1 ELSE 1 END,
    minute_slot=?1,day_slot=?2
WHERE id=1 AND minute_slot<=?1 AND day_slot<=?2
  AND (minute_slot<?1 OR minute_count<?3)
  AND (day_slot<?2 OR day_count<?4)
RETURNING minute_count,day_count`;
export const MEDIA_BUDGET_READ='SELECT minute_slot,minute_count,day_slot,day_count FROM rhmath_media_budget WHERE id=1';
export async function reserveMediaBudget(db,now=Date.now()){
 const unavailable={ok:false,status:503};
 if(!db?.prepare||!Number.isSafeInteger(now)||now<0)return unavailable;
 const minute=Math.floor(now/60000),day=Math.floor(now/86400000);
 try{
  const row=await db.prepare(MEDIA_BUDGET_SQL).bind(minute,day,MEDIA_MINUTE_LIMIT,MEDIA_DAY_LIMIT).first();
  if(row){if(!Number.isInteger(row.minute_count)||row.minute_count<1||row.minute_count>MEDIA_MINUTE_LIMIT||!Number.isInteger(row.day_count)||row.day_count<1||row.day_count>MEDIA_DAY_LIMIT)return unavailable;return {ok:true}}
  const state=await db.prepare(MEDIA_BUDGET_READ).first();
  if(!state||![state.minute_slot,state.minute_count,state.day_slot,state.day_count].every(x=>Number.isSafeInteger(x)&&x>=0)||state.minute_slot>minute||state.day_slot>day)return unavailable;
  let until=0;
  if(state.minute_slot===minute&&state.minute_count>=MEDIA_MINUTE_LIMIT)until=(minute+1)*60000;
  if(state.day_slot===day&&state.day_count>=MEDIA_DAY_LIMIT)until=Math.max(until,(day+1)*86400000);
  // 读取仅用于提示；不在竞争情况下再次扣减，也不放行。
  return {ok:false,status:429,retryAfter:Math.max(1,Math.ceil((until-now)/1000))};
 }catch{return unavailable}
}
