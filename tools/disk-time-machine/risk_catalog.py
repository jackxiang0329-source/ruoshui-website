"""保守的软件目录识别与风险解释；分类不是删除许可。"""
from pathlib import PureWindowsPath

# 更具体的缓存路径优先于软件数据目录；不凭单一文件名判断可删除。
RULES = (
    (("appdata","local","google","chrome","user data"),"Chrome","浏览器用户资料","protected","可能包含登录资料、历史记录和书签；使用浏览器自带清理功能。"),
    (("appdata","local","microsoft","edge","user data"),"Edge","浏览器用户资料","protected","可能包含登录资料、历史记录和书签；使用浏览器自带清理功能。"),
    (("appdata","local","pip","cache"),"Python pip","下载缓存","review_regenerable","可考虑 pip cache purge；离线安装可能受影响。"),
    (("appdata","local","npm-cache"),"npm","下载缓存","review_regenerable","先执行 npm cache verify；不要删除项目源码。"),
    ((".gradle","caches"),"Gradle","构建缓存","review_regenerable","可能需要重新下载依赖；离线项目需保留。"),
    ((".cache","huggingface","hub"),"Hugging Face","模型缓存","review_required","模型可能体积巨大，也可能需要重新下载；确认本地离线需求。"),
    ((".ollama","models"),"Ollama","模型数据","review_required","通过 Ollama 模型管理操作；不要直接删内部文件。"),
    (("appdata","local","docker"),"Docker","容器与磁盘数据","protected","可能包含数据库和容器卷；先备份，禁止直接删除。"),
    (("wechat files",),"微信","聊天及个人资料","protected","可能包含唯一聊天附件；使用微信内置管理。"),
    (("xwechat_files",),"微信","聊天及个人资料","protected","可能包含唯一聊天附件；使用微信内置管理。"),
    (("tencent files",),"QQ","聊天及个人资料","protected","可能包含聊天历史及附件；使用 QQ 内置管理。"),
    (("steamapps","shadercache"),"Steam","着色器缓存","review_regenerable","退出游戏后使用官方维护功能；可能重新生成。"),
    (("steamapps","common"),"Steam","游戏安装","review_required","使用 Steam 存储管理，检查存档备份。"),
    (("onedrive",),"OneDrive","同步资料","protected","删除可能同步到云端；需要释放空间时使用官方释放空间功能。"),
    ((".git",),"Git","版本历史","protected","包含对象、提交、引用及未推送历史；禁止直接删除。"),
    (("documents",),"个人资料","文档目录","protected","可能是唯一副本；默认保留。"),
    (("desktop",),"个人资料","桌面目录","protected","可能是唯一副本；默认保留。"),
    (("pictures",),"个人资料","照片目录","protected","可能是唯一副本；默认保留。"),
    (("downloads",),"个人资料","下载目录","review_required","确认是否有唯一副本；不自动删除。"),
)
PRIORITY={"protected":4,"unknown":3,"review_required":3,"review_regenerable":2,"review_temp":2}
LABELS={"protected":"重要数据，保护","unknown":"用途未知，保留","review_required":"必须人工确认","review_regenerable":"可重建候选，需确认","review_temp":"临时文件候选，需确认"}

def explain(path, base_risk="unknown"):
    parts=tuple(p.casefold() for p in PureWindowsPath(str(path)).parts)
    matches=[]
    for pattern,app,kind,risk,advice in RULES:
        if any(parts[i:i+len(pattern)]==pattern for i in range(len(parts)-len(pattern)+1)):
            matches.append((pattern,app,kind,risk,advice))
    if matches:
        # 重要数据规则不能被缓存规则覆盖。
        _,app,kind,risk,advice=max(matches,key=lambda r:(PRIORITY[r[3]],len(r[0])))
        if base_risk=="protected":
            risk="protected"
            advice="命中重要数据保护规则；保留原文件。"+advice
        return dict(app=app,kind=kind,risk=risk,label=LABELS[risk],advice=advice)
    risk=base_risk if base_risk in LABELS else "unknown"
    return dict(app="未识别",kind="其他",risk=risk,label=LABELS[risk],
                advice="未验证文件用途；保留原文件，不自动清理。")
