# 弱水·磁盘时光机（只读原型）

本地 Python 3.10+ 标准库工具，无第三方依赖、无网络请求、无删除功能。不要求管理员权限。浏览器不能全盘扫描，本引擎将作为将来桌面界面的基础。

## Windows PowerShell 使用示例
在本目录打开 PowerShell，先扫描指定盘或目录：

```powershell
py -3 disk_time_machine.py scan 'C:\'
py -3 disk_time_machine.py recent 'C:\' --days 15
py -3 disk_time_machine.py compare 'C:\' --days 7
py -3 -m unittest -v
```

周期固定为 7、15、30、90、180、365 天。recent 仅列出现存文件中修改时间符合条件者，不能重建过去净增长。compare 以同一根目录的最新快照为终点，选择距离目标日期不超过一天的历史快照；不存在时返回 insufficient_history。任何扫描错误使快照对比返回 incomplete_scan，避免将权限错误当作删除。建议每日运行扫描命令，任务计划程序配置尚未自动化。

## 安全设计
- 默认只读取元数据，不读取文件内容；SQLite 保存路径、逻辑长度、修改时间和规则分类，存放在 LOCALAPPDATA/Ruoshui/DiskTimeMachine，默认不会上传。
- 跳过符号链接、重解析点和历史数据库自身；权限错误计数，扫描结果可能不完整。
- protected 为保护候选，review_temp / review_regenerable 仍需人工确认，unknown 默认不清理；任何标签均不构成删除授权。
- 输出 JSON，包含增量分类、容量变化最大的前100个路径、前30个一级目录、风险分类；全部字节均为逻辑文件长度而非磁盘物理占用。
- 路径改名计为旧路径移除、新路径新增；不识别硬链接、稀疏文件、NTFS 压缩、文件创建过程或瞬时变化。不是 VSS 原子快照。
- 数据库本身含敏感文件路径；不要公开上传。首次安装无法精确还原历史快照。


## v0.2：卷空间与 USN 只读日志
- 新快照额外保存整卷总容量与剩余空间，允许在文件级扫描不完整时单独报告整卷变化；旧快照缺少采样时明确提示。设备编号和容量只是初步一致性校验，不是唯一卷标识。跳过数量变化时拒绝输出文件级净增长；数量相等并不能证明覆盖集合相同。
- NTFS 可选日志工具不修改磁盘日志，不自动提权，不支持非 NTFS 卷；权限不足时报告 unavailable，普通扫描仍可使用。
- PowerShell 查询：`py -3 ntfs_journal.py C:`
- 使用查询返回的 journal_id 和 next_usn 保存为本地检查点，稍后运行 `py -3 ntfs_journal.py C: --journal-id <ID> --start <USN>`。每次最多读取指定批数，返回新游标。日志换代、历史滚动丢失、游标异常都有单独状态；不能将事件等同于容量变化。当前未自动保存检查点，不解析完整文件路径，不支持 V3 记录，尚未接入快照引擎。
- 自动测试工作流包含 Windows/Linux 与 Python 3.10/3.13；单元测试使用临时文件与合成日志缓冲区，并不证明真实 NTFS 读取已通过。
- 接口参考：[USN 日志查询](https://learn.microsoft.com/en-us/windows/win32/api/winioctl/ni-winioctl-fsctl_query_usn_journal)、[日志缓冲区解析](https://learn.microsoft.com/en-us/windows/win32/fileio/walking-a-buffer-of-change-journal-records)、[日志标识](https://learn.microsoft.com/en-us/windows/win32/fileio/using-the-change-journal-identifier)。


## v0.3：中文桌面原型、风险目录库与日志检查点
- Windows 安装含 Tkinter 的 Python 3.10+ 后，在本目录运行 `py -3 desktop.py`。选择磁盘或目录、建立快照，再查看近期修改或历史净增长；支持六个周期、文件明细与风险解释。扫描线程不阻塞界面；没有清理按钮，不需要联网。
- `py -3 journal_tracker.py C:` 首次只记录当前日志游标；之后执行相同命令，读取有限批次并在同一 SQLite 事务中保存事件计数和新游标。不会保存 USN 记录中的文件名；普通扫描历史仍保存文件路径。日志失效、卷变化、未知记录或非法游标均不前移，且不自动重置。尚未配置定时轮询或恢复检查点界面。
- 风险目录库识别 19 种目录模式，覆盖浏览器用户资料、微信 QQ、Docker、npm/pip、Gradle、本地模型、Steam、同步盘、个人资料等。规则只提供建议，命中保护规则优先；不保证识别所有软件版本。新快照应用新规则，旧快照保留当时分类，桌面展示重新解释当前路径。
- 此版本没有 MFT 枚举、完整 USN 路径映射、物理分配大小统计、EXE 安装包，也未接入百宝箱网页。桌面界面需 Windows 人工验收；合成 USN 单元测试不能代替底层真机验证。


## v0.4：深度存储统计、保护目录、趋势与 EXE 预览构建

- 普通扫描保持默认；`py -3 disk_time_machine.py scan 'C:\' --detailed` 启用额外存储字节和硬链接身份采样，可能较慢。Windows GetCompressedFileSizeW 对压缩和稀疏文件有帮助，但普通文件可能返回逻辑长度，不代表簇分配大小。仅对已知设备和文件身份、且已获取存储值的对象去重汇总；未测量或身份未知的对象不计入汇总。所有指标均非可释放空间。
- `py -3 disk_time_machine.py protect 'D:\Research'` 将目录及子目录加入本地保护名单，在新快照中优先标记保护；桌面版可直接选择目录后点击保护按钮。现阶段不支持名单删除和旧快照重分类。名单只涉及风险提示，不执行删除。
- `py -3 disk_time_machine.py trend 'C:\' --days 90` 查询已有实际卷容量采样；桌面版增加趋势图，换卷、容量改变及缺失采样处不直接连线。不生成伪造的日期数据。
- GitHub Actions 在四组测试通过后运行 Windows 桌面冒烟测试、PyInstaller 独立 EXE 构建、EXE 启动测试、SHA256 校验与预览产物上传。产物为未签名测试版，保留14天；并非正式发布。
- 日常快照可由用户在 Windows 任务计划程序中手动设置每日运行 `py -3 disk_time_machine.py scan 'C:\'`，设置正确的工作目录；当前不自动创建计划任务，不需要管理员权限。尚无数据库自动保留/压缩机制，暂不建议频繁全盘深度扫描。
- [微软 GetCompressedFileSizeW](https://learn.microsoft.com/zh-cn/windows/win32/api/fileapi/nf-fileapi-getcompressedfilesizew)；[FILE_STANDARD_INFO](https://learn.microsoft.com/en-us/windows/win32/api/winbase/ns-winbase-file_standard_info)。后续改进包括基于句柄的分配长度、稳定卷标识、MFT 扫描、完整目录树及数据保留策略。


## v0.5：目录逐层分析与维护预览

- 桌面“目录分析”从最近快照聚合直接子目录和文件的逻辑长度，按大小显示前100项；双击进入目录，返回上级继续浏览。没有快照时提示先扫描；扫描存在遗漏时标明不完整。只查看已有快照，不重复扫描磁盘。暂未实现矩形图。
- “空间增长提醒”比较最近两次有效整卷容量采样，默认增长阈值5 GiB；不假设采样恰好相隔一天，暂不提供系统通知。
- “历史保留预览”默认400天，至少366天，始终保留各扫描根的最新记录；展示候选历史快照和数据库页占用，不删除记录、不压缩数据库、不操作用户文件。
- 每日扫描入口：`py -3 daily_scan.py 'C:\' --min-hours 24`。用户可手动在 Windows 任务计划程序中配置，每日启动一次，使用单实例策略（如果任务已运行则不启动新实例）。该脚本只在最近快照达到间隔后执行普通扫描，并返回增长检测报告。未自动注册任务、未实现跨进程互斥，也未打包到 GUI EXE 的命令行入口。
- v0.4 的 Windows 回归测试中，系统临时目录使未保护的测试文件被正确识别成临时文件候选。v0.5 改为比较同一路径的基础分类并确认不会错误命中自定义保护目录。保留原有安全规则和其他断言。待重新验证全部测试和 EXE 构建。


## v0.6：容量矩形图、安全复核与本地备份

- 目录分析后点击“容量矩形图”，面积按真实逻辑字节分割，包含未展示条目的合计面积；零字节不绘制，点击显示名称和逻辑长度。面积不是可释放空间。
- 在近期修改或历史变化列表选中当前文件，点击“选中文件复核”。只读检查自定义保护、祖先重解析点、特殊文件、硬链接、离线/召回属性、当前风险、最新快照中长度与修改时间、默认7天修改年龄。结果只允许人工复核或阻断，永远不授权删除。并发替换、程序占用和备份状态仍未完全验证。
- 增加20条目录模式，累计39条，覆盖更多浏览器、开发环境、同步盘、邮件、国产通讯工具、着色器缓存及游戏存档。规则不是100种软件全覆盖，也不保证每个软件版本路径相同。
- 使用 `py -3 history_backup.py "源数据库完整路径" "新备份文件完整路径"` 执行 SQLite 一致性备份并检查完整性，拒绝覆盖已有文件；失败产物需人工核查。备份包含敏感路径，须存放在本地安全位置。尚未实现 GUI 备份、恢复、自动压缩或清理。
- 新增矩形面积、越界、保护目录、修改后阻断、硬链接、备份不覆盖等回归测试。MFT 底层枚举、自动注册计划任务、系统通知、在线更新及正式下载页仍待实现。


## v0.7：MFT 枚举探测及102条目录模式

- 新增 `py -3 mft_index.py C: --max-batches 64`，使用 Windows FSCTL_ENUM_USN_DATA 有界枚举 NTFS 记录；候选路径依赖真实根文件引用号，拒绝歧义、孤儿、循环、重解析点和非法名称。默认不保存候选路径，不读取文件内容，不写入容量快照。权限不足或非 NTFS 时回退普通扫描；仅支持 V2 记录。
- 桌面增加“NTFS 枚举探测”“USN 变更检查”“按日建立快照”三个入口；前两项要求输入本地盘符 C: 或 C:\。按日快照手动调用每日扫描逻辑，不注册后台任务。
- 软件目录模式由39条增加到102条；覆盖科研文献、TeX、开发工具、通讯工具、同步资料、创作软件、游戏及虚拟机等。规则首段索引避免逐条遍历，并保留保护优先级。路径规则数量不等于软件数量；新增目录模式未经各软件版本真实安装逐一验证。
- 目前 MFT 不提供历史文件长度，不验证所有硬链接路径或记录与实时文件身份的一致性，不是完整 MFT 极速容量扫描；USN 未接入增量快照更新。尚无自动删除、隔离恢复、后台计划注册、系统通知、正式安装签名或下载页。
- 官方接口参考：[MFT 枚举](https://learn.microsoft.com/zh-cn/windows/win32/api/winioctl/ni-winioctl-fsctl_enum_usn_data)、[枚举参数](https://learn.microsoft.com/zh-cn/windows/win32/api/winioctl/ns-winioctl-mft_enum_data_v0)、[V2记录](https://learn.microsoft.com/en-us/windows/win32/api/winioctl/ns-winioctl-usn_record_v2)。


## v0.8：真实句柄核验、独立定时调用与隔离预览

- 使用 GetFileInformationByHandle 与 GetFileInformationByHandleEx(FileStandardInfo) 查询同一只读句柄的卷序列号、文件引用、逻辑长度、分配长度、链接数。MFT 探测可指定 `--verify-limit 1000`（桌面勾选深度扫描时开启），仅汇总身份一致、非目录、非重解析及非离线文件的样本。抽样不是整盘容量，不保证枚举覆盖、原子性或速度优势。
- 独立 EXE 现提供无 GUI 的定时入口：在 Windows 任务计划程序中自行创建每日任务，程序指定 EXE 的完整路径，参数填写 `--scheduled-scan C:\`，使用普通用户权限、不要启动并行实例。源代码版可运行 `py -3 desktop.py --scheduled-scan C:\`。任务达到24小时间隔才扫描；最近报告写入 LOCALAPPDATA/Ruoshui/DiskTimeMachine/last-scheduled-run.json。桌面可查看报告，不主动注册或修改系统计划任务。
- 隔离预览模块对候选逐一调用安全复核，输出候选及阻断理由，不移动、复制、删除文件，不声称支持恢复。尚未接入批量图形界面。
- 新增 Windows 临时文件的真实句柄测试，以及打包后 EXE 的定时入口冒烟测试。尚需实际 CI、用户电脑实机验证。仍未实现完整 MFT 快照、USN 增量写入、Windows 通知、可恢复隔离、正式下载页或在线更新。
- 接口参考：[同句柄身份](https://learn.microsoft.com/en-us/windows/win32/api/fileapi/ns-fileapi-by_handle_file_information)、[分配长度](https://learn.microsoft.com/en-us/windows/win32/api/winbase/ns-winbase-file_standard_info)。


## v0.9：可操作的定时配置、批量复核和性能基准

- Windows 桌面点击“导出定时任务”，选择存在的本地扫描目录、每日时间（默认03:00）与新 XML 文件。配置使用普通用户权限、每日触发、禁止并行实例、允许错过后启动、4小时执行上限及电池限制。导出不注册任务，不覆盖已有文件；需在 Windows 任务计划程序手工导入并选择当前用户，检查实际运行。没有真实 Windows 任务导入验收前不保证所有系统版本兼容。
- 近期修改文件或历史净增长列表支持多选；点击“批量隔离预览”展示候选逻辑字节及每个路径的阻断理由。不会复制、移动、删除或隔离任何文件，也不提供恢复操作。
- 子目录分析使用 SQLite 路径主键前缀区间查询，保留实际路径中的百分号、下划线及中文；根目录统计仍需遍历该快照的全部记录。
- 使用 `py -3 benchmark.py --files 10000` 创建临时测试目录，实测普通扫描耗时、文件数每秒、重扫与七天对比耗时、数据库页大小，并单独测试合成 MFT 记录的路径映射耗时。Windows CI 自动运行万文件基准并上传 JSON。该基准不扫描真实用户磁盘，不是全盘 MFT 性能结果。
- 桌面采用统一 ttk 主题、较高表格行距及较宽的最小窗口。商业级排版及真实多分辨率验证仍待完成。
- 完整 MFT 容量快照、USN 增量写入、自动注册任务、系统通知、实际可恢复隔离、正式发布及在线更新均未完成。

## 后续工作
Windows 实机与大型目录性能测试，MFT/USN 监控、快照保留策略、磁盘分配大小、中文 GUI、白名单、官方维护工具清理入口、恢复机制。当前仅为独立本地命令行原型，不声称已集成网站或打包 EXE。
