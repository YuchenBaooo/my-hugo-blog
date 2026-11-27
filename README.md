# 日常与笔记

文章放在 `content/posts/`，博客使用 Hugo 和 PaperMod。发布新文章时，将 Markdown 的 `draft` 设为 `false` 后提交到 `main`。

## 本地预览

首次克隆后执行 `git submodule update --init --recursive`。准备好 Hugo 0.147.7 或更新版本和 Node.js 22，在仓库目录依次执行下面两个命令。

```powershell
node scripts/build.mjs
npx --yes wrangler@4.168.0 pages dev public
```

预览地址是 `http://localhost:8788/`。邀请链接保存在这台电脑的 `.together-link.txt`，把链接的域名部分换成 `http://localhost:8788` 即可在本地打开。

## 改惊喜页

在网页里可以新增地点、从地图选坐标、点亮地点，以及新增、编辑和勾选清单。改动保存在当前浏览器。

在这台电脑上修改初始文案时，可编辑 `surprise/index.html`、`surprise/app.css` 和 `surprise/app.js`。改好后运行 `node scripts/pack-surprise.mjs`，再构建预览。Git 记录生成的 `assets/pages/surprise.enc.json`，带邀请密钥的链接和明文素材保存在电脑上。

## Cloudflare Pages

使用已连接的 GitHub 仓库，生产分支为 `main`，构建命令为 `hugo`，输出目录为 `public`，根目录使用仓库根目录。PaperMod 固定在支持 Hugo 0.147.7 的版本，`hugo` 会同时生成公开博客和处理邀请的 Pages Function。正式网址在 `hugo.toml` 的 `baseURL` 中设置。[Cloudflare Pages 的 Hugo 指南](https://developers.cloudflare.com/pages/framework-guides/deploy-a-hugo-site/)
