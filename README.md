# CleanDist

CleanDist 是一款桌面资源观察与清理工具，用于查看进程的内存、CPU 和 I/O，分析文件占用，预览回收，并追踪 Linux 块 I/O。

新版 Linux 桌面使用 **Tauri 2 + React + TypeScript**。Tauri 启动独立的 Python Sidecar，各功能继续使用原有 Python 业务。

## 启动方式

以下命令均在仓库根目录运行。

### Linux 新版桌面（Tauri + React）

已在 Ubuntu 22.04 / WSL2 + WSLg 验证启动。准备 X11、Wayland 或 WSLg 桌面环境，以及 Linux 版 Node.js 22.12+、Python 3.10+ 和 Rust 稳定版。确认 `node`、`npm`、`cargo` 和 `rustc` 都能从当前终端运行。[Tauri 环境依赖](https://v2.tauri.app/start/prerequisites/#linux)

在 Ubuntu 安装系统和项目依赖。

```bash
sudo apt update
sudo apt install build-essential pkg-config libwebkit2gtk-4.1-dev \
  libxdo-dev libssl-dev libayatana-appindicator3-dev librsvg2-dev \
  python3-venv python3-apt fonts-noto-cjk

python3 -m venv .venv-linux
.venv-linux/bin/python -m pip install -r requirements.txt pyinstaller
npm ci --prefix frontend
```

安装完成后启动桌面。

```bash
bash run.sh
```

启动时会打包 Python Sidecar，再拉起 Vite 和桌面窗口。首次打包或 Rust 编译期间，终端可能反复提示等待 `1420` 端口。若提示找不到 `cargo`，检查 Rust 工具链是否在当前终端的 `PATH` 中。WSL 用户请在 Ubuntu 内安装和使用 Node.js、Rust 与 Python。

### 浏览器预览（Mock）

适合查看 React 页面、试走扫描和回收流程。页面使用模拟数据，操作不会修改本机文件。

```bash
npm ci --prefix frontend
npm --prefix frontend run react:dev
```

打开 [React 浏览器预览](http://127.0.0.1:1420/)。桌面开发模式和浏览器预览共用同一个 Vite 端口，桌面窗口运行时可以直接打开该地址。

## 功能模块

以下模块对应新版 Linux 桌面的导航和操作入口。

| 模块 | 功能 |
| --- | --- |
| **内存监测** | 每秒刷新进程资源，支持进程树、RSS、CPU 和读写速率。资源明细提供内存构成、线程排行、打开文件、内存映射、趋势和文件调用跟踪。结束进程前会复核 PID 和创建时间，通过 pidfd 向所选进程发送 SIGTERM。已委派的 cgroup v2 子树可用于设置 CPU、内存和块 I/O 限额。 |
| **文件清理** | 扫描一个或多个目录，提供分类清理、大文件、重复文件和空间矩阵。核对预览后可将文件移入系统回收站，并查看最近 20 次回收报告。预览和执行都会核验文件身份。目录配额使用递归 inotify 监测，通知覆盖不完整时每 30 秒检查。应用回收站支持恢复和单独确认后永久删除。 |
| **应用清理** | 发现 XDG、Snap、Flatpak 注册的桌面应用，也可查看指定目录中的 `.desktop` 登记。支持查询 APT 依赖和孤儿候选、预演 `remove` 或 `purge`、确认后执行卸载，并预览卸载残留及便携应用的回收。APT 查询依赖系统的 `python3-apt`，实际卸载可能请求系统授权。 |
| **设置与演示** | 切换主题并配置 DeepSeek。AI 功能可分析进程、预测趋势和解读清理项，文件解读仅发送元数据与风险依据。密钥由 Python 加密保存在应用配置目录。演示会在专用临时目录生成受限负载，运行约两分钟。停止演示只结束本应用启动的测试进程。 |
| **块 I/O 追踪** | 在进程的资源明细中选择 perf 进程树、blktrace ext4 文件或整块设备模式，最长采集 30 秒。采集结束后可按设备导出 MQSim 五列无表头 `.trace`。 |

同分区回收通常不会立即释放磁盘空间。分类清理、大文件和重复文件使用系统回收站，目录配额与卸载残留通过应用回收站管理。

### 块 I/O 追踪与 MQSim

Ubuntu 的 perf 模式需要 `linux-tools-generic`，文件与整设备模式需要 `blktrace` 和 `blkparse`（由 Ubuntu 的 `blktrace` 软件包提供）。文件模式还需要 `filefrag`。需要授权时，在启动应用的同一终端执行 `sudo -v`，再以普通用户启动 CleanDist。

MQSim 导出的五列依次是相对时间（纳秒）、设备号（固定为 `0`）、起始 LBA、512 字节扇区数、读写标记（读 `1`、写 `0`）。将文件路径填入工作负载配置的 `File_Path`，将 `Time_Unit` 设为 `NANOSECOND`。SSD 配置需要覆盖导出设备的最大请求地址。在 WSL2 中，这些请求来自虚拟块设备。

## 项目结构

```text
frontend/           React + TypeScript 界面和前端测试
src-tauri/          Tauri 宿主、IPC、窗口配置和 Sidecar 打包
src/desktop/        桌面业务服务
src/core/           资源采样、文件扫描和清理核心逻辑
src/platforms/      Linux 与 Windows 平台适配
```
