# 抖音创作者主页链接登记

## 目的

记录用户提供的两名抖音创作者主页链接，用于后续身份核验和受控作品采集。主页链接只证明创作者入口，不计入作品候选数量，也不能替代单条作品分享链接。

## 已提供的主页

| 创作者 | 抖音号 | 主页链接 | 当前状态 |
| --- | --- | --- | --- |
| 谭成义 | `nishitiantan` | <https://www.douyin.com/user/MS4wLjABAAAArfpAmbNNdODGpzfznrZAXrt2JgCGFWxE25eFkQDGXOY?from_tab_name=main> | `candidate`，待公开页面核验 |
| 凯圣王 | `68028191395` | <https://www.douyin.com/user/MS4wLjABAAAAjnKGbRiPmA8tqEn8WAWSqr89M7HQhpxsJdXdgM6bebf2c9pxX4GRBWG9I6GmppEA?from_tab_name=main> | `candidate`，待公开页面核验 |

## 2026-08-06 访问记录

- 访问方式：无登录的公开浏览器会话。
- 主页身份结果：两个主页均可打开；页面分别显示“谭成义”和“凯圣王”，并显示作品数量（135、567）及粉丝数量。页面正文未直接显示用户提供的数字抖音号，因此数字抖音号仍以用户提供的主页链接和截图作为待核验材料。
- 作品结果：页面可见若干 `/video/` 链接，但未登录页面同时混入推荐/搜索内容，并出现登录提示遮罩，无法证明这些链接属于当前主页的原创作品。已发现的链接全部标记为“归属不确定”，未写入 `creator-share-links.json`。
- 安全边界：未尝试登录、验证码、Cookie、账号共享或绕过反爬；未把推荐区链接当作作品，不推测作者归属、标题、字幕、发布时间或互动数据。

## 后续可接受输入

请从抖音作品的“分享”功能复制单条公开作品链接（例如 `douyin.com/video/...`、`v.douyin.com/...` 或 `iesdouyin.com/...`），每条链接单独提供并注明对应创作者。只有在无登录可打开、页面身份/标题可核对、内容与商业推广分离，并完成人工审核后，才会写入 `content/knowledge/candidates/creator-share-links.json` 和创作者作品候选包。

## 用户补充的短链接复核

| 用户提供的短链接 | 无登录解析结果 | 判断 |
| --- | --- | --- |
| <https://v.douyin.com/wEhmEcuYVeM/> | 跳转到谭成义主页，页面显示“谭成义”和“作品 135” | 主页入口，不是单条作品链接 |
| <https://v.douyin.com/dusKhf8X-18/> | 跳转到凯圣王主页，页面显示“凯圣王”和“作品 567”；页面同时提示“服务异常，重新刷新拉取数据” | 主页入口，不是单条作品链接 |

两条链接均未写入 `creator-share-links.json`，候选作品计数不变。后续仍需提供作品详情页的分享链接（最终地址通常包含 `/video/`），而不是“查看 TA 的更多作品”主页短链接。

## 2026-08-06 三分化系列作品复核

用户提供了 6 条“凯圣王-谭成义三分化”系列作品短链接。使用独立无登录会话逐条复核后，前 5 条可确认跳转到公开作品页，页面作者显示为“凯圣王”，并能读取公开标题和文案；第 6 条因目标主机连接超时暂未确认。

| 集数 | 用户短链接 | 已确认的作品页 | 核验状态 |
| --- | --- | --- | --- |
| ① | <https://v.douyin.com/QEzTg2tOsrQ/> | <https://www.douyin.com/video/7623732958012198179> | 已确认，候选已登记 |
| ② | <https://v.douyin.com/kpfNcUl69xY/> | <https://www.douyin.com/video/7625479021379194118> | 已确认，候选已登记 |
| ③ | <https://v.douyin.com/ybW9IV_H8r0/> | <https://www.douyin.com/video/7627019782377753902> | 已确认，候选已登记 |
| ④ | <https://v.douyin.com/PzqGiFjWUno/> | <https://www.douyin.com/video/7627846384783297834> | 已确认，候选已登记 |
| ⑤ | <https://v.douyin.com/31uw-HpIm1I/> | <https://www.douyin.com/video/7629718942222650670> | 已确认，候选已登记 |
| ⑥ | <https://v.douyin.com/90iXQrvMsaw/> | 暂无 | 连接超时，待复核，未登记 |

这 5 条作品暂归入 `creator-douyin-kaishengwang`，因为作品页作者字段显示为“凯圣王”；文案中的“@谭成义”记录为合作方，不将同一作品重复计入谭成义的创作者门槛。所有条目仍是 `candidate`，尚未生成动作演示、证据关系或人工审核决定。
