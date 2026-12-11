export function validateStory(raw){
 const str=(s,max)=>{if(typeof s!=='string'||!s.trim()||s.length>max)throw Error('文本为空或超长');return s.trim()};
 const id=s=>{if(typeof s!=='string'||!/^[a-zA-Z0-9_-]{1,32}$/.test(s))throw Error('节点标识无效');return s};
 if(!raw||raw.version!==1||!Array.isArray(raw.scenes)||raw.scenes.length<2||raw.scenes.length>60)throw Error('需要版本 1、2—60 个场景');
 const title=str(raw.title,100),start=id(raw.start),map=new Map();
 for(const scene of raw.scenes){
  if(!scene||!Array.isArray(scene.choices)||scene.choices.length>6)throw Error('每个场景最多 6 个选择');
  const key=id(scene.id);if(map.has(key))throw Error('节点标识重复：'+key);
  const choices=scene.choices.map(c=>{if(!c)throw Error('选择无效');return {label:str(c.label,120),to:id(c.to)}});
  if(new Set(choices.map(c=>c.label)).size!==choices.length)throw Error('选择文字重复：'+key);
  map.set(key,{id:key,text:str(scene.text,1800),choices});
 }
 if(!map.has(start))throw Error('起点不存在');
 for(const scene of map.values())for(const c of scene.choices)if(!map.has(c.to))throw Error('目标节点不存在：'+c.to);
 const active=new Set(),visited=new Set();
 function visit(key){if(active.has(key))throw Error('剧情循环：'+key);if(visited.has(key))return;active.add(key);for(const c of map.get(key).choices)visit(c.to);active.delete(key);visited.add(key)}
 visit(start);if(visited.size!==map.size)throw Error('存在无法到达的场景');
 return {version:1,title,start,scenes:[...map.values()]};
}

export function storyStats(story){
 const map=new Map(story.scenes.map(s=>[s.id,s])),memo=new Map();
 function walk(id){if(memo.has(id))return memo.get(id);const s=map.get(id),children=s.choices.map(c=>walk(c.to));const v=children.length?{min:1+Math.min(...children.map(x=>x.min)),max:1+Math.max(...children.map(x=>x.max))}:{min:1,max:1};memo.set(id,v);return v}
 return {scenes:story.scenes.length,endings:story.scenes.filter(s=>!s.choices.length).length,...walk(story.start)};
}

export function mountStory(root,story){
 const doc=root.ownerDocument,map=new Map(story.scenes.map(s=>[s.id,s]));let history=[story.start];
 const add=(tag,text)=>{const el=doc.createElement(tag);el.textContent=text;root.append(el);return el};
 const button=(label,fn)=>{const b=add('button',label);b.type='button';b.style.cssText='display:block;width:100%;margin:8px 0;padding:12px;white-space:normal;overflow-wrap:anywhere';b.onclick=fn;return b};
 function render(){root.replaceChildren();const s=map.get(history.at(-1));const h=add('h3',story.title);h.tabIndex=-1;add('p','第 '+history.length+' 幕'+(s.choices.length?'':' · 已到达结局'));const p=add('p',s.text);p.style.whiteSpace='pre-wrap';p.style.overflowWrap='anywhere';let used=false;
 for(const c of s.choices)button(c.label,()=>{if(used)return;used=true;history.push(c.to);render()});
 if(history.length>1)button('返回上一幕',()=>{if(used)return;used=true;history.pop();render()});
 button('从头开始',()=>{if(used)return;used=true;history=[story.start];render()});h.focus();
 }
 render();
}

export function standaloneStory(raw){
 const story=validateStory(raw),data=JSON.stringify(story).replace(/[<>&\u2028\u2029]/g,c=>'\\u'+c.charCodeAt(0).toString(16).padStart(4,'0'));
 return '<!doctype html><html lang="zh-CN"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta http-equiv="Content-Security-Policy" content="default-src \'none\'; script-src \'unsafe-inline\'; style-src \'unsafe-inline\'; connect-src \'none\'; base-uri \'none\'; form-action \'none\'"><title>弱水百宝箱 · 互动故事</title><style>body{font:18px/1.7 system-ui;max-width:720px;margin:auto;padding:20px}button{font:inherit;cursor:pointer}</style><main id="story"></main><script>('+mountStory.toString()+')(document.getElementById("story"),'+data+');</script></html>';
}
export const sampleStory={
  "version": 1,
  "title": "数学图书馆之谜",
  "start": "door",
  "scenes": [
    {
      "id": "door",
      "text": "图书馆的门上写着：寻找一个质数。你选择哪个房间？",
      "choices": [
        {
          "label": "写着 7 的房间",
          "to": "prime"
        },
        {
          "label": "写着 9 的房间",
          "to": "wrong"
        }
      ]
    },
    {
      "id": "prime",
      "text": "7 是质数。你获得一把钥匙，来到密室。",
      "choices": [
        {
          "label": "打开宝箱",
          "to": "win"
        }
      ]
    },
    {
      "id": "wrong",
      "text": "9=3×3，不是质数。你找到了学习笔记。",
      "choices": [
        {
          "label": "阅读笔记后离开",
          "to": "learn"
        }
      ]
    },
    {
      "id": "win",
      "text": "你找到了数学宝藏！",
      "choices": []
    },
    {
      "id": "learn",
      "text": "你理解了质数的定义，也完成了探险。",
      "choices": []
    }
  ]
};
