"""弱水磁盘时光机：本地中文桌面只读界面（Tkinter）。"""
import os
import queue
import threading
from pathlib import Path
import tkinter as tk
from tkinter import ttk, filedialog, simpledialog, messagebox
from disk_time_machine import open_db, scan, recent, compare, classify, PERIODS, trend
from storage_metrics import add_protected
from risk_catalog import explain
from analysis_views import directory_view, growth_alert, retention_preview
from treemap import rectangles
from safety_review import review
from isolation_plan import preview
from task_config import export_task
from snapshot_dashboard import overview,search
from risk_catalog import LABELS
from history_backup import backup
from history_maintenance import inspect_history,compact_copy
from history_archive import plan as archive_plan, archive_copy
from mft_index import probe
from journal_tracker import poll
from journal_audit import audited_scan
from daily_scan import daily
from scheduled_entry import main as scheduled_main
from acceptance import main as acceptance_main
import json

STATUS={"ok":"完成","partial":"扫描不完整","no_snapshot":"请先扫描",
        "insufficient_history":"历史快照不足","incomplete_scan":"扫描存在遗漏",
        "coverage_changed":"扫描覆盖变化","coverage_unknown":"旧快照覆盖范围未验证","volume_changed":"磁盘身份或容量变化"}

def format_bytes(n):
    if n is None:
        return "—"
    sign="-" if n<0 else ""
    n=abs(n)
    for unit in ("B","KiB","MiB","GiB","TiB"):
        if n<1024 or unit=="TiB":
            return f"{sign}{n:,.1f} {unit}"
        n/=1024

class App:
    def __init__(self, window):
        self.window=window
        window.title("弱水 · 磁盘时光机")
        window.geometry("1280x760")
        window.minsize(1050,620)
        style=ttk.Style(window)
        if "clam" in style.theme_names():
            style.theme_use("clam")
        style.configure("Treeview",rowheight=27)
        style.configure("TButton",padding=(7,5))
        self.db_path=Path(os.environ.get("LOCALAPPDATA",str(Path.home())))/"Ruoshui"/"DiskTimeMachine"/"history.sqlite3"
        self.root=tk.StringVar(value=os.path.expanduser("~"))
        self.period=tk.StringVar(value="30")
        self.message=tk.StringVar(value="选择目录，建立首个快照。所有操作均为只读。")
        self.results=queue.Queue()
        self.busy=False
        self.view_folder="."
        self.view_root=None
        self.directory_rows={}
        self.map_entries=[]
        self.review_rows={}
        self.review_root=None
        self.detailed=tk.BooleanVar(value=False)
        self.search_keyword=tk.StringVar()
        self.search_risk=tk.StringVar(value="全部")
        self.search_min=tk.StringVar(value="0")
        self.search_page=None
        frame=ttk.Frame(window,padding=16)
        frame.pack(fill="both",expand=True)
        ttk.Label(frame,text="弱水 · 磁盘时光机",font=("Segoe UI",20,"bold")).pack(anchor="w")
        ttk.Label(frame,text="真实文件扫描 / 历史增量 / 重要数据保护").pack(anchor="w",pady=(0,12))
        controls=ttk.Frame(frame)
        controls.pack(fill="x")
        self.entry=ttk.Entry(controls,textvariable=self.root)
        self.entry.pack(side="left",fill="x",expand=True)
        self.pick=ttk.Button(controls,text="选择目录",command=self.choose)
        self.pick.pack(side="left",padx=6)
        self.period_box=ttk.Combobox(controls,textvariable=self.period,values=[str(x) for x in PERIODS],width=5,state="readonly")
        self.period_box.pack(side="left")
        ttk.Label(controls,text="天").pack(side="left")
        buttons=ttk.Frame(frame)
        buttons.pack(fill="x",pady=12)
        self.buttons=[]
        for title,mode in (("建立快照","scan"),("近期修改文件","recent"),("历史净增长","compare"),("历史趋势","trend"),("保护所选目录","protect")):
            b=ttk.Button(buttons,text=title,command=lambda m=mode:self.run(m))
            b.pack(side="left",padx=(0,8))
            self.buttons.append(b)
        secondary=ttk.Frame(frame)
        secondary.pack(fill="x",pady=(0,8))
        for title,callback in (("目录分析",lambda:self.run("directory")),
                               ("返回上级",self.parent_directory),
                               ("容量矩形图",self.show_treemap),
                               ("选中文件复核",self.review_selected),
                               ("空间增长提醒",lambda:self.run("alert")),
                               ("历史保留预览",lambda:self.run("retention"))):
            b=ttk.Button(secondary,text=title,command=callback)
            b.pack(side="left",padx=(0,8))
            self.buttons.append(b)
        advanced=ttk.Frame(frame)
        advanced.pack(fill="x",pady=(0,8))
        for title,mode in (("NTFS 枚举探测","mft"),("USN 变更检查","usn"),("日志审计扫描","audit-scan"),("按日建立快照","daily"),("定时运行报告","scheduled-report")):
            b=ttk.Button(advanced,text=title,command=lambda m=mode:self.run(m))
            b.pack(side="left",padx=(0,8))
            self.buttons.append(b)
        for title,callback in (("导出定时任务",self.export_schedule),("批量隔离预览",self.batch_review)):
            b=ttk.Button(advanced,text=title,command=callback)
            b.pack(side="left",padx=(0,8))
            self.buttons.append(b)
        maintenance=ttk.Frame(frame)
        maintenance.pack(fill="x",pady=(0,8))
        filters=ttk.Frame(frame)
        filters.pack(fill="x",pady=(0,8))
        for title,callback in (("磁盘概览",lambda:self.run("overview")),("备份历史库",self.backup_history),("历史库诊断",lambda:self.run("diagnostics")),("压缩备份",self.compact_history),("历史精简预览",lambda:self.run("archive-preview")),("生成精简副本",self.archive_history)):
            b=ttk.Button(maintenance,text=title,command=callback)
            b.pack(side="left",padx=(0,8))
            self.buttons.append(b)
        ttk.Label(filters,text="路径").pack(side="left")
        self.keyword_entry=ttk.Entry(filters,textvariable=self.search_keyword,width=15)
        self.keyword_entry.pack(side="left",padx=3)
        self.risk_box=ttk.Combobox(filters,textvariable=self.search_risk,values=["全部",*LABELS.values()],width=20,state="readonly")
        self.risk_box.pack(side="left",padx=3)
        ttk.Label(filters,text="≥ MiB").pack(side="left")
        self.min_entry=ttk.Entry(filters,textvariable=self.search_min,width=5)
        self.min_entry.pack(side="left",padx=3)
        for title,callback in (("搜索",self.start_search),("上一页",lambda:self.page_search(-1)),("下一页",lambda:self.page_search(1))):
            b=ttk.Button(filters,text=title,command=callback)
            b.pack(side="left",padx=2)
            self.buttons.append(b)
        self.detail_toggle=ttk.Checkbutton(frame,text="深度扫描（存储量及硬链接，较慢）",variable=self.detailed)
        self.detail_toggle.pack(anchor="w",pady=(0,8))
        self.progress=ttk.Progressbar(buttons,mode="indeterminate")
        self.progress.pack(side="right",fill="x",expand=True)
        ttk.Label(frame,textvariable=self.message,wraplength=950).pack(anchor="w",pady=(0,10))
        table_frame=ttk.Frame(frame)
        table_frame.pack(fill="both",expand=True)
        self.table=ttk.Treeview(table_frame,columns=("path","size","app","risk"),show="headings",selectmode="extended")
        for key,title,width in (("path","文件路径",380),("size","容量 / 增量",110),("app","归属",130),("risk","风险提示",180)):
            self.table.heading(key,text=title)
            self.table.column(key,width=width,minwidth=70,stretch=(key=="path"))
        scrollbar=ttk.Scrollbar(table_frame,orient="vertical",command=self.table.yview)
        self.table.configure(yscrollcommand=scrollbar.set)
        self.table.pack(side="left",fill="both",expand=True)
        scrollbar.pack(side="right",fill="y")
        self.details=tk.StringVar(value="选择一行查看风险解释。")
        ttk.Label(frame,textvariable=self.details,wraplength=940).pack(anchor="w",pady=10)
        self.table.bind("<<TreeviewSelect>>",self.select)
        self.table.bind("<Double-1>",self.enter_directory)
        self.row_details={}
        window.protocol("WM_DELETE_WINDOW",self.close)
        window.after(100,self.drain)

    def choose(self):
        path=filedialog.askdirectory()
        if path:
            self.root.set(path)

    def run(self,mode,folder="."):
        if self.busy:
            return
        root=self.root.get().strip()
        if not root:
            self.message.set("请选择扫描目录。")
            return
        days=int(self.period.get())
        self.busy=True
        self.message.set("正在执行本地操作……")
        self.details.set("请等待当前操作结束；旧列表不能作为新的复核依据。")
        self.progress.start(15)
        for widget in [self.entry,self.pick,self.period_box,self.detail_toggle,self.keyword_entry,self.risk_box,self.min_entry,*self.buttons]:
            widget.configure(state="disabled")
        threading.Thread(target=self.worker,args=(mode,root,days,self.detailed.get(),folder),daemon=True).start()

    def worker(self,mode,root,days,detailed,folder):
        db=None
        try:
            db=open_db(self.db_path.resolve())
            if mode=="scan":
                result=scan(db,root,self.db_path.resolve(),detailed)
            elif mode=="audit-scan":
                result=audited_scan(db,root,self.db_path.resolve(),detailed)
            elif mode in ("mft","usn"):
                from ntfs_journal import normalize_drive
                drive=normalize_drive(root)
                result=probe(drive,verify_limit=256 if detailed else 0,id_verify_limit=256 if detailed else 0,recover_limit=64 if detailed else 0) if mode=="mft" else poll(db,drive)
            elif mode=="daily":
                result=daily(db,root,self.db_path.resolve())
            elif mode=="scheduled-report":
                p=self.db_path.parent/"last-scheduled-run.json"
                result=json.loads(p.read_text(encoding="utf-8")) if p.exists() else {"status":"no_report"}
            elif mode=="overview":
                result=overview(db,root)
            elif mode=="search":
                result=search(db,root,**folder)
            elif mode=="backup":
                result=backup(self.db_path.resolve(),folder)
            elif mode=="archive-preview":
                result=archive_plan(db)
            elif mode=="archive-copy":
                result=archive_copy(self.db_path.resolve(),folder)
            elif mode=="compact":
                result=compact_copy(self.db_path.resolve(),folder)
            elif mode=="diagnostics":
                result=inspect_history(self.db_path.resolve())
            elif mode=="review":
                result=review(db,root,folder)
            elif mode=="batch-review":
                result=preview(db,root,folder)
            elif mode=="directory":
                result=directory_view(db,root,folder)
            elif mode=="alert":
                result=growth_alert(db,root)
            elif mode=="retention":
                result=retention_preview(db)
            elif mode=="trend":
                result=trend(db,root,days)
            elif mode=="protect":
                result={"protected":add_protected(db,root)}
            elif mode=="recent":
                result=recent(db,root,days)
            elif mode=="compare":
                result=compare(db,root,days)
            else:
                raise ValueError("未知操作")
            self.results.put((mode,root,result,None))
        except Exception as exc:
            self.results.put((mode,root,None,str(exc)))
        finally:
            if db is not None:
                db.close()

    def drain(self):
        try:
            mode,root,result,error=self.results.get_nowait()
        except queue.Empty:
            pass
        else:
            self.busy=False
            self.progress.stop()
            for widget in [self.entry,self.pick,self.detail_toggle,self.keyword_entry,self.min_entry,*self.buttons]:
                widget.configure(state="normal")
            self.period_box.configure(state="readonly")
            self.risk_box.configure(state="readonly")
            if error:
                self.clear_result()
                self.message.set("操作失败："+error)
            else:
                try:
                    self.render(mode,root,result)
                except (KeyError,ValueError,TypeError,tk.TclError) as exc:
                    self.clear_result()
                    self.message.set("显示结果失败："+str(exc))
        self.window.after(100,self.drain)

    def clear_result(self):
        self.search_page=None
        self.review_rows.clear()
        self.review_root=None
        self.table.delete(*self.table.get_children())
        self.row_details.clear()
        self.directory_rows.clear()
        self.map_entries=[]
        self.view_root=None
        self.details.set("请重新执行查询或扫描。")

    def render(self,mode,root,result):
        if mode!="search":
            self.search_page=None
        if mode=="diagnostics":
            self.message.set("历史库诊断："+result["status"]+"；数据库 "+format_bytes(result["database_bytes"])+"；可重用页 "+format_bytes(result["unused_page_bytes"]))
            self.details.set(f"快照 {result['snapshots']} 个，文件记录 {result['records']} 条。"+result["note"])
            return
        if mode=="archive-preview":
            self.message.set(f"默认保留 {result['keep_days']} 天；保留完成快照 {result['retained_completed']} 个，精简候选 {result['removable_count']} 个。")
            self.details.set(result["note"])
            return
        if mode=="archive-copy":
            self.message.set(f"独立精简副本已创建；移除副本中 {result['removed_snapshots']} 个冗余快照，大小 "+format_bytes(result["bytes"]))
            self.details.set(result["note"])
            return
        if mode in ("backup","compact"):
            self.message.set("历史库备份完成："+result["destination"]+"；"+format_bytes(result["bytes"]))
            return
        if mode=="batch-review":
            self.show_batch_result(result)
            self.message.set("批量只读复核完成，未移动或删除文件。")
            return
        if mode=="scheduled-report":
            self.message.set("最近定时任务："+str(result.get("status","unknown")))
            self.details.set(json.dumps(result,ensure_ascii=False))
            return
        if mode in ("mft","usn","daily"):
            status=result.get("status","unknown")
            if mode=="mft":
                self.message.set(f"NTFS 枚举探测：{status}；记录数 {result.get('record_count','—')}；候选路径 {result.get('candidate_count','—')}。仅探测，不是容量快照。")
            elif mode=="usn":
                self.message.set(f"USN 变更检查：{status}；本批事件数 {result.get('record_count','—')}。事件数量不是文件容量。")
            else:
                s=result.get("scan",{})
                self.message.set("按日快照："+status+"；文件数 "+str(s.get("files","—"))+"；"+result.get("note",""))
            sample=result.get("verified_sample")
            by_id=result.get("verified_id_sample")
            recovery=result.get("recovery")
            details=[]
            if sample:
                details.append(f"路径核验 {sample['verified']}/{sample['attempted']}，分配长度样本 "+format_bytes(sample["allocation_bytes"]))
            if by_id:
                details.append(f"引用核验 {by_id['verified']}/{by_id['attempted']}，分配长度样本 "+format_bytes(by_id["allocation_bytes"]))
            if recovery:
                details.append(f"缺失路径恢复 {recovery['recovered']}/{recovery['attempted']}")
            if details:
                self.details.set("；".join(details)+"。两类样本可能重叠，不可相加，不代表整盘或可释放容量。")
            else:
                self.details.set(result.get("error") or result.get("note",""))
            return
        if mode=="review":
            self.message.set("只读安全复核完成；没有修改或删除任何文件。")
            self.details.set(("需人工复核：" if result["status"]=="manual_review" else "禁止作为清理候选：")+result["reason"])
            return
        self.review_rows.clear()
        self.review_root=None
        self.table.delete(*self.table.get_children())
        self.row_details.clear()
        self.directory_rows.clear()
        self.map_entries=[]
        self.view_root=None
        self.details.set("选择一行查看风险解释。")
        status=STATUS.get(result.get("status"),result.get("status","完成"))
        if mode=="overview":
            self.message.set(status+"。 快照逻辑大小："+format_bytes(result.get("logical_bytes"))+"；卷总量："+format_bytes(result.get("total_bytes"))+"；卷剩余："+format_bytes(result.get("free_bytes")))
            for r in result["risk_groups"]:
                self.table.insert("","end",values=(r["label"],format_bytes(r["logical_bytes"]),str(r["files"])+" 个文件",r["risk"]))
            self.details.set(result.get("note",""))
            return
        if mode=="search":
            if self.search_page is not None and "snapshot" in result:
                self.search_page["snapshot"]=result["snapshot"]
                self.search_page["matches"]=result["matches"]
            self.message.set(status+f"。匹配 {result['matches']} 项；显示 {result.get('offset',0)+1 if result['files'] else 0}–{result.get('offset',0)+len(result['files'])} 项。")
            self.review_root=root
            for r in result["files"]:
                detail=explain(os.path.join(root,r["path"]),r["risk"])
                key=self.table.insert("","end",values=(r["path"],format_bytes(r["logical_bytes"]),detail["app"],detail["label"]))
                self.review_rows[key]=r["path"]
                self.row_details[key]=detail["advice"]
            self.details.set(result.get("note",""))
            return
        if mode=="directory":
            self.view_root=root
            self.view_folder=result.get("folder",".")
            self.message.set(status+"。 "+self.view_folder+"： "+format_bytes(result.get("logical_bytes"))+"；双击目录继续查看。")
            self.map_entries=list(result.get("entries",[]))
            if result.get("other_bytes"):
                self.map_entries.append(dict(name="其他条目",logical_bytes=result["other_bytes"],kind="other"))
            for e in result.get("entries",[]):
                key=self.table.insert("","end",values=(e["name"],format_bytes(e["logical_bytes"]),"目录" if e["kind"]=="directory" else "文件",f"{e['files']} 个文件"))
                self.directory_rows[key]=e
                self.row_details[key]="逻辑长度统计，不代表可删除空间。"
            if result.get("other_bytes"):
                self.table.insert("","end",values=("其余条目",format_bytes(result["other_bytes"]),"未展开",""))
            return
        if mode=="retention":
            self.message.set(f"历史库占用 {format_bytes(result['database_pages_bytes'])}；保留 {result['keep_days']} 天，{result['candidate_count']} 个旧快照候选；本操作不删除。")
            for e in result["candidates"]:
                self.table.insert("","end",values=(e["root"],"—",e["time"],f"快照 #{e['id']}"))
            return
        if mode=="alert":
            if "delta_bytes" in result:
                prefix="达到增长阈值" if result["status"]=="alert" else "未达到增长阈值"
                self.message.set(prefix+"： "+format_bytes(result["delta_bytes"])+"；阈值 "+format_bytes(result["threshold_bytes"])+"；"+result["note"])
            else:
                self.message.set(status)
            return
        if mode=="protect":
            self.message.set("已保护目录及其子目录："+result["protected"]+"；下次扫描生效。")
            return
        if mode=="trend":
            self.message.set(status+"。"+result.get("note",""))
            self.show_trend(result.get("points",[]))
            return
        if mode in ("scan","audit-scan"):
            self.message.set(f"快照 #{result['snapshot']}：{result['files']:,} 个文件，逻辑大小 {format_bytes(result['logical_bytes'])}；卷剩余 {format_bytes(result.get('volume_free_bytes'))}；错误 {result['errors']}，跳过 {result['skipped']}。")
            if result.get("journal_audit"):
                a=result["journal_audit"]
                self.details.set("USN 审计："+a["status"]+"；事件数 "+str(a["event_count"])+"。"+a["note"])
            elif result.get("storage"):
                s=result["storage"]
                self.details.set(f"深度扫描：已识别对象的存储量 {format_bytes(s['known_unique_storage_bytes'])}；硬链接路径 {s['hardlink_paths']}；已识别 {s['identified_paths']}/{s['sampled_paths']}。非可释放容量。")
            return
        rows=result.get("top_changes",[]) if mode=="compare" else result.get("top_files",[])
        summary=status+"。"+result.get("note","")
        if "net_bytes" in result:
            summary+=" 路径级净变化："+format_bytes(result["net_bytes"])
        if "volume_used_delta_bytes" in result:
            summary+=" 整卷已用变化："+format_bytes(result["volume_used_delta_bytes"])
        if result.get("errors"):
            summary+=" 扫描错误："+str(result["errors"])
        self.message.set(summary)
        self.review_root=root
        for r in rows:
            path=os.path.join(root,r["path"])
            detail=explain(path,r.get("risk",classify(path)))
            if mode=="compare" and r.get("after") is None:
                detail["label"]="旧路径不再出现"
                detail["advice"]="仅表示此路径未出现在新快照中，可能已移除或改名，不代表可清理文件。"
            key=self.table.insert("","end",values=(r["path"],format_bytes(r.get("delta",r.get("logical_bytes"))),detail["app"],detail["label"]))
            self.row_details[key]=detail["advice"]
            if mode!="compare" or r.get("after") is not None:
                self.review_rows[key]=r["path"]

    def archive_history(self):
        if self.busy:
            return
        if not messagebox.askyesno("生成历史精简副本","仅在新建副本中精简历史快照。原库不会修改或替换；副本可能不再支持部分历史时点查询。是否继续？",parent=self.window):
            return
        target=filedialog.asksaveasfilename(parent=self.window,title="新建历史精简副本（保留原库）",defaultextension=".sqlite3")
        if target:
            self.run("archive-copy",target)

    def compact_history(self):
        if self.busy:
            return
        target=filedialog.asksaveasfilename(parent=self.window,title="新建压缩副本（保留原库）",defaultextension=".sqlite3")
        if target:
            self.run("compact",target)

    def backup_history(self):
        if self.busy:
            return
        target=filedialog.asksaveasfilename(parent=self.window,title="新建历史库备份（不覆盖）",defaultextension=".sqlite3")
        if target:
            self.run("backup",target)

    def start_search(self):
        if self.busy:
            return
        try:
            min_bytes=int(self.search_min.get())*1024**2
            if min_bytes<0:
                raise ValueError
        except ValueError:
            self.message.set("最小容量请输入非负整数 MiB。")
            return
        risk=next((k for k,v in LABELS.items() if v==self.search_risk.get()),"")
        self.search_page=dict(root=self.root.get().strip(),keyword=self.search_keyword.get(),risk=risk,min_bytes=min_bytes,offset=0,snapshot=None,matches=0)
        self.page_search(0)

    def page_search(self,step):
        p=self.search_page
        if self.busy or not p or p["root"]!=self.root.get().strip():
            return
        off=max(0,p["offset"]+step*100)
        if step>0 and off>=p["matches"]:
            return
        p["offset"]=off
        self.run("search",{k:p[k] for k in ("keyword","risk","min_bytes","offset","snapshot")})

    def export_schedule(self):
        if self.busy:
            return
        if os.name!="nt":
            self.message.set("Windows 任务配置只能在 Windows 端导出。")
            return
        root=self.root.get().strip()
        if not os.path.isdir(root):
            self.message.set("请选择真实存在的本地扫描目录。")
            return
        at=simpledialog.askstring("每日扫描时间","请输入本地时间 HH:MM",initialvalue="03:00",parent=self.window)
        if at is None:
            return
        target=filedialog.asksaveasfilename(parent=self.window,title="导出新任务配置（不覆盖）",defaultextension=".xml",filetypes=[("任务配置","*.xml")])
        if not target:
            return
        try:
            export_task(target,os.path.abspath(root),at)
        except (OSError,ValueError) as exc:
            messagebox.showerror("导出失败",str(exc),parent=self.window)
            return
        self.message.set("XML 已导出。请在 Windows 任务计划程序手动导入，选择当前用户，不启用最高权限。")

    def batch_review(self):
        if self.busy or self.review_root!=self.root.get().strip():
            self.details.set("请先打开近期修改或历史增长列表。")
            return
        paths=[self.review_rows[key] for key in self.table.selection() if key in self.review_rows]
        if not paths:
            self.details.set("请选中一个或多个当前文件。")
            return
        self.run("batch-review",paths)

    def show_batch_result(self,result):
        popup=tk.Toplevel(self.window)
        popup.title("批量隔离预览 · 只读")
        popup.geometry("860x480")
        ttk.Label(popup,text=f"候选 {len(result['candidates'])} 项，阻断 {len(result['blocked'])} 项；候选逻辑大小 {format_bytes(result['candidate_logical_bytes'])}。不授权移动或删除。",wraplength=810).pack(fill="x",padx=12,pady=8)
        text=tk.Text(popup,wrap="word")
        text.pack(fill="both",expand=True,padx=12,pady=8)
        for group,label in (("candidates","需人工复核"),("blocked","阻断")):
            for row in result[group]:
                text.insert("end",label+" | "+row["relative_path"]+"\n"+row["reason"]+"\n\n")
        text.configure(state="disabled")

    def review_selected(self):
        selected=self.table.selection()
        if self.busy or self.review_root!=self.root.get().strip() or not selected:
            self.details.set("请在近期文件或历史增长列表中选中当前文件。")
            return
        path=self.review_rows.get(selected[0])
        if path:
            self.run("review",path)

    def enter_directory(self,event=None):
        selected=self.table.selection()
        if self.busy or self.view_root!=self.root.get().strip() or not selected:
            return
        e=self.directory_rows.get(selected[0])
        if e and e["kind"]=="directory":
            self.run("directory",e["path"])

    def parent_directory(self):
        if self.view_root==self.root.get().strip():
            self.run("directory",str(Path(self.view_folder).parent))

    def show_treemap(self):
        if self.busy or self.view_root!=self.root.get().strip() or not self.map_entries:
            self.message.set("请先打开目录分析，再查看矩形图。")
            return
        entries=list(self.map_entries)
        popup=tk.Toplevel(self.window)
        popup.title("目录容量矩形图 · 逻辑长度")
        popup.geometry("840x540")
        info=tk.StringVar(value="面积表示逻辑长度，不代表可清理空间；点击矩形查看明细。")
        ttk.Label(popup,textvariable=info,wraplength=800).pack(fill="x",padx=8,pady=8)
        canvas=tk.Canvas(popup,bg="#ffffff",highlightthickness=0)
        canvas.pack(fill="both",expand=True)
        def draw(event=None):
            canvas.delete("all")
            for e in rectangles(entries,canvas.winfo_width(),canvas.winfo_height()):
                x,y,w,h=(e[k] for k in ("x","y","w","h"))
                color={"directory":"#5084c1","file":"#468e78","other":"#888888"}.get(e["kind"],"#888888")
                tag="r"+str(len(canvas.find_all()))
                canvas.create_rectangle(x,y,x+w,y+h,fill=color,outline="white",tags=(tag,))
                if w>90 and h>42:
                    canvas.create_text(x+6,y+6,anchor="nw",text=e["name"][:24]+"\n"+format_bytes(e["logical_bytes"]),fill="white",width=max(1,w-12),tags=(tag,))
                canvas.tag_bind(tag,"<Button-1>",lambda event,item=e:info.set(item["name"]+" · "+format_bytes(item["logical_bytes"])))
        canvas.bind("<Configure>",draw)

    def show_trend(self,points):
        if not points:
            return
        popup=tk.Toplevel(self.window)
        popup.title("整卷已用空间趋势")
        popup.geometry("780x400")
        canvas=tk.Canvas(popup,bg="white",highlightthickness=0)
        canvas.pack(fill="both",expand=True)
        def draw(event=None):
            canvas.delete("all")
            w,h=canvas.winfo_width(),canvas.winfo_height()
            samples=[p for p in points if p["used_bytes"] is not None]
            if not samples or w<150 or h<100:
                return
            start,end=points[0]["epoch"],points[-1]["epoch"]
            low=min(p["used_bytes"] for p in samples)
            high=max(p["used_bytes"] for p in samples)
            x=lambda t:65+(w-95)*(t-start)/max(1,end-start)
            y=lambda b:h-50-(h-85)*(b-low)/max(1,high-low)
            canvas.create_line(65,35,65,h-50,w-30,h-50,fill="#999999")
            canvas.create_text(60,35,text=format_bytes(high),anchor="e")
            canvas.create_text(60,h-50,text=format_bytes(low),anchor="e")
            canvas.create_text(65,h-20,text=points[0]["time"][:10],anchor="w")
            canvas.create_text(w-30,h-20,text=points[-1]["time"][:10],anchor="e")
            prev=None
            for p in points:
                if p["used_bytes"] is None:
                    prev=None
                    continue
                px,py=x(p["epoch"]),y(p["used_bytes"])
                if prev and (prev["device"],prev["total_bytes"])==(p["device"],p["total_bytes"]):
                    canvas.create_line(x(prev["epoch"]),y(prev["used_bytes"]),px,py,fill="#3878cd",width=2)
                canvas.create_oval(px-3,py-3,px+3,py+3,fill="#3878cd",outline="")
                prev=p
        canvas.bind("<Configure>",draw)

    def select(self,event=None):
        selected=self.table.selection()
        if selected:
            self.details.set(self.row_details.get(selected[0],""))

    def close(self):
        if self.busy:
            self.message.set("扫描仍在执行；完成后再关闭，以保留完整快照。")
        else:
            self.window.destroy()

if __name__=="__main__":
    import sys
    if len(sys.argv)>1 and sys.argv[1]=="--acceptance-report":
        raise SystemExit(acceptance_main(sys.argv[2:]))
    if len(sys.argv)>1 and sys.argv[1]=="--scheduled-scan":
        raise SystemExit(scheduled_main(sys.argv[2:]))
    root=tk.Tk()
    App(root)
    if "--smoke-test" in sys.argv:
        root.update_idletasks()
        root.update()
        root.destroy()
    else:
        root.mainloop()
