import assert from 'node:assert/strict';
import {createMediaCooldown} from '../cloudflare-rh/public/toolbox/media-queue.js';
let clock=1000;const c=createMediaCooldown(()=>clock);
assert.equal(c.blocked(),false);assert.equal(c.remaining(),0);
assert.equal(c.record(30),30);assert.equal(c.remaining(),30);assert.equal(c.blocked(),true);
clock+=1001;assert.equal(c.remaining(),29);
assert.equal(c.record(1),1);assert.equal(c.remaining(),29,'shorter retry must not shorten active cooldown');
clock=31000;assert.equal(c.blocked(),false);assert.equal(c.remaining(),0);
for(const value of [undefined,null,-1,1.5,100000,'5',NaN]){assert.equal(c.record(value),30);assert.equal(c.remaining(),30);clock+=30000;assert.equal(c.blocked(),false)}
assert.equal(c.record(0),1);clock+=1000;assert.equal(c.blocked(),false);
assert.equal(c.record(99999),99999);clock+=99999000;assert.equal(c.blocked(),false);
console.log('媒体冷却：截止时间、无效值回退、较短重试不缩短等待、边界通过');
