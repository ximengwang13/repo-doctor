# GitHub Action 使用说明

Repo Doctor 可以在每次提交后自动扫描仓库，不需要自建服务器。

## 使用方式

在目标项目中创建 `.github/workflows/repo-doctor.yml`：

```yaml
name: Repo Doctor

on:
  push:
  pull_request:

jobs:
  scan:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: your-github-name/repo-doctor@v1
        with:
          path: .
          min-score: 70
          format: markdown
          lang: zh
          output-file: repo-doctor-report.md
      - name: Add report to job summary
        run: cat repo-doctor-report.md >> "$GITHUB_STEP_SUMMARY"
```

## 参数

| 参数 | 默认值 | 说明 |
| --- | --- | --- |
| `path` | `.` | 要扫描的目录 |
| `min-score` | `70` | 低于这个分数时 Action 失败 |
| `format` | `markdown` | 报告格式，支持 `text`、`markdown`、`json` |
| `lang` | `zh` | 报告语言，支持 `zh`、`en` |
| `output-file` | 空 | 如果设置，会把报告写入文件 |

## 为什么不需要服务器

GitHub Actions 会在 GitHub 的临时运行环境中执行命令。每次 `push` 或 `pull_request` 触发后，它会：

1. 下载你的仓库代码
2. 运行 Repo Doctor
3. 生成体检报告
4. 根据分数决定检查通过或失败

如果以后需要历史趋势、团队看板、多仓库统一管理，才需要后端服务器和数据库。
