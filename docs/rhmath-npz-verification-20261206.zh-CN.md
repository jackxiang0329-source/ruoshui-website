# 科研压缩数组与数据精度验收（2026-12-06）

基线 bdcdf242e2222e577f338772994e4d7b3ca0a0bd。不增加 Office 功能。

## 功能与边界
- 本地可信科学数据 NPZ 增加显式数组键及窗口读取。兼容 NumPy 普通和压缩归档；仅选定 NPY 成员暂存私有临时目录，不按归档路径解包；禁止 pickle、重复目标键、超预算成员。文件上限2 GB、成员解压上限128 MB、归档成员最多1024、输出最多65536个元素、秩1–5。压缩成员必须完整解码到临时磁盘，不声称任意压缩块随机读取。
- 修复空 HDF5 数据集、超64位浮点与 JSON 整数精度边界。整数使用 NumPy min/max 后转 Python int 检查，不发生有符号最小值绝对值溢出。哈希过程中检查文件尺寸上限，仍需完整双次哈希。
- 既有本地 science-file --slice 分支调用该模块；此次未实测该入口、浏览器导入或整站 HTTP 链路。仅测试独立 array-slice CLI，未新增网页入口或 NPZ 无切片/元数据检查。
- 用法：python scripts/rhmath-array-slice.py data.npz signal '[[0,100,25],[1,10,3]]' --array-only

## 实际执行
Linux，Python 3.13.5，NumPy 2.3.5，SciPy 1.17.0，h5py 3.15.1。
- python test-rhmath-array-slice.py -v：6 组通过，0失败，0跳过，0.072秒；包含原3组 HDF5、经典 NetCDF、NPY/NetCDF4 和新增3组 NPZ、预算、精度边界。
- 真正运行独立 CLI，压缩 NPZ 中100×10数组按行步长25、列步长3读取，输出 [[1,4,7],[251,254,257],[501,504,507],[751,754,757]] 与 NumPy 参考完全一致。
- 65536元素 int64 精度检查微基准，随机种子17、5次预热、每轮30次检查、9轮中位数：原逐元素 Python 4.767680 ms，NumPy 归约 0.012142 ms，约393倍。仅此校验子步骤，不是读取、解压、哈希或整站速度。
- 原始两文件 Git blob 与基线一致；实际测试后的 Git blob 与远端创建结果一致：源码 0e916c585a55dd7ed3329d8a3ce568aaa58bda13，测试 4ddcaa19c711cb7ddcf2cda3ef664f1d6672bfbf。更新前核对分支头及文件 SHA，不强制覆盖。

## 剩余阻塞
当前容器 git ls-remote 真实返回 Could not resolve host: github.com，不能克隆完整仓库。基线四套 CI 失败，未确认整站、专业引擎全量、移动端、GPU/HPC、生产部署通过。不得把数据导入测试当成全平台科学实算。