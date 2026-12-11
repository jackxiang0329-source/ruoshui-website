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

## 后续工作
Windows 实机与大型目录性能测试，MFT/USN 监控、快照保留策略、磁盘分配大小、中文 GUI、白名单、官方维护工具清理入口、恢复机制。当前仅为独立本地命令行原型，不声称已集成网站或打包 EXE。
