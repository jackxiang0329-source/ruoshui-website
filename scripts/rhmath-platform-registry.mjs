// 统一工作台入口及静态交付契约；不包含运行时密钥、外站或执行权限。
export const PLATFORM_CARDS=Object.freeze([
{
  "title": "Markdown Nice 排版",
  "description": "本机 Markdown 编辑、主题与富文本导出；独立开源编辑器需管理员验收后启用。",
  "links": [
    {
      "href": "/toolbox/mdnice.html",
      "label": "进入 Markdown 排版工作台"
    }
  ]
},
  {
    "title": "统一项目中心",
    "description": "本机资料摘要、跨模块任务计划、版本冲突检测和清单备份；不上传原件。",
    "links": [
      {
        "href": "/research-projects.html",
        "label": "进入统一项目中心"
      }
    ]
  },
  {
    "title": "PDF 智能采集与归类",
    "description": "本机批量发现、下载与分类命名；下载后可手动登记至统一项目，不上传原件。",
    "links": [
      {
        "href": "/pdf-collector/",
        "label": "进入 PDF 采集工具"
      }
    ]
  },
  {
    "title": "视频与音频下载",
    "description": "公开授权媒体链接解析、本地转码与字幕编辑；Cobalt 和 FFmpeg 引擎均需独立验收启用，字幕转换可本地执行。",
    "links": [
      {
        "href": "/toolbox/media.html",
        "label": "视频与音频下载"
      },
      {"href": "/toolbox/media-local.html", "label": "本地媒体处理"},
      {"href": "/toolbox/media-subtitles.html", "label": "字幕工作台"}
    ]
  },
  {
    "title": "云端 AI 试运行",
    "description": "独立可选入口，默认关闭，需管理员配置和授权；不自动发送研究资料。",
    "links": [
      {
        "href": "/hosted-ai/",
        "label": "进入云端 AI 试运行"
      }
    ]
  },
  {
    "title": "AI 全学科智能组卷",
    "description": "文字、PDF、Office、图片、拍照、字幕、模型 API、模拟试卷、知识总结与评分。",
    "links": [
      {
        "href": "/exam-ai/",
        "label": "进入 AI 全学科组卷"
      }
    ]
  },
  {
    "title": "数学研究与 Lean",
    "description": "未解问题、形式化、研究资料、协作、成果审查。",
    "links": [
      {
        "href": "/open-math/problems/",
        "label": "数学难题与 Lean 目录"
      },
      {
        "href": "/open-math/local/",
        "label": "独立研究中心"
      }
    ]
  },
  {
    "title": "智能助手与专业出版",
    "description": "AI 对话、公式、图形、论文排版、原生 Office 成果。",
    "links": [
      {
        "href": "/latex.html#rhPublication",
        "label": "智能助手、LaTeX 与 Office"
      }
    ]
  },
  {
    "title": "数学、数据与实验",
    "description": "符号计算、数值计算、实验统计、仿真和结果导出。",
    "links": [
      {
        "href": "/latex.html#rhMathConsole",
        "label": "专业数学"
      },
      {
        "href": "/research-compute.html#rhResearchConsole",
        "label": "科研计算"
      }
    ]
  }
].map(card=>Object.freeze({...card,links:Object.freeze(card.links.map(link=>Object.freeze(link)))})));
export const PLATFORM_REQUIRED_ROUTES=Object.freeze(["/exam/","/exam-live/","/exam-ai/","/toolbox/","/research-projects.html","/pdf-collector/","/hosted-ai/","/toolbox/media.html","/toolbox/media-local.html","/toolbox/media-subtitles.html","/toolbox/mdnice.html"]);
export const PLATFORM_AUXILIARY_FILES=Object.freeze(["pdf-collector/index.html","pdf-collector/rhmath-pdf-collector.py","pdf-collector/START-RHMATH-PDF.cmd","hosted-ai/index.html","hosted-ai/app.mjs","hosted-ai/style.css","toolbox/media.html","toolbox/media.js","toolbox/media-queue.js","toolbox/media-local.html","toolbox/media-local.js","toolbox/media-local-core.js","toolbox/media-subtitles.html","toolbox/media-subtitles.js","toolbox/media-subtitles-core.js","toolbox/media-timeline.js","toolbox/media-timeline-core.js","toolbox/mdnice.html","toolbox/mdnice.js","toolbox/mdnice-core.js","toolbox/mdnice-config.json","toolbox/mdnice-library.js","toolbox/mdnice-formula.js"]);
export function platformCardsHtml(escape){
 return PLATFORM_CARDS.map(card=>`<article class="tile"><h3>${escape(card.title)}</h3><p>${escape(card.description)}</p>${card.links.map(link=>`<a href="${escape(link.href)}">${escape(link.label)}</a>`).join(" · ")}</article>`).join("");
}
