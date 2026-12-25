# SeamLattice

把纹理的边缘移到正中间，一眼看出哪里接不上。

[English](README.md)  ·  [寻找断开的地平线 ↗](https://lttlin.github.io/SeamLattice/)

![平铺纹理接缝检查](docs/preview.zh.png)

## 寻找断开的地平线

1. 打开山谷样图，选半格平移。
2. 关闭接缝标记，沿着地平线看中间的接缝。
3. 切到平铺，再试镜像，看看材质是否适合对称排列。

## 检查自己的地砖

打开 PNG，比较横向和纵向的平均色差。数值越小，对边颜色越接近。

### 导出的 PNG 是什么？

四块镜像排列的工作图，接缝标记不会出现在文件里。 大图的长边会缩至 1400 像素。评分只看最外层像素。

## 本地运行

浏览器打开 \`index.html\` 即可。使用 Node.js 22 或更新版本可以运行 \`npm test\` 检查核心逻辑，或用 \`npm run build\` 生成静态目录 \`dist/\`。无需安装依赖。

灵感来自 [storytold/photocraft](https://github.com/storytold/photocraft)。本项目的实现和示例均独立编写。

[图文指南](https://lttlin.github.io/zh/tools/seamlattice/) · [MIT](LICENSE)
