# v1.0 候选版发布验收门槛

候选版本只提供本地只读扫描、历史统计、人工复核及历史库备份。未完成的功能不得写入稳定版本宣传。

## 已有证据

- v0.9：Windows/Linux 两种 Python 版本测试通过；Windows EXE 启动、定时扫描冒烟测试通过。
- v0.9：Windows CI 普通扫描10000临时文件耗时0.4801907秒；历史重扫及比较0.4840086秒；合成 MFT 路径映射0.0690985秒。非真实全盘性能。
- 证据：[Actions #48732666939](https://github.com/jackxiang0329-source/ruoshui-website/actions/runs/48732666939)。

- RC10：七组 CI 通过，真实 USN 文件增长影子对照8192字节，与完整扫描一致；仅限已知夹具身份，不代表通用增量写入。见 [RC10 日志](https://github.com/jackxiang0329-source/ruoshui-website/actions/runs/48749560726)。
- 百万真实文件专项通过：普通扫描41.031秒，重扫及七日比较41.874秒，两份快照数据库111906816字节。[报告](https://github.com/jackxiang0329-source/ruoshui-website/actions/runs/48749489307)。不包括文件生成耗时。
- RC11 七组任务通过，USN 扩容、截断、等长覆盖影子对照均一致，重命名正确回退。[报告](https://github.com/jackxiang0329-source/ruoshui-website/actions/runs/48750295144)。
- RC12 七组 CI 成功，打包 EXE 九项端到端临时夹具自检全部通过。[证据](https://github.com/jackxiang0329-source/ruoshui-website/actions/runs/48775328884)。
- RC13 七组 CI 全部通过，真实 Tk 九项交互验收、打包 EXE 九项自检及摘要校验全部通过。[证据](https://github.com/jackxiang0329-source/ruoshui-website/actions/runs/48786691999)。
- 只读候选版可以单独验收；实验性 MFT/USN 功能不作为稳定功能宣传，实际隔离、自动删除和自动更新不在只读首发范围内。

## 本候选版待验收

- [ ] 当前提交四组单元测试及 Windows EXE 构建全部通过，版本清单与 SHA256 一致。
- [ ] Windows 10、11 普通用户真实机器运行、长路径及中文路径、不同 DPI 与窗口尺寸。
- [ ] 权限不足、重解析点、硬链接、同步盘、外接盘、磁盘替换、空间不足、断电或中断时的安全行为。
- [ ] 文件搜索、风险筛选、分页一致性、容量概览、目录树、趋势图和矩形图人工验收。
- [ ] 手动导入计划任务并验证实际执行、重复任务与断电恢复。
- [ ] 数据库一致性备份、恢复演练、长期增长及磁盘占用测试。
- [x] 十万与百万真实临时文件基准（上述历史 CI 证据）。
- [ ] 当前提交 EXE 端到端自检及报告。
- [ ] 实验性全卷 MFT/通用 USN 增量能力独立验收，不纳入只读首发功能承诺。
- [ ] 分发来源、发布说明、签名策略、安全审查及回滚流程确认。

## 明确排除

MFT 完整容量快照、USN 增量快照写入、实际隔离和恢复、自动删除、系统通知、自动更新、生产站点下载入口仍未完成。预览版不得宣传为已实现这些功能。任何清理操作须独立设计、审查及验证；现有预览不移动或删除用户文件。

## 预览 Release 草稿门槛

- 已增加独立发布准备模块和手动工作流，核验指定 push 构建的提交号、工作流来源、七组任务、EXE 和 GUI 验收报告、EXE SHA256 及候选版本。
- 工作流仅创建未签名预览 Release 草稿，不自动公开、不覆盖已有版本、不标为最新稳定版。手动触发仍需工作流进入默认分支；开发分支另设仅限 RC13 的显式草稿请求，要求精确提交信息及固定 JSON（draft=true、publish=false），普通提交不创建 Release。默认参数固定为通过验收的 RC13（run 48786691999、commit 52fa885e3067d8459b23480602fcfaeba36259f2）。
- 若 Actions 临时产物已过期，必须重新完成验收并指定新构建，禁止换用未验收文件。
- 真实 Windows 10/11 设备验收、人工安全审查和签名策略仍为公开正式发布前的门槛。

## 真实发布产物校验证据

- 首次开发分支专用 push 仅运行 verify，未创建 Release 草稿。实际校验运行 [48789024453](https://github.com/jackxiang0329-source/ruoshui-website/actions/runs/48789024453) 已通过，draft-release 正确跳过。
- 已从 RC13 原始构建 48786691999 下载真实 EXE 与两个验收报告，通过来源、提交号、七组任务及摘要核验，生成独立 ZIP 13038272 字节，并成功上传 [verified-preview-release](https://github.com/jackxiang0329-source/ruoshui-website/actions/runs/48789024453/artifacts/16523958596)。
- 该产物仍是14天临时 Actions 下载，不是永久公开 Release。显式 RC13 草稿请求已触发 [48789563909](https://github.com/jackxiang0329-source/ruoshui-website/actions/runs/48789563909)，verify 与 draft-release 均已成功；发布 ZIP SHA256 校验通过，真实 Release 草稿已创建：[草稿入口](https://github.com/jackxiang0329-source/ruoshui-website/releases/tag/untagged-9a3b6a99cacd90c0a4c3)。未公开，真实用户设备验收仍未执行。

## 已上传草稿资产复核

- [实际审计 48790389133](https://github.com/jackxiang0329-source/ruoshui-website/actions/runs/48790389133) 从 Release 草稿下载两个真实资产，验证 ZIP、EXE、来源和十八项报告，结果 ok；草稿仍未公开，签名为 false。
- 固定 ZIP SHA256：72d6ab769dbd558063a1b990bde2e0e7c1e142f45c16b6ca933fa81502f99b88。
- 固定 EXE SHA256：0182d39a92fb2f51a58ff214987b5d9c2707631ef4b190e11c9dbbf48afc0f57。
- [实机验收与回滚手册](USER_ACCEPTANCE.md) 已编写，测试结果待填写。禁止把 CI 或草稿审计当作用户设备验收。公开发布、主分支合并及生产部署尚未完成。

## 下载与校验

通过项目 Actions 的成功构建下载 Windows 预览 ZIP，包含 EXE、SHA256SUMS.txt、version.json（本候选版新增）。预览文件保留14天，可能要求登录。使用 PowerShell Get-FileHash 检查 EXE 与清单一致；未签名不代表可信来源已验证。不要绕过安全软件警告。正式发布必须另行验收，不把 Actions 临时产物当作永久下载链接。
