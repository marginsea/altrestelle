# 给帮人安装的 AI

用户把这份说明或仓库的地址给你，说“帮我装上”。照下面做，做完用一两句大白话告诉对方怎么打开。不用解释代码。

## 用安装包装（先用这个）

先看清是什么电脑：Mac 跑 `uname -m`，`arm64` 是 M 芯片，`x86_64` 是 Intel。三个包都在这里，每个 200 MB 左右，下载前先跟用户说一声：

- Mac，M 芯片：https://github.com/marginsea/altrestelle/releases/latest/download/Reader-Mac-M.dmg
- Mac，Intel：https://github.com/marginsea/altrestelle/releases/latest/download/Reader-Mac-Intel.dmg
- Windows：https://github.com/marginsea/altrestelle/releases/latest/download/Reader-Windows.exe

**Mac**：挂上 dmg，把里面的“阅读器”拷到“应用程序”，推出 dmg，再打开。“应用程序”里已经有一个，就是在更新：先让用户退出它，再替换。M 芯片照这样跑，Intel 把网址里的 `M` 换成 `Intel`：

```bash
d=$(mktemp -d) && curl -fL -o "$d/r.dmg" https://github.com/marginsea/altrestelle/releases/latest/download/Reader-Mac-M.dmg && hdiutil attach "$d/r.dmg" -mountpoint "$d/v" -nobrowse -quiet && ditto "$d/v/阅读器.app" "/Applications/阅读器.app" && hdiutil detach "$d/v" -quiet && open "/Applications/阅读器.app"
```

**Windows**：下载后双击，或在 PowerShell 里跑下面这句。装好桌面上有图标：

```powershell
$f="$env:TEMP\Reader-Windows.exe"; curl.exe -fL -o $f https://github.com/marginsea/altrestelle/releases/latest/download/Reader-Windows.exe; Start-Process -Wait $f
```

安装包没有开发者签名，头一回打开系统可能会拦。一步步告诉用户点哪里，让他自己点，不要替他放行，也不要关掉系统的安全检查：

- Windows：点“更多信息”，再点“仍要运行”
- Mac：点“完成”，打开“系统设置 → 隐私与安全性”，拉到底，点“仍要打开”

看到欢迎页就是装好了。你碰不到用户的电脑，就把对应的下载地址和上面几步告诉他。

想要手写字体，或者想自己从代码做，再照下面来。

## 从代码做（macOS）

1. 看有没有 `git` 和 Node.js 22.12 以上（`node -v`）。没有就先问用户，同意了再从官方渠道装。
2. 把仓库放到用户同意的位置，比如“文稿”里，进到那个文件夹。
3. 依次跑，每一步成了再跑下一步：

```bash
npm ci
```

```bash
npm run app
```

4. 问用户要不要手写字体：手帐用它们最好看，但作者不许我们代发，要从作者那里取。要的话照 `ui/fonts/手写字.md` 的表，去作者的页面下载，放进 `ui/fonts/own/`，再跑一次 `npm run app`。有的页面要登录、付费或验证，就把网址给用户自己下；找不到的跳过，别从来路不明的网站下。
5. 做好的应用在 `dist/阅读器.app`。拷到“应用程序”里再打开。那里已经有一个同名的，就是在更新：先让用户退出它，再替换。

```bash
ditto "dist/阅读器.app" "/Applications/阅读器.app" && open "/Applications/阅读器.app"
```

6. 看到欢迎页就是装好了。

应用是在用户自己电脑上做出来的，没有开发者签名。正常不会被系统拦；真被拦了，让用户自己去“系统设置 → 隐私与安全性”里放行，不要替他关掉系统的安全检查。

## 从代码做（Windows）

`npm ci` 之后跑 `npx electron-builder@26 --win nsis --x64 --config scripts/win.yml --publish never`，做好的在 `dist/Reader-Windows.exe`。只想跑起来看看用 `npm start`。

Linux 没有试过，可以 `npm start`，先告诉用户这一点。

## 更新

用安装包的：下载新的再装一遍。从代码做的：在仓库文件夹里 `git pull`，再从 `npm ci` 做起。书、划线、笔记存在系统的应用数据文件夹里，和仓库分开，更新和重装都不会丢。

## 要让用户自己填的，你不要经手

- **AI 讲解**：在软件的 AI 调控台里填用户自己的接口密钥，费用从他自己账上扣。不要让他把密钥发给你，也不要写进文件。
- **微信读书、豆瓣**：在软件打开的官方页面里自己登录。
- 系统弹出钥匙串询问，是软件在取用户存下的密钥，由用户自己点。

## 书友和共读

要一台中转服务器，仓库里没有自带，也没有公用的。用户没有中转地址就先不用这两项，别的功能都不受影响。

## 出错时

- `npm run app` 第一次会下载 Electron（一百多 MB），卡在那里：多半是网络。问过用户再换镜像。
- `npm run app` 说“没做成”：把它后面那句原话拿来查。
- 怀疑代码有问题，跑 `npm test`，不会弹窗口。
- 不要改用户的数据文件夹来“修复”，先说清楚要动什么。

## 改代码

中文注释，原生模块，没有构建步骤。结构见 `README.md`。图片的出处在 `ui/art/SOURCES.md`，字体的在 `ui/fonts/cn/出处.txt`。
`ui/fonts/own/` 不在仓库里，放的是要各人自己取的手写字体，缺了会自动换成别的，不是错误。
