# 稿梭 · Gaosuo Slides

稿梭是一款让 AI 和人轮流修改同一份 HTML 演示稿的本地编辑器。AI 直接改有稳定标识的正文，人用鼠标和键盘微调；交付给读者的是浏览器可读的文稿，不是截图或云服务链接。

## 试一次完整的接力

**[下载 v0.1.0 离线客户端](https://github.com/SH-DaWushi/gaosuo-slides/releases/download/v0.1.0/gaosuo-slides-v0.1.0.zip)** · [查看工作台实拍](https://github.com/SH-DaWushi/gaosuo-slides/blob/v0.1.0/docs/evidence/editor.png) · [核对接力前后两份稿件](https://github.com/SH-DaWushi/gaosuo-slides/blob/v0.1.0/docs/verification.md)

1. **开始。** 从 [Releases](https://github.com/SH-DaWushi/gaosuo-slides/releases) 下载离线包并完整解压，双击根目录的 `index.html`。不用开服务器、安装 Node 或配置密钥。编辑器附带一份六页的社区流动阅读站试点提案。
2. **用手改。** 在封面改标题，选中插画并用本地图片替换；拖动位置，调整图框的大小与裁切焦点。不理想就撤销。
3. **交稿。** 另存为 HTML。原输入不会被覆盖；新文件才包含这次修改。把新文件单独复制到别的目录，用浏览器打开即可阅读。读者不需要编辑器。
4. **再交给 AI。** 让你选用的助手读取刚保存的文稿，按[AI 编写与局改指南](docs/ai-authoring.md)只改预算页，再用客户端打开结果。不要让助手重画其他页或转码内嵌图片。

**从零起稿：** 将[格式约定](docs/format.md)和需求一起给 AI，或复制[六页样稿](examples/demo.html)再改。支持的是有标识的标题、正文、光栅图片和固定画布布局；不是任意网页的所见即所得编辑。没有内置聊天或模型调用，文稿是否发送给第三方助手由作者决定。

**区分两个文件：** 根目录的 `index.html` 是编辑工具，依赖同目录的 JS/CSS；你导出的文稿是一个独立 HTML，不依赖这些文件。建议用近期桌面 Chrome 或 Edge 编辑。

## 开发里程碑

| 里程碑 | 退出条件 |
| --- | --- |
| [M0 · 编写契约](https://github.com/SH-DaWushi/gaosuo-slides/milestone/1) | 明确格式、编辑范围、拒绝不支持输入的规则和协作契约。 |
| [M1 · 本地编辑](https://github.com/SH-DaWushi/gaosuo-slides/milestone/2) | 本地打开、改字、换图、调整布局、撤销、另存 HTML。 |
| [M2 · 人机接力](https://github.com/SH-DaWushi/gaosuo-slides/milestone/3) | 用六页提案走完 AI 起稿、人改、AI 局改和浏览器阅读，发布可复核的版本。 |
| [M3 · PowerPoint 呈现对标](https://github.com/SH-DaWushi/gaosuo-slides/milestone/4) | V2 建立参考样稿，分项验证图形、动画、模板、粘贴图片及其他呈现能力。 |

V1 聚焦演示稿，不编辑任意网页，不承诺 PPTX 导入导出。企业协作与文字文档不属于本轮。进度及验收记录见 [GitHub Issues](https://github.com/SH-DaWushi/gaosuo-slides/issues)。

完整的[退出条件](https://github.com/SH-DaWushi/gaosuo-slides/blob/main/docs/roadmap.md)、[V2 呈现能力矩阵](https://github.com/SH-DaWushi/gaosuo-slides/blob/main/docs/presentation-matrix.md)与[贡献契约](https://github.com/SH-DaWushi/gaosuo-slides/blob/main/CONTRIBUTING.md)在源代码仓库维护。

## 许可

[MIT](LICENSE)。
