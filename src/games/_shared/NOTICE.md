# 第三方开源游戏 · 来源与许可

本站 `/games` 下的这三个游戏来自开源项目，均为 **MIT License**，允许复制、修改与再分发（保留版权声明即可）。
我们只做了「页面封装 + 账号接入 + 移动端适配」，游戏核心逻辑未改动。

| 路径 | 游戏 | 上游仓库 | 许可 | 本站改动 |
|---|---|---|---|---|
| `/games/g2048/` | 2048 合数 | https://github.com/gabrielecirulli/2048 | MIT © 2014 Gabriele Cirulli | 增加 `<base>`、SDK 引用、`ltz-hook.js`（结束后上报分数）、界面汉化、移除未使用的启动图/旧字体 |
| `/games/pacman/` | 吃豆人 | https://github.com/mumuy/pacman | MIT © 2016 Haole Zheng | 重写外壳页面（去掉原站导航与统计脚本）、移除跳转外站的逻辑、暴露只读分数、触屏方向键、画面自适应 |
| `/games/tetris/` | 俄罗斯方块 | https://github.com/Aerolab/blockrain.js | MIT © 2015 Aerolab | 重写外壳页面、固定 10 列 × 20 行、触屏按键、成绩回调、文案汉化 |

## 接入层

`/games/_shared/ltz-sdk.js` 为本站自有代码，提供：

- **账号复用**：优先读站点 `token`，没有则创建游客（`POST /api/auth/guest`），与站内其它游戏同一套账号；
- **成绩上报**：`POST /api/scores`，同页面会话内只提交更高的成绩；
- **提示与排名**：底部胶囊提示、`GET /api/scores/rank/:gameKey` 查询名次；
- **手机按键**：`LTZ.pad()` 生成虚拟方向键，向 `window` / `document` 派发合成的 `keydown`/`keyup`（带 `keyCode`），供只支持键盘的老游戏使用。

## 合规说明

- 三个项目均含完整 `LICENSE` 文件随源码分发，未移除文件头部的版权声明；
- 未使用任何需要授权才能分发的商业素材；
- 若上游作者提出异议，删除对应目录并下架卡片即可，不影响其它游戏。
