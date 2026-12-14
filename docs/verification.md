# v0.1.0 验证记录

## 本次验证的命题

AI 起草一份合规 HTML → 作者通过真实客户端改字、换图、调布局 → 另一位 AI 修改预算 → 收件人只用浏览器打开。这里的“作者操作”由测试驱动真实界面完成，不冒充真人易用性研究。格式、排版、业务事实正确是三件不同的事。

| 步骤 | 实际材料与结果 |
| --- | --- |
| 起稿 | 独立 AI 作者按[虚构项目简报](../examples/brief.md)创作[六页提案](../examples/demo.html)，含 27 张卡片；47,969 字节，内嵌原创书车插画。样稿与编辑器默认模型深比较相等。 |
| 作者编辑 | Windows / Node 24.22.3 / Chrome 158.0.8127.108。通过操作界面改封面标题，拖动、替换图片、改宽度和两个裁切焦点、调整图层，分别撤销重做；测试还导入不受支持的稿件，验证之前的修改和历史未丢。[实际下载稿](evidence/human-edited.html) 8,346 字节；变小的原因是换成了小尺寸的测试图，并非压缩性能结论。 |
| 独立模型局改 | 将实际下载稿交给另一位禁用高级推理的助手，以文件文本编辑方式改第 5 页：预算总额 30→25 万元，五项从 7/8/10/3/2 改为 6/6/9/2/2。助手第一次误解总页数并拒绝写入；负责人澄清应保留完整六页，第二次写出[返回稿](evidence/ai-edited.html)，没有人工修补。 |
| 非目标内容 | 对两个模型的 6 页、27 张卡作完整深比较，仅 `c-budget-total.text`、`c-budget-lines.text` 改变。其他五页、所有位置、顺序、图片字节与裁切焦点完全相同。返回稿 8,345 字节。 |
| 离线交付 | 把返回稿重新导入真实编辑器，另存所得模型与输入完全相同；在全新断网 Chrome 配置中测试 1440×900 和 390×844 两种视口，逐页可达，没有外部资源请求。移动结果是浏览器模拟视口，不是手机真机认证。 |

**阅读通过不等于每个字形像素都不被裁切。** 对真实保存稿与 AI 返回稿额外做像素对照：桌面均无差异，390 px 宽下封面人工作过修改的标题均出现相同的 4 个差异像素，严格裁切检查对两稿都返回 1。这个微小裁切在 AI 改预算之前已经存在；不计为 AI 损坏布局，也不隐去。

**接力文件摘要（SHA-256）**

```text
2c0ffe7600bf3b7f3d56ec19813ac6f1f0bf7d724d393e5b8e2088ae03a1209c  examples/demo.html
2f9099646119578dec4dd26297d85ba55d83e9f3309677ee27a7b827f98b306a  docs/evidence/human-edited.html
5b3438a65ecaeaa568a14e061e87ba68a405163e8981231e50716f3db7451218  docs/evidence/ai-edited.html
```

## 另一次盲测：只给普通助手格式文档

另用低推理路线（`gpt-6.2-sol`，推理关闭），不给源码或例稿，仅给[格式规范](format.md)和题目；一次生成[六页 / 35 卡片的原始 HTML](evidence/blind-six.html)，8,536 字节。未经人工修补即可解析，读写往返模型相等。在 1440×900 和 390×844 两个视口，逐卡对比开启/关闭裁切的真实像素：两种视口均有 4 张卡片的文字确实被截断（正式样稿的 26 张文字卡均未观察到可见裁切）。另有部分字体选区越界但实际绘制像素无差异，不计为裁切；预算页标题写“五项”而实际列了六项。**能开稿不是排版或业务内容已审好。** 保留原稿作为反例；示例数值只作虚构材料。后续改进见 [#7](https://github.com/SH-DaWushi/gaosuo-slides/issues/7)。

我们没有据这两次任务推算模型总体成功率，也没有测量比 PPTX 更省字节、比 PowerPoint 更快或更易用。

## 如何复核

需要 Node 22.4+、近期 Chrome/Chromium 和 Python 3。下载的客户端本身没有这些开发依赖。根目录运行：

```console
node --test tests/core.test.cjs tests/browser.test.cjs
node tools/verify-relay.cjs docs/evidence/human-edited.html docs/evidence/ai-edited.html
node tests/reopen.cjs docs/evidence/ai-edited.html
node tools/check-fit.cjs examples/demo.html
python -B scripts/test_release.py -v
```

本地 7 组单元测试、1 个端到端用例、8 项打包测试通过。另有[Linux CI 运行记录](https://github.com/SH-DaWushi/gaosuo-slides/actions/runs/49353391462)；默认分支与 PR 持续运行检查。可见界面见[实际工作台截图](evidence/editor.png)。

验证边界：V1 不承诺编辑任意 HTML，不含内置模型、PPTX 互操作、图形动画、从剪贴板粘贴外部图片或企业云服务。对其他浏览器、手机真机、所有系统字体以及真实用户操作耗时尚未作广泛验证。

## 最终用户下载包

发布 ZIP 实测 **181,459 字节**，10 个白名单成员；SHA-256 `736373899f7ea72fe3866ad2641f0b85d05a927df84fc8e20b192d94b7a9aa8c`。在新目录解压后实际启动其中的客户端，而非源码目录的客户端；不联网，载入 6 页，修改标题并下载，单文件重开核对通过。发布包未收录本验证页、测试或截图。
