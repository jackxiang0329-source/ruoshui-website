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
    (("appdata","roaming","mozilla","firefox","profiles"),"Firefox","用户资料","protected","使用 Firefox 内置管理，保留书签、密码和配置。"),
    (("appdata","local","bravesoftware","brave-browser","user data"),"Brave","用户资料","protected","使用浏览器内置清理，避免删除个人资料。"),
    (("appdata","roaming","code","user"),"VS Code","编辑器配置","protected","可能包含设置、历史及工作区状态。"),
    (("appdata","roaming","cursor","user"),"Cursor","编辑器配置","protected","可能包含项目历史和配置。"),
    (("appdata","local","jetbrains"),"JetBrains","IDE 本地数据","review_required","使用 IDE 内置缓存维护，先核验本地历史。"),
    ((".m2","repository"),"Maven","依赖仓库","review_required","可能包含本地安装且不可重新下载的包。"),
    ((".cargo","registry","cache"),"Cargo","下载缓存","review_regenerable","离线开发可能依赖这些文件。"),
    ((".nuget","packages"),"NuGet","依赖包","review_required","确认包来源和离线需求后通过官方工具管理。"),
    (("appdata","local","nvidia","dxcache"),"NVIDIA","着色器缓存","review_regenerable","退出应用后再考虑官方维护方式。"),
    (("appdata","local","d3dscache"),"DirectX","着色器缓存","review_regenerable","通过 Windows 存储设置管理。"),
    (("appdata","local","packages"),"Windows 应用","应用数据","protected","可能包含应用本地资料、WSL 虚拟磁盘。"),
    (("appdata","roaming","dingtalk"),"钉钉","应用数据","protected","可能包含聊天、附件和账号数据。"),
    (("appdata","roaming","tencent","wxwork"),"企业微信","应用数据","protected","使用客户端存储管理，先备份。"),
    (("baidunetdisk",),"百度网盘","同步及下载资料","protected","不要直接删除；先确认云端状态。"),
    (("dropbox",),"Dropbox","同步资料","protected","删除可能同步至云端。"),
    ((".cache","torch","hub"),"PyTorch","模型缓存","review_required","确认模型可重新获取及离线需求。"),
    ((".conda","envs"),"Conda","虚拟环境","review_required","使用 Conda 管理环境，先导出依赖。"),
    (("appdata","roaming","obs-studio"),"OBS Studio","配置及场景","protected","保留场景、配置、插件数据。"),
    (("appdata","roaming","thunderbird","profiles"),"Thunderbird","邮件资料","protected","可能包含本地邮件、地址簿和账户配置。"),
    (("saved games",),"游戏存档","个人资料","protected","可能是唯一存档，默认保留。"),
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
