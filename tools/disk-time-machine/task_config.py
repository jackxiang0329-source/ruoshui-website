"""导出 Windows 任务计划程序 XML；只生成配置，不注册或运行任务。"""
import datetime as dt
import re
import subprocess
import sys
import xml.etree.ElementTree as ET
from pathlib import PureWindowsPath, Path

NS="http://schemas.microsoft.com/windows/2004/02/mit/task"
ET.register_namespace("",NS)

def local_path(value):
    p=PureWindowsPath(value)
    if not p.is_absolute() or len(p.drive)!=2 or p.drive[1]!=":" or ".." in p.parts:
        raise ValueError("必须使用本地盘符绝对路径")
    if any(c in str(p) for c in '\x00\r\n"<>|?*'):
        raise ValueError("路径含非法字符")
    return str(p)

def task_xml(root,executable,at="03:00",script=None,start_date=None):
    root=local_path(root)
    executable=local_path(executable)
    if not re.fullmatch(r"(?:[01]\d|2[0-3]):[0-5]\d",at):
        raise ValueError("时间格式为 HH:MM")
    if PureWindowsPath(executable).suffix.casefold() not in (".exe",".com"):
        raise ValueError("程序必须是本地可执行文件")
    args=([local_path(script)] if script else [])+["--scheduled-scan",root]
    start_date=start_date or dt.date.today()
    task=ET.Element(f"{{{NS}}}Task",{"version":"1.2"})
    def node(parent,name,value=None,attrs=None):
        e=ET.SubElement(parent,f"{{{NS}}}{name}",attrs or {})
        if value is not None:
            e.text=str(value)
        return e
    registration=node(task,"RegistrationInfo")
    node(registration,"Description","弱水磁盘时光机：普通用户只读扫描；每天一次，不启动并行实例。导入时请选择当前账户。")
    triggers=node(task,"Triggers")
    trigger=node(triggers,"CalendarTrigger")
    node(trigger,"StartBoundary",start_date.isoformat()+"T"+at+":00")
    node(trigger,"Enabled","true")
    interval=node(trigger,"ScheduleByDay")
    node(interval,"DaysInterval","1")
    principals=node(task,"Principals")
    principal=node(principals,"Principal",attrs={"id":"Author"})
    node(principal,"LogonType","InteractiveToken")
    node(principal,"RunLevel","LeastPrivilege")
    settings=node(task,"Settings")
    node(settings,"MultipleInstancesPolicy","IgnoreNew")
    node(settings,"DisallowStartIfOnBatteries","true")
    node(settings,"StopIfGoingOnBatteries","true")
    node(settings,"StartWhenAvailable","true")
    node(settings,"Enabled","true")
    node(settings,"ExecutionTimeLimit","PT4H")
    actions=node(task,"Actions",attrs={"Context":"Author"})
    execute=node(actions,"Exec")
    node(execute,"Command",executable)
    node(execute,"Arguments",subprocess.list2cmdline(args))
    node(execute,"WorkingDirectory",str(PureWindowsPath(executable).parent))
    return ET.tostring(task,encoding="utf-16",xml_declaration=True)

def export_task(destination,root,at="03:00"):
    exe=sys.executable
    script=None if getattr(sys,"frozen",False) else str(Path(__file__).with_name("desktop.py").resolve())
    content=task_xml(root,exe,at,script)
    # 新建专用文件，不覆盖已有 XML 或其他资料。
    with Path(destination).open("xb") as f:
        f.write(content)
    return str(destination)
