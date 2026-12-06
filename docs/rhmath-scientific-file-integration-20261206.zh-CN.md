# 通用科研文件导入集成验收

基线 ed1f0d90b8a63607b7eec8eba270bc3276d3435a。本轮补齐 NPZ 通用文件入口的检查、完整导入和切片调用；不增加 Office 功能。支持可信本地文件，元数据最多128条、归档最多1024成员、NPY 1.0/2.0 元数据头最多10000字节，预读长度后限制解码。完整导入最多65536元素、秩1–3；归档成员最大128 MB，沿用选定成员暂存和原文件 SHA-256 校验。不执行 pickle；拒绝重复键及不支持成员。普通科学数组统一拒绝超过64位数据类型及超出 JavaScript 安全整数区间的数值。HDF5 空数据集拒绝。

## 实际执行
Python 3.13.5，NumPy 2.3.5，SciPy 1.17.0，h5py 3.15.1，tifffile 2026.5.15。通过 GitHub 文件接口获取基线源码，两个本机原始文件 Git blob 与远端一致。实际运行 python test-rhmath-science-file-npz.py -v，5组通过、0失败、0跳过，0.977秒（不是整站性能）。含真实普通及压缩 NPZ、完整导入/切片、CLI、HDF5、NetCDF、MAT、TIFF、NPY、重复成员、大小限制、超长压缩元数据头和精度检查。最终测试源码 Git blob c2e1eac0ef24a9bff16d4edcd32c2fb879dc0a68，测试文件 9f4311d56ab6cd6af3be2efd9c49251700b78a27；提交前核对 blob SHA。新测试加入 PY_SUITES，尚未运行全量验收。

## 限制
元数据检查不认证整个数组内容；完整解码仍依赖原有资源上限。没有新增网页入口或验证真实浏览器、GPU/HPC。检查过并行调度源码但未修改或实测取消行为。当前容器 git ls-remote 返回 Could not resolve host: github.com；基线4套CI失败，专业CI三个任务日志均404 BlobNotFound。未合并、未部署，不宣称全平台功能或性能已达标。
