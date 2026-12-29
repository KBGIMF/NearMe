# 验证指南

使用 Node.js 22.15+，先执行 npm ci。所有自动测试使用虚构地点。真实接口需单独开启。

| 命令 | 覆盖 |
| --- | --- |
| npm run lint | 前端 ESLint |
| npm run build | 复制本地 OCR、生成图标、类型检查、生产构建和离线缓存清单 |
| npm test | 文本、门店、同名跨城、半径边界、坐标、导航、来源及备份 |
| npm run test:integration | 模拟 IndexedDB、并发写入及模拟网关服务 |
| npm run test:e2e | 使用生产构建测试手机流程，默认 Windows Edge，CI 用 Playwright Chromium |
| npm run test:ocr | 使用真实本地识别引擎运行双店示例 |
| npm run test:live | 单独调用一次真实高德地点检索，需合法 Key，可能消耗额度 |

浏览器测试默认使用本机 Edge。其他环境安装 Playwright Chromium 后设置 CI=true。生产预览端口为 48326。在该端口运行 npm run preview -- --host 127.0.0.1 --port 48326 后，可用 npm run capture 重新生成演示 GIF 和截图。

## 发布检查

在真实 Android、iOS 与微信内置浏览器分别检查定位、选图、离线重开、导航失败回退、坐标偏移与归属标识。自动化视口不能替代真机。示例截图只验证清晰中文双店内容，复杂排版、长图、暗色截图和内存峰值须用独立测试集评估。

建议邀请 12–20 人试用两个周末。先存 8 个地点，随后在实地记录找回遗忘收藏的时间、是否前往及是否出现错城。仅收集自愿反馈，不采集轨迹。
