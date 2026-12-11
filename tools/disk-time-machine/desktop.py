"""弱水磁盘时光机：本地中文桌面只读界面（Tkinter）。"""
import os
import queue
import threading
from pathlib import Path
import tkinter as tk
from tkinter import ttk, filedialog
from disk_time_machine import open_db, scan, recent, compare, classify, PERIODS
from risk_catalog import explain

STATUS={"ok":"完成","partial":"扫描不完整","no_snapshot":"请先扫描",
        "insufficient_history":"历史快照不足","incomplete_scan":"扫描存在遗漏",
        "coverage_changed":"扫描覆盖变化","volume_changed":"磁盘身份或容量变化"}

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
        window.geometry("1050x680")
        window.minsize(760,470)
        self.db_path=Path(os.environ.get("LOCALAPPDATA",str(Path.home())))/"Ruoshui"/"DiskTimeMachine"/"history.sqlite3"
        self.root=tk.StringVar(value=os.path.expanduser("~"))
        self.period=tk.StringVar(value="30")
        self.message=tk.StringVar(value="选择目录，建立首个快照。所有操作均为只读。")
        self.results=queue.Queue()
        self.busy=False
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
        for title,mode in (("建立快照","scan"),("近期修改文件","recent"),("历史净增长","compare")):
            b=ttk.Button(buttons,text=title,command=lambda m=mode:self.run(m))
            b.pack(side="left",padx=(0,8))
            self.buttons.append(b)
        self.progress=ttk.Progressbar(buttons,mode="indeterminate")
        self.progress.pack(side="right",fill="x",expand=True)
        ttk.Label(frame,textvariable=self.message,wraplength=950).pack(anchor="w",pady=(0,10))
        table_frame=ttk.Frame(frame)
        table_frame.pack(fill="both",expand=True)
        self.table=ttk.Treeview(table_frame,columns=("path","size","app","risk"),show="headings",selectmode="browse")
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
        self.row_details={}
        window.protocol("WM_DELETE_WINDOW",self.close)
        window.after(100,self.drain)

    def choose(self):
        path=filedialog.askdirectory()
        if path:
            self.root.set(path)

    def run(self,mode):
        if self.busy:
            return
        root=self.root.get().strip()
        if not root:
            self.message.set("请选择扫描目录。")
            return
        days=int(self.period.get())
        self.busy=True
        self.message.set("正在执行只读操作……")
        self.progress.start(15)
        for widget in [self.entry,self.pick,self.period_box,*self.buttons]:
            widget.configure(state="disabled")
        threading.Thread(target=self.worker,args=(mode,root,days),daemon=True).start()

    def worker(self,mode,root,days):
        db=None
        try:
            db=open_db(self.db_path.resolve())
            if mode=="scan":
                result=scan(db,root,self.db_path.resolve())
            elif mode=="recent":
                result=recent(db,root,days)
            else:
                result=compare(db,root,days)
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
            for widget in [self.entry,self.pick,*self.buttons]:
                widget.configure(state="normal")
            self.period_box.configure(state="readonly")
            if error:
                self.message.set("操作失败："+error)
            else:
                self.render(mode,root,result)
        self.window.after(100,self.drain)

    def render(self,mode,root,result):
        self.table.delete(*self.table.get_children())
        self.row_details.clear()
        self.details.set("选择一行查看风险解释。")
        status=STATUS.get(result.get("status"),result.get("status","完成"))
        if mode=="scan":
            self.message.set(f"快照 #{result['snapshot']}：{result['files']:,} 个文件，逻辑大小 {format_bytes(result['logical_bytes'])}；卷剩余 {format_bytes(result.get('volume_free_bytes'))}；错误 {result['errors']}，跳过 {result['skipped']}。")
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
        for r in rows:
            path=os.path.join(root,r["path"])
            detail=explain(path,r.get("risk",classify(path)))
            if mode=="compare" and r.get("after") is None:
                detail["label"]="旧路径不再出现"
                detail["advice"]="仅表示此路径未出现在新快照中，可能已移除或改名，不代表可清理文件。"
            key=self.table.insert("","end",values=(r["path"],format_bytes(r.get("delta",r.get("logical_bytes"))),detail["app"],detail["label"]))
            self.row_details[key]=detail["advice"]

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
    root=tk.Tk()
    App(root)
    root.mainloop()
