# QuantaBricks DSH plugins

QuantaBricks 的 DSH 插件库。一个索引文件（`index.json`）列出这里的全部插件，
添加一次索引，之后新插件会自动出现在 Discover 里。

## 安装（只有两步）

### 1. 添加索引

DSH → **Settings（设置）→ Plugins（插件）→ Discover → Manage index sources…（管理索引源）**
→ 粘贴下面这行 → 保存：

```
https://quantabricks.github.io/dsh-plugins/index.json
```

### 2. 从 Discover 安装

回到 **Discover**，列表里会出现插件卡片（Biomolecule View、Ketcher 等），
点卡片上的 **Install / 安装**。

> ⚠️ **不要把这行索引地址粘到「Add plugin / 添加插件」里。**
> 那个输入框要的是「一个插件的仓库地址」，不是索引地址。粘错会看到
> `ERR_PNPM_TARBALL_EXTRACT` 或 `pnpm add https://…/index.json` 的报错——这是
> 把 JSON 当成 npm 包去装，必然失败。

## 常见错误对照

| 你看到的 | 原因 | 正确做法 |
|---|---|---|
| `pnpm add https://quantabricks.github.io/dsh-plugins/index.json` 失败 | 索引地址被贴进了「Add plugin」 | 索引地址只填在「Manage index sources」 |
| `ERR_PNPM_TARBALL_EXTRACT` / `Failed to add tarball` | 同上，把 JSON 当包 | 同上 |
| Discover 里什么都没有 | 索引没保存成功或网络取不到 | 重新添加索引；浏览器直接打开索引地址确认能看到 JSON |
| 安装卡在 `downloaded 1, added 0` | profile 里残留旧目录 | 关闭 DSH，删除 `~/.dsh/profiles/desktop/node_modules/<插件名>`，重开再装 |
| 安装后功能是旧的 | 浏览器缓存了旧模块 | 关掉插件标签重开；仍旧则重启 DSH |

## 命令行安装（等同 Discover）

索引里的每个插件都指向一个 git 提交，可以直接装：

```bash
pnpm add github:QuantaBricks/dsh-ketcher#8f154f7154db5d13aa93ffbad84f6109957d5ed6
pnpm add github:XinChenQC/dsh-molstar#849062c0aa13c284ce93d0ed48a1d26c2d8b3228
```

## 插件列表

| 插件 | 作用 |
|---|---|
| [`dsh-ketcher`](https://github.com/QuantaBricks/dsh-ketcher) | 在输入框画分子结构，插入 SMILES |
| [`dsh-molstar`](https://github.com/XinChenQC/dsh-molstar) | 右侧栏的 Mol* 结构查看器，可用聊天指令控制 |

## 维护

`plugins.json` 是清单，每个项目一条，写明安装来源（`git` 固定提交，或 `npm`）：

```json
{ "dir": "../dsh-molstar", "git": "<40-hex commit>", "url": "https://github.com/XinChenQC/dsh-molstar" }
```

`dir` 是相对 `plugins.json` 的本地包目录；`git` 固定索引安装的提交。

新增或更新项目后：

```bash
node scripts/build-index.mjs   # 重写 index.json 并校验
```

脚本会拒绝重复名称、坏目录，或被 DSH 解析器拒绝的索引——坏索引不会到用户那里。
提交 `plugins.json` 与 `index.json` 后推送即可。

本地测试：`node scripts/serve-index.mjs 4599`，然后用
`http://127.0.0.1:4599/index.json` 作为索引源。

## 许可

Apache-2.0。各项目自带 `LICENSE`，分发第三方代码的还带 `NOTICE`。
