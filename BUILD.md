# 构建说明

本项目用 uni-app 写前端，Capacitor 把它打包进安卓壳。两条出包路线：GitHub 自动构建（最简单）和本机构建。

## 路线一：GitHub Actions 自动构建（推荐）

1. 首次使用先在仓库 **Settings → Secrets and variables → Actions** 配置发布签名（见下方「关于签名」）。
2. 打开仓库的 **Actions** 标签，左侧选 **Build Android APK**，点右侧 **Run workflow** → **Run workflow**。
3. 等任务跑完，在本次运行页面往下拉到 **Artifacts**，下载 `app-release`。
4. 解压得到 `app-release.apk`，传到安卓手机安装。

这条路线不需要你装任何开发环境。产物是用你自己的 release 证书签名的正式包。

## 路线二：本机构建

### 准备环境

- Node.js 22 或更高
- JDK 17
- Android SDK 34（并接受相关许可协议）

### 步骤

```bash
npm install            # 1. 装依赖
npm run test           # 2. 跑单元测试，确认基础功能正常
npm run build:h5       # 3. 构建前端，产物在 dist/build/h5
npx cap sync android   # 4. 把前端产物同步进安卓壳

cd android
./gradlew assembleDebug --no-daemon    # 调试包；Windows 用 gradlew.bat
```

调试包输出在 `android/app/build/outputs/apk/debug/app-debug.apk`。

正式发布包（需先按下方说明导出签名环境变量）：

```bash
cd android
./gradlew assembleRelease --no-daemon
```

输出在 `android/app/build/outputs/apk/release/app-release.apk`。

> 顺序不能反：必须**先** `npm run build:h5`，**再** `npx cap sync android`。反了的话 APK 里打进去的是上一次的页面，改了代码却看不到效果。

也可以用一条命令把第 3、4 步和打包合起来：

```bash
npm run build:apk
```

正式包可以用：

```bash
npm run build:release
```

### Android Studio

可以用 Android Studio 打开 `android/` 目录，点运行按钮直接装到连接的手机上，方便调试。

## 关于签名（重要）

- 仓库里**不含任何签名私钥**，这是故意的。私钥一旦公开，任何人都能签出同证书的包。
- 调试包用 Android 自动生成的默认 debug 证书，clone 下来就能构建。
- 正式发布需要你自己的 release keystore，**不要提交到仓库**（`.gitignore` 已忽略 `*.keystore` / `*.jks`）。
- 密钥丢了就无法再发布可覆盖安装的新版本，请务必备份 keystore 文件和密码。

### 生成 release keystore（只做一次）

需要 JDK 17（自带 `keytool`）：

```bash
keytool -genkeypair -v -keystore release.keystore -storetype PKCS12 \
  -alias vastgalaxy -keyalg RSA -keysize 2048 -validity 10950
```

记下你输入的密码和 `-alias`，然后生成 base64（GitHub Secrets 用）：

```bash
base64 -w0 release.keystore > release.keystore.b64
```

Windows PowerShell：

```powershell
[Convert]::ToBase64String([IO.File]::ReadAllBytes('release.keystore')) | Set-Content -NoNewline release.keystore.b64
```

### 配置 GitHub Actions Secrets

在仓库 **Settings → Secrets and variables → Actions → New repository secret** 添加 3 个：

| Name | Value |
| --- | --- |
| `ANDROID_KEYSTORE_BASE64` | `release.keystore.b64` 文件的全部内容 |
| `ANDROID_KEYSTORE_PASSWORD` | keystore 密码（同时作为 key 密码） |
| `ANDROID_KEY_ALIAS` | 密钥别名，例如 `vastgalaxy` |

配好后 push 到 `main`，或在 **Actions → Build Android APK → Run workflow** 手动触发，产物就是 `app-release`。

### 本机构建正式包

导出环境变量后执行 `npm run build:release`：

```bash
export RELEASE_KEYSTORE=/绝对路径/release.keystore
export RELEASE_STORE_PASSWORD=你的密码
export RELEASE_KEY_ALIAS=vastgalaxy
export RELEASE_KEY_PASSWORD=你的密码
```

未设置这些变量时，`assembleRelease` 仍可执行，但产物是未签名包，手机不能直接安装。

- 换了签名证书后，老版本**不能直接覆盖安装**，需要先卸载再装（本地数据会清空）。

## 改版本号

版本号统一由脚本写入，改一处会同步 `package.json`、`src/manifest.json`、`src/config/app.ts`、`android/app/build.gradle` 四个文件：

```bash
node scripts/version.mjs 5.6.3
```

不要手动分别改这四个文件，否则容易出现 APK 里显示旧版本。

## 改词库

`src/data/wordsData.js` 是自动生成的，不要手改。按 `src/data/words/unitNN.js` 分片新增后，跑合并脚本：

```bash
node scripts/expandWords.mjs          # 合并并校验
node scripts/expandWords.mjs --check # 只校验不写入
```
