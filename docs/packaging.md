# 离线包：构建与核验

拿到发布包的作者和读者**不需要 Python**。先把 ZIP **完整解压到一个新目录**，不要在压缩软件里直接打开入口；打开 `index.html` 编辑，或打开 `examples/demo.html` 只读示例。不要把编写中的稿件存到下一次可能替换的编辑器目录。

## 从源码构建

仅维护者需要 **Python 3.8 或更高版本**，只用标准库，不安装依赖，不需要 Git、网络、Node 或服务。以下命令在仓库根目录执行；Windows 上 `python` 不可用时可换成 `py -3`，Linux/macOS 可用 `python3`。

```console
python -B scripts/test_release.py
python -B scripts/release.py build
python -B scripts/release.py verify dist/v0.1.0/gaosuo-slides-v0.1.0.zip
```

默认创建全新的 `dist/v0.1.0/`；若没有 `dist/` 则先创建。父目录中的其他文件不会变动。版本子目录内只有 `gaosuo-slides-v0.1.0.zip` 和 `gaosuo-slides-v0.1.0.zip.sha256`。如果版本子目录已存在（即使为空），构建直接失败，不清空、不覆盖、不合并。再次构建时使用另一个**尚不存在、父目录已存在**的路径：

```console
python -B scripts/release.py build --out-dir dist/repro-check
python -B scripts/release.py verify dist/repro-check/gaosuo-slides-v0.1.0.zip
```

用**未改动的同一份源码**分别构建两次；无论文件时间、文件权限、源码及输出目录名为何，两次核验打印的 SHA-256 应相同。ZIP 固定字典序、1980-01-01 时间、Unix 普通文件 0644、无注释或扩展字段，用 `ZIP_STORED` 避免压缩库版本差异。白名单文本原样收入：行尾、BOM 或其他字节发生变化会产生不同摘要。从源码检出时遵循仓库的 LF 约定。构建脚本不改源码。

## 发布白名单（正好 10 个文件）

| 用途 | 包内路径 |
| --- | --- |
| 离线编辑器 | `index.html`、`editor.js`、`editor.css`、`core.js`、`demo.js` |
| 六页完整样稿 | `examples/demo.html` |
| 使用与授权 | `README.md`、`LICENSE` |
| 模型编写指南与格式契约 | `docs/ai-authoring.md`、`docs/format.md` |

不扫描目录收集文件，不采用 Git 跟踪列表。缺一项即失败，不跟随来源符号链接或 Windows 重解析点；`.git`、工程工具、测试证据、依赖目录、其他工作区文件或隐藏数据不会作为额外成员进入 ZIP。来源文本会检查常见机器专属绝对路径；这不替代人工审阅白名单文件的内容和其中的图片。

## 接收方独立核验

从可信源码取得 `scripts/release.py`，可把它单独复制到任意目录。核验只读 ZIP 及其**同目录同名** `.sha256`，不依赖源码树；两个发布文件都应保留原始名称。用 `verify` 替代 `build`，无需解压到当前目录。可选 `--expected-sha256` 用于输入从另一可信渠道取得的 64 位十六进制摘要：

```console
python -B release.py verify gaosuo-slides-v0.1.0.zip --expected-sha256 <可信的64位十六进制SHA256>
```

正常结束打印 `OK: 10 files; SHA-256 …`，退出码 0。检查项包括：文件摘要与摘要文件（以及指定的可信摘要）吻合、成员名单和顺序准确、大小有界、逐成员 CRC 可读、白名单文件临时解压后重建的字节流完全相同。临时目录自动清理，未向当前目录展开任何成员。失败退出码非零；不要使用异常包。只比较随包提供的摘要能查传输损坏，**不能证明发布者身份**。

最后仍须在目标浏览器断网打开解出的 `index.html` 和样稿、实际改稿并导出。结构核验不运行网页，不能替代浏览器验收。
