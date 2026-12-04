# UI 重构迁移指南

## 已完成的工作

### ✅ 核心设计系统
- **Tailwind CSS 配置** (`tailwind.config.js`) - 深浅主题色彩系统
- **CSS 变量系统** (`src/index.css`) - 完整设计令牌
- **自托管字体** (`src/fonts.css`) - Roboto 全系列字重

### ✅ UI 组件库 (`src/components/ui/`)
所有组件都支持 Tailwind CSS 和深浅主题切换。

#### 1. Button (`Button.tsx`)
```tsx
<Button variant="primary" size="md" isLoading={false}>
  点击按钮
</Button>
```
**变体：** `primary` | `secondary` | `destructive` | `ghost` | `link`
**尺寸：** `sm` | `md` | `lg`

#### 2. Input (`Input.tsx`)
```tsx
<Input
  label="标签"
  placeholder="请输入"
  error="错误提示"
  value={value}
  onChange={(e) => setValue(e.target.value)}
/>
```

#### 3. Select (`Select.tsx`)
```tsx
<Select
  value={selected}
  onChange={setSelected}
  options={[
    { label: "选项1", value: "1" },
    { label: "选项2", value: "2" },
  ]}
  placeholder="请选择"
/>
```

#### 4. Badge (`Badge.tsx`)
```tsx
<Badge variant="active">进行中</Badge>
```
**变体：** `draft` | `active` | `completed` | `rejected` | `warning` | `default`

#### 5. Card (`Card.tsx`)
```tsx
<Card>
  <CardHeader>
    <CardTitle>标题</CardTitle>
    <CardDescription>描述</CardDescription>
  </CardHeader>
  <CardContent>内容</CardContent>
  <CardFooter>底部</CardFooter>
</Card>
```

#### 6. Tabs (`Tabs.tsx`)
```tsx
<Tabs
  items={[
    { key: 'tab1', label: '标签1', content: <div>内容1</div> },
    { key: 'tab2', label: '标签2', content: <div>内容2</div> },
  ]}
  defaultActiveKey="tab1"
  onChange={(key) => console.log(key)}
/>
```

#### 7. Dialog (`Dialog.tsx`)
```tsx
<Dialog
  open={isOpen}
  onClose={() => setIsOpen(false)}
  title="对话框标题"
  description="对话框描述"
  size="md"
  footer={
    <>
      <Button variant="ghost" onClick={onClose}>取消</Button>
      <Button variant="primary" onClick={onConfirm}>确认</Button>
    </>
  }
>
  <div>对话框内容</div>
</Dialog>

// 或者使用 AlertDialog（确认对话框快捷组件）
<AlertDialog
  open={isOpen}
  onClose={() => setIsOpen(false)}
  onConfirm={handleDelete}
  title="确认删除"
  description="此操作不可撤销"
  variant="destructive"
  confirmText="删除"
  cancelText="取消"
/>
```

#### 8. Alert (`Alert.tsx`)
```tsx
<Alert variant="success" title="成功" onClose={() => setNotice('')}>
  操作成功完成！
</Alert>
```
**变体：** `info` | `success` | `warning` | `error`

---

## 🎨 色彩系统

### Tailwind 颜色类
所有颜色都已配置在 `tailwind.config.js` 中，可以直接使用：

```tsx
// 背景色
<div className="bg-background">   {/* 页面背景 */}
<div className="bg-card">         {/* 卡片背景 */}
<div className="bg-muted">        {/* 次要背景 */}

// 文本色
<p className="text-foreground">        {/* 主文本 */}
<p className="text-muted-foreground">  {/* 次要文本 */}
<p className="text-primary">           {/* 主色文本 */}
<p className="text-accent">            {/* 强调色文本 */}
<p className="text-destructive">       {/* 错误/删除色 */}

// 边框色
<div className="border border-border">         {/* 默认边框 */}
<div className="border border-border-hover">   {/* hover 边框 */}
<div className="border border-primary">        {/* 主色边框 */}
```

### 深色模式
所有颜色都自动支持深色模式，使用 `dark:` 前缀：
```tsx
<div className="bg-white dark:bg-slate-900">
  <p className="text-gray-900 dark:text-gray-100">文本</p>
</div>
```

---

## 📋 页面迁移步骤

### 已完成迁移
- ✅ **ProjectsPage** - 项目台账页面（完整重构）
- ✅ **LoginPage** - 登录页面（已使用新 UI）

### 待迁移页面
以下页面需要按相同模式迁移：

1. **UsersPage** - 用户管理
2. **ApprovalsPage** - 审批页面
3. **HoursPage** - 时长管理
4. **MaterialsPage** - 材料管理
5. **WorkflowPage** - 工作流
6. **ParticipantPage** - 参与者页面
7. **VolunteerPage** - 志愿者页面

### 迁移模板（以 ProjectsPage 为参考）

#### 1. 导入新组件
```tsx
import {
  Button,
  Input,
  Select,
  Badge,
  Card,
  CardHeader,
  CardTitle,
  CardContent,
  Dialog,
  Alert,
  Tabs,
} from "../components/ui";
```

#### 2. 替换旧组件

**按钮迁移：**
```tsx
// 旧代码
<button className="button primary" onClick={handler}>
  <Icon name="plus" />
  新建
</button>

// 新代码
<Button variant="primary" onClick={handler}>
  <svg className="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
    <line x1="12" y1="5" x2="12" y2="19" />
    <line x1="5" y1="12" x2="19" y2="12" />
  </svg>
  新建
</Button>
```

**输入框迁移：**
```tsx
// 旧代码
<label>
  标签
  <input
    value={value}
    onChange={(e) => setValue(e.target.value)}
    placeholder="请输入"
  />
</label>

// 新代码
<Input
  label="标签"
  value={value}
  onChange={(e) => setValue(e.target.value)}
  placeholder="请输入"
/>
```

**下拉框迁移：**
```tsx
// 旧代码
<select value={status} onChange={(e) => setStatus(e.target.value)}>
  <option value="">全部状态</option>
  <option value="active">进行中</option>
  <option value="completed">已完成</option>
</select>

// 新代码
<Select
  value={status}
  onChange={setStatus}
  options={[
    { label: "全部状态", value: "" },
    { label: "进行中", value: "active" },
    { label: "已完成", value: "completed" },
  ]}
/>
```

**状态标签迁移：**
```tsx
// 旧代码
<Badge status={project.status} />

// 新代码
<Badge variant={project.status as any}>
  {project.status}
</Badge>
```

**模态框迁移：**
```tsx
// 旧代码
<Modal
  title="新建项目"
  locked={saving}
  onClose={() => setCreating(false)}
>
  <form onSubmit={handleSubmit}>
    {/* 表单内容 */}
  </form>
</Modal>

// 新代码
<Dialog
  open={creating}
  onClose={() => !saving && setCreating(false)}
  title="新建项目"
  size="lg"
>
  <form onSubmit={handleSubmit} className="space-y-6">
    {/* 表单内容 */}
    <div className="flex gap-3 justify-end">
      <Button variant="ghost" onClick={() => setCreating(false)}>
        取消
      </Button>
      <Button variant="primary" type="submit" isLoading={saving}>
        创建
      </Button>
    </div>
  </form>
</Dialog>
```

**通知迁移：**
```tsx
// 旧代码
{error && (
  <p className="error" role="alert">
    {error}
  </p>
)}
{notice && (
  <p className="success" role="status">
    {notice}
  </p>
)}

// 新代码
{error && (
  <Alert variant="error" onClose={() => setError('')}>
    {error}
  </Alert>
)}
{notice && (
  <Alert variant="success" onClose={() => setNotice('')}>
    {notice}
  </Alert>
)}
```

#### 3. 使用 Tailwind 布局类

**页面容器：**
```tsx
<div className="max-w-[1400px] mx-auto p-6 space-y-6">
  {/* 页面内容 */}
</div>
```

**Flexbox 布局：**
```tsx
<div className="flex items-center justify-between gap-4">
  {/* 左右对齐 */}
</div>

<div className="flex flex-col gap-4">
  {/* 垂直堆叠 */}
</div>
```

**Grid 布局：**
```tsx
<div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
  {/* 响应式网格 */}
</div>
```

**间距：**
```tsx
<div className="space-y-4">   {/* 垂直间距 */}
<div className="space-x-4">   {/* 水平间距 */}
<div className="gap-4">       {/* flex/grid 间距 */}
<div className="p-6">         {/* padding */}
<div className="m-4">         {/* margin */}
```

#### 4. 表格样式

```tsx
<div className="border border-border rounded-lg overflow-hidden">
  <div className="overflow-x-auto">
    <table className="w-full text-sm">
      <thead className="bg-muted/50 border-b border-border">
        <tr>
          <th className="px-4 py-3 text-left font-medium text-foreground">
            列标题
          </th>
        </tr>
      </thead>
      <tbody className="divide-y divide-border">
        <tr className="hover:bg-muted/30 transition-colors">
          <td className="px-4 py-3">单元格内容</td>
        </tr>
      </tbody>
    </table>
  </div>
</div>
```

---

## 🔧 常用 Tailwind 类

### 文本
```tsx
text-sm        // 14px
text-base      // 16px
text-lg        // 18px
text-xl        // 20px
text-2xl       // 24px
text-3xl       // 30px

font-normal    // 400
font-medium    // 500
font-semibold  // 600
font-bold      // 700
```

### 圆角
```tsx
rounded        // 4px
rounded-md     // 6px
rounded-lg     // 8px
rounded-full   // 完全圆角
```

### 阴影
```tsx
shadow-sm
shadow
shadow-md
shadow-lg
```

### 过渡
```tsx
transition-colors     // 颜色过渡
transition-all        // 所有属性过渡
duration-150          // 150ms
duration-200          // 200ms
```

### Hover 状态
```tsx
hover:bg-muted
hover:text-primary
hover:shadow-lg
hover:-translate-y-0.5
```

---

## 📚 参考资料

1. **ProjectsPage.tsx** - 完整的页面重构示例
2. **LoginPage.tsx** - 表单和卡片布局示例
3. **Tailwind 文档** - https://tailwindcss.com/docs
4. **组件源码** - `src/components/ui/`

---

## 🚀 快速开始

### 迁移单个页面的步骤：

1. 复制原页面为 `PageName.old.tsx`
2. 在新页面顶部导入新组件
3. 逐个替换旧组件为新组件
4. 用 Tailwind 类替换自定义 CSS
5. 测试深浅主题切换
6. 测试响应式布局
7. 删除旧文件

### 建议迁移顺序：

1. **UsersPage** - 用户管理（结构类似 ProjectsPage）
2. **ApprovalsPage** - 审批页面
3. **HoursPage** - 时长管理
4. **MaterialsPage** - 材料管理
5. 其他页面

---

## 💡 提示

- 使用 `className` 组合多个 Tailwind 类
- 优先使用设计系统颜色（`text-foreground`）而非硬编码（`text-gray-900`）
- 所有交互元素添加 hover 和 focus 状态
- 保持一致的间距（使用 4 的倍数：`p-4`, `gap-6`, `space-y-8`）
- 表格、卡片等容器使用 `border border-border rounded-lg`
- 按钮组使用 `flex gap-3`
- 表单字段使用 `space-y-6`

---

🎉 完成迁移后，整个应用将拥有统一的设计语言和深浅主题支持！
