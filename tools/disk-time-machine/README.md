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

## 后续工作
Windows 实机与大型目录性能测试，MFT/USN 监控、快照保留策略、磁盘分配大小、中文 GUI、白名单、官方维护工具清理入口、恢复机制。当前仅为独立本地命令行原型，不声称已集成网站或打包 EXE。
