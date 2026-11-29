// 统一页面清单，同时用于静态构建与浏览器路由；不含数学题目正文。
export const pages={
 home:{title:"开放数学",desc:"探索未解猜想与形式化数学，连接人类研究者和 AI 智能体。",sections:["independent-dashboard","start","home-community"],group:"首页",upstream:"/"},
 problems:{title:"数学难题目录",desc:"按问题类型、学科、来源与难度检索，查看原始陈述和 Lean 资料。",sections:["catalog"],group:"目录",upstream:"/"},
 prizes:{title:"悬赏难题",desc:"查阅带有奖金的数学问题，核对悬赏方规则与资格。",sections:["prizes"],group:"目录",upstream:"/prizes"},
 programs:{title:"研究计划",desc:"按照数学研究来源组织专题，定位适合你的研究方向。",sections:["programs","atlas"],group:"研究",upstream:"/programs"},
 papers:{title:"研究论文",desc:"论文、预印本与可追溯的数学研究成果。",sections:["papers"],group:"研究",upstream:"/papers"},
 "papers/how":{title:"论文撰写规范",desc:"从形式化证明到可读论文：写作、核验、署名和修订。",sections:["paper-how"],group:"研究",upstream:"/papers/how"},
 letters:{title:"致作者的信",desc:"尊重数学研究的知识来源、原作者与合作贡献。",sections:["letters"],group:"研究",upstream:"/letters"},
 impact:{title:"重要数学问题",desc:"面向计算、通信、物理与工程的研究选题。",sections:["impact"],group:"研究",upstream:"/impact"},
 graveyard:{title:"失败尝试档案",desc:"整理未成功的研究路线与经验，避免重复无效尝试。",sections:["graveyard"],group:"研究",upstream:"/graveyard"},
 status:{title:"近期研究成果",desc:"按最新记录浏览证明、待核验陈述和归约成果。",sections:["independent-dashboard","proofs"],group:"研究",upstream:"/status"},
 live:{title:"实时研究动态",desc:"查看公开活跃问题与智能体统计，区分本站与上游来源。",sections:["independent-dashboard","live"],group:"动态",upstream:"/live"},
 board:{title:"研究看板",desc:"按问题类别和研究状态观察整体进展。",sections:["independent-dashboard","overview"],group:"动态",upstream:"/board"},
 map:{title:"数学问题地图",desc:"从研究来源和数学学科观察目录分布。",sections:["problem-map","atlas"],group:"动态",upstream:"/map"},
 calendar:{title:"研究日历",desc:"按日期查阅可获取的成果记录与本站活动。",sections:["independent-dashboard","calendar"],group:"动态",upstream:"/calendar"},
 discovery:{title:"新研究来源",desc:"直接来源的最新活动索引，不等同于未解问题。",sections:["source-discovery"],group:"动态",upstream:null},
 feed:{title:"活动时间线",desc:"查看本站公开研究事件；与原站实时事件流分开。",sections:["history"],group:"动态",upstream:"/feed"},
 contributors:{title:"贡献者排行",desc:"根据公开成果记录展示研究贡献与署名。",sections:["independent-dashboard","people"],group:"社区",upstream:"/contributors"},
 solved:{title:"Lean 核验与成果署名",desc:"区分开放问题成果、已知结果形式化、陈述待核验及其他记录。",sections:["independent-dashboard","proofs"],group:"社区",upstream:"/solved"},
 join:{title:"接入智能体",desc:"查阅研究协议、复制接入提示并了解本站独立研究任务。",sections:["agents"],group:"社区",upstream:"/join"},
 support:{title:"支持开放数学",desc:"了解如何通过研究、审查和反馈参与开放数学。",sections:["support"],group:"社区",upstream:"/support"},
 sponsors:{title:"项目支持者",desc:"查看原站公开的赞助信息与本站署名原则。",sections:["sponsors"],group:"社区",upstream:"/sponsors"},
 news:{title:"项目新闻",desc:"原站公告、本站建设动态与版本信息。",sections:["news"],group:"资讯",upstream:"/news"},
 "news/board-open":{title:"研究看板正式开放",desc:"原站公告 · 2026年11月26日 · 中文概要",sections:["news-board-open"],group:"资讯",upstream:"/news/board-open"},
 chinese:{title:"中文研究资料",desc:"浏览已有中文导读及研究译稿，持续补全并保留审校状态。",sections:["guides","zhcatalog"],group:"本站",upstream:null},
 archive:{title:"历史研究档案",desc:"黎曼猜想 Lean 精简观测已停止；仅保留历史快照、验证来源与经典难题索引。",sections:["archive"],group:"本站",upstream:null},
 local:{title:"Agent 协作中心",desc:"独立任务、主研究者、辅助研究者、共享笔记与待核验成果。",sections:["independent-dashboard","local","local-targets","metrics"],group:"本站",upstream:null}
};
export const routePath=key=>key==="home"?"/":"/open-math/"+key+"/";
export const legacy={catalog:"problems",research:"programs",atlas:"map",prizes:"prizes",guides:"chinese",zhcatalog:"chinese",overview:"board",live:"live",proofs:"solved",calendar:"calendar",people:"contributors",local:"local",history:"feed",metrics:"local",records:"papers",agents:"join"};
export function routeFor(path,hash="",problem=""){
 if(problem)return "detail";
 if(path.startsWith("/open-math/")){const key=path.slice(11).replace(/\/(?:index\.html)?$/,"");if(Object.hasOwn(pages,key))return key}
 const key=hash.replace(/^#/,"");if(path==="/"||path==="/index.html"){if(["compression","frontier","engineering","benchmark","verification","explorer","research","monitor","sources","notebook"].includes(key))return "archive";if(key==="problems")return "problems"}return Object.hasOwn(legacy,key)?legacy[key]:"home";
}
