"""Windows CI 实际 Tk 窗口、按钮及后台任务验收；仅测试临时目录。"""
import json
import tempfile
import time
from pathlib import Path
import tkinter as tk
from desktop import App

def verify_gui():
    checks=[]
    errors=[]
    with tempfile.TemporaryDirectory(prefix="ruoshui-gui-") as tmp:
        base=Path(tmp)
        root=base/"data"
        root.mkdir()
        (root/"论文.tex").write_bytes(b"abc")
        sub=root/"nested"
        sub.mkdir()
        (sub/"test.bin").write_bytes(b"12345")
        win=tk.Tk()
        win.report_callback_exception=lambda t,v,tb:errors.append(str(v))
        app=App(win)
        app.db_path=base/"history.sqlite3"
        app.root.set(str(root))
        def check(ok,label):
            if not ok or errors:
                raise RuntimeError(label+(": "+errors[0] if errors else ""))
            checks.append(label)
        def wait():
            deadline=time.monotonic()+15
            while app.busy and time.monotonic()<deadline:
                win.update()
                time.sleep(.02)
            win.update()
            if app.busy or errors or app.message.get().startswith(("操作失败","显示结果失败")):
                raise RuntimeError("GUI operation failed: "+app.message.get())
        def click(label):
            buttons=[b for b in app.buttons if b.cget("text")==label]
            if len(buttons)!=1:
                raise RuntimeError("missing button: "+label)
            buttons[0].invoke()
            wait()
        try:
            win.update()
            click("建立快照")
            check("2 个文件" in app.message.get(),"scan_button")
            click("磁盘概览")
            check(len(app.table.get_children())>=1,"overview_button")
            app.search_keyword.set("论文")
            click("搜索")
            rows=app.table.get_children()
            check(len(rows)==1 and app.table.item(rows[0],"values")[0]=="论文.tex","unicode_search")
            app.search_keyword.set("")
            click("搜索")
            check(len(app.table.get_children())==2,"all_files_search")
            click("目录分析")
            rows=app.table.get_children()
            selected=next(k for k in rows if app.directory_rows.get(k,{}).get("name")=="nested")
            app.table.selection_set(selected)
            app.enter_directory()
            wait()
            check(app.view_folder=="nested" and len(app.table.get_children())==1,"directory_drilldown")
            click("返回上级")
            check(app.view_folder=="." and len(app.table.get_children())==2,"directory_parent")
            app.run("backup",str(base/"backup.sqlite3"))
            wait()
            check((base/"backup.sqlite3").is_file(),"backup_worker")
            app.root.set(str(base/"missing"))
            app.run("scan")
            deadline=time.monotonic()+15
            while app.busy and time.monotonic()<deadline:
                win.update()
                time.sleep(.02)
            check(not app.busy and app.message.get().startswith("操作失败") and not app.table.get_children() and not app.review_rows,"error_clears_stale_rows")
            check((root/"论文.tex").read_bytes()==b"abc","fixture_unchanged")
        finally:
            win.destroy()
    return {"status":"ok","checks":checks,"count":len(checks),
            "note":"CI 实际 Tk 按钮和后台任务验收；不代替真实设备显示缩放及人工操作。"}

if __name__=="__main__":
    print(json.dumps(verify_gui(),ensure_ascii=True,indent=2))
