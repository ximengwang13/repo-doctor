# Contributing

欢迎贡献代码、文档和检查规则。

## 开发环境

需要 Node.js 18 或更高版本。

```bash
node ./bin/repo-doctor.js scan .
node --test
```

## 提交 PR 前

请先运行：

```bash
node --test
node ./bin/repo-doctor.js scan . --fail-under 80
```

## 新增检查项

检查项位于 `src/checks.js`。新增规则时，请包含：

- `id`
- 中文和英文标题
- 检查目标
- 为什么重要
- 修复建议
- 至少一个测试用例
